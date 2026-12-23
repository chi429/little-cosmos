/**
 * All sound is synthesised here; there are no audio files. Nothing is created
 * until unlock() runs from a user gesture.
 */
import { useSettings } from '../store/settingsStore';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private wet!: ConvolverNode;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private noise: AudioBuffer | null = null;
  private rumble: { gain: GainNode; filter: BiquadFilterNode } | null = null;

  /** Call from a click, tap or key press. */
  unlock() {
    if (!useSettings.getState().soundOn) return;
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const { ctx } = this;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.wet = ctx.createConvolver();
    this.wet.buffer = this.impulse(4.5);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.7;
    this.wet.connect(wetGain).connect(this.master);
    this.startAmbience();
    this.sync();
    useSettings.subscribe(() => this.sync());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend();
      else if (useSettings.getState().soundOn) void ctx.resume();
    });
  }

  private sync() {
    if (!this.ctx) return;
    const { soundOn, volume } = useSettings.getState();
    this.master.gain.setTargetAtTime(soundOn ? volume * volume * 0.9 : 0, this.ctx.currentTime, 0.35);
    if (soundOn) void this.ctx.resume();
  }

  private impulse(seconds: number) {
    const { sampleRate } = this.ctx!;
    const n = Math.floor(sampleRate * seconds);
    const buffer = this.ctx!.createBuffer(2, n, sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buffer.getChannelData(c);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3.2);
    }
    return buffer;
  }

  private startAmbience() {
    const ctx = this.ctx!;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const bed = ctx.createGain();
    bed.gain.value = 0.05;
    filter.connect(bed);
    bed.connect(this.master);
    bed.connect(this.wet);
    // Open fifths, each pair drifting slowly out of phase.
    for (const [hz, level] of [[65.4, 1], [98, 0.7], [130.8, 0.5], [196, 0.28]] as const)
      for (const detune of [-4, 5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = hz;
        o.detune.value = detune;
        const g = ctx.createGain();
        g.gain.value = level * 0.5;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.03 + Math.random() * 0.05;
        const depth = ctx.createGain();
        depth.gain.value = level * 0.32;
        lfo.connect(depth).connect(g.gain);
        o.connect(g).connect(filter);
        o.start();
        lfo.start();
      }
    const notes = [392, 440, 523.3, 587.3, 659.3, 784];
    const drift = () => {
      if (useSettings.getState().soundOn && ctx.state === 'running')
        this.tone(notes[Math.floor(Math.random() * notes.length)]!, 0, 3.5, 0.022);
      this.timer = setTimeout(drift, 5000 + Math.random() * 8000);
    };
    if (!this.timer) this.timer = setTimeout(drift, 4000);
  }

  private tone(hz: number, delay: number, length: number, level: number, type: OscillatorType = 'sine') {
    const { ctx } = this;
    if (!ctx || !useSettings.getState().soundOn) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g);
    g.connect(this.master);
    g.connect(this.wet);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  private static(): AudioBufferSourceNode {
    const ctx = this.ctx!;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    s.loop = true;
    return s;
  }

  /** Rock under pressure: a rumble that rises with how close a moon is to breaking, 0–1. */
  strain(level: number) {
    const { ctx } = this;
    if (!ctx || (!this.rumble && level < 0.01)) return;
    if (!this.rumble) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 5;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const source = this.static();
      source.connect(filter).connect(gain);
      source.start();
      gain.connect(this.master);
      gain.connect(this.wet);
      this.rumble = { gain, filter };
    }
    const t = ctx.currentTime;
    this.rumble.gain.gain.setTargetAtTime(level * level * 0.34, t, 0.08);
    this.rumble.filter.frequency.setTargetAtTime(55 + level * level * 260, t, 0.1);
  }

  /** The break, then the pieces ringing as they settle. */
  shatter() {
    const { ctx } = this;
    this.strain(0);
    if (!ctx || !useSettings.getState().soundOn) return;
    const t = ctx.currentTime;
    const boom = ctx.createOscillator();
    boom.frequency.setValueAtTime(96, t);
    boom.frequency.exponentialRampToValueAtTime(27, t + 1.6);
    const low = ctx.createGain();
    low.gain.setValueAtTime(0.42, t);
    low.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
    boom.connect(low).connect(this.master);
    boom.start(t);
    boom.stop(t + 2.7);
    const crack = this.static();
    const band = ctx.createBiquadFilter();
    band.type = 'lowpass';
    band.frequency.setValueAtTime(5200, t);
    band.frequency.exponentialRampToValueAtTime(110, t + 2.4);
    const burst = ctx.createGain();
    burst.gain.setValueAtTime(0.3, t);
    burst.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    crack.connect(band).connect(burst);
    burst.connect(this.master);
    burst.connect(this.wet);
    crack.start(t);
    crack.stop(t + 3.1);
    // Glassy notes, close together at first, thinning out as the ring closes.
    const glass = [1046.5, 1318.5, 1568, 1760, 2093, 2637];
    for (let i = 0; i < 26; i++)
      this.tone(glass[Math.floor(Math.random() * glass.length)]!, 0.5 + Math.pow(i / 26, 1.7) * 6.5 + Math.random() * 0.15, 2.4, 0.026);
    [196, 293.7, 392, 493.9, 587.3].forEach((hz, i) => this.tone(hz, 3 + i * 0.5, 5.5, 0.055, 'triangle'));
  }

  /** One lantern catching. Each is a step higher than the last. */
  lantern(i: number) {
    const hz = [261.6, 329.6, 392, 440, 523.3, 587.3, 659.3, 784][i % 8]!;
    this.tone(hz, 0, 4.2, 0.075);
    this.tone(hz * 2, 0.03, 2.6, 0.022);
    this.tone(hz / 2, 0, 5, 0.04, 'triangle');
  }
  private rippled = 0;
  /** The night sea stirring under a finger: higher towards the north, lower towards the south. */
  ripple(north: number) {
    const now = this.ctx?.currentTime ?? 0;
    if (now - this.rippled < 0.17) return;
    this.rippled = now;
    const scale = [392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5];
    this.tone(scale[Math.max(0, Math.min(9, Math.round((north * 0.5 + 0.5) * 9)))]!, 0, 1.9, 0.026);
  }

  select() {
    this.tone(659.3, 0, 0.7, 0.1);
    this.tone(987.8, 0.07, 0.9, 0.055);
  }
  create() {
    [261.6, 392, 523.3, 784].forEach((hz, i) => this.tone(hz, i * 0.085, 1.5, 0.1));
  }
  remove() {
    this.tone(330, 0, 0.7, 0.08);
    this.tone(220, 0.11, 1.1, 0.08);
  }
  water() {
    [523.3, 587.3, 698.5, 880, 1046.5].forEach((hz, i) => this.tone(hz, i * 0.14, 1.6, 0.05));
  }
  air() {
    [130.8, 196, 246.9, 293.7, 370].forEach((hz, i) => this.tone(hz, i * 0.22, 2.8, 0.06, 'triangle'));
  }
  life() {
    [392, 493.9, 587.3, 740, 880].forEach((hz, i) => this.tone(hz, i * 0.19, 2.2, 0.065));
  }
  discovery() {
    [261.6, 329.6, 392, 523.3, 659.3, 784, 1046.5].forEach((hz, i) => this.tone(hz, i * 0.17, 3.6, 0.1));
    [130.8, 196, 261.6].forEach((hz) => this.tone(hz, 1.1, 5.5, 0.1, 'triangle'));
  }
}

export const sound = new SoundEngine();
