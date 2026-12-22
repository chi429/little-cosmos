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
