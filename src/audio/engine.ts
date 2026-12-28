/**
 * All sound is synthesised here; there are no audio files. Nothing is heard
 * until unlock() runs from a user gesture.
 */
import type { Ring } from '../simulation/finds';
import { hertz } from '../simulation/music';
import { useSettings } from '../store/settingsStore';
import type { Creature, SculptTool } from '../types/planet';
import { pluck, type Instrument } from './voices';

/** What each kind says, in steps of the scale, and how many seconds apart. */
const CALLS: Record<Exclude<Creature, 'skywhale'>, readonly [readonly number[], number]> = {
  grazer: [[2, 5, 4], 0.17], whale: [[-6, -3, -4, -1], 0.42], flyer: [[9, 11, 9, 12], 0.085],
  ray: [[7, 10, 12], 0.12], petal: [[12, 14, 15], 0.1], firefly: [[14, 17], 0.09], beetle: [[9, 12], 0.14],
};
/** The song of the clouds, a verse at a time. */
const SONG = [[8, 11, 10, 7], [10, 8, 12, 11], [7, 10, 12, 8]] as const;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;
  private master!: GainNode;
  private wet!: ConvolverNode;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private noise: AudioBuffer | null = null;
  private rumble: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  /** Everything the worlds play goes through here, so it can swell in and die away together. */
  private band: GainNode | null = null;
  /** Notes worked out so far, one for each octave of each instrument. */
  private readonly notes = new Map<string, AudioBuffer>();
  private playing = 0;

  /** Call from a click, tap or key press. */
  unlock() {
    if (!useSettings.getState().soundOn) return;
    this.prepare();
    this.unlocked = true;
    void this.ctx?.resume();
  }

  /** Sets everything up in silence. Finding the speakers can hold up the page, so this is best done while nothing moves. */
  prepare() {
    if (this.ctx || !useSettings.getState().soundOn) return;
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    if (!this.unlocked) void this.ctx.suspend();
    const { ctx } = this;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.wet = ctx.createConvolver();
    this.wet.buffer = this.impulse(4.5);
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.7;
    this.wet.connect(wetGain).connect(this.master);
    this.band = ctx.createGain();
    this.band.gain.value = 0;
    // Many worlds can play at once; this keeps the loudest moments from crackling.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -16;
    limit.ratio.value = 5;
    this.band.connect(limit);
    // The worlds are what there is to hear, so they stand well clear of the ambience.
    const lift = ctx.createGain();
    lift.gain.value = 2;
    limit.connect(lift).connect(this.master);
    const echo = ctx.createGain();
    echo.gain.value = 0.55;
    lift.connect(echo).connect(this.wet);
    this.startAmbience();
    this.sync();
    useSettings.subscribe(() => this.sync());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) void ctx.suspend();
      else if (this.unlocked && useSettings.getState().soundOn) void ctx.resume();
    });
  }

  private sync() {
    if (!this.ctx) return;
    const { soundOn, volume, music } = useSettings.getState();
    this.band?.gain.setTargetAtTime(music ? 1 : 0, this.ctx.currentTime, music ? 0.2 : 0.5);
    this.master.gain.setTargetAtTime(soundOn ? volume * volume * 0.9 : 0, this.ctx.currentTime, 0.35);
    if (soundOn && this.unlocked) void this.ctx.resume();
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
      // The worlds need no help once they are playing for themselves.
      if (useSettings.getState().soundOn && !useSettings.getState().music && ctx.state === 'running')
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

  /** A note from a world: a step of the scale they share, how loud, and how far to the left (-1) or right (1). */
  play(instrument: Instrument, step: number, level: number, pan = 0, always = false, delay = 0) {
    const { ctx, band } = this;
    if (!ctx || !band || ctx.state !== 'running' || !useSettings.getState().soundOn || level < 0.004 || this.playing > 48) return;
    // One recording serves the notes around it, a little faster or slower.
    const near = Math.floor(step / 5) * 5 + 2;
    const key = `${instrument} ${near}`;
    let buffer = this.notes.get(key);
    if (!buffer) {
      const samples = pluck(instrument, hertz(near), ctx.sampleRate);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.notes.set(key, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = hertz(step) / hertz(near);
    const gain = ctx.createGain();
    gain.gain.value = level;
    source.connect(gain);
    let out: AudioNode = gain;
    if (ctx.createStereoPanner) {
      const side = ctx.createStereoPanner();
      side.pan.value = Math.max(-0.8, Math.min(0.8, pan));
      out = gain.connect(side);
    }
    out.connect(always ? this.master : band);
    if (always) out.connect(this.wet);
    this.playing++;
    source.onended = () => { this.playing--; source.disconnect(); gain.disconnect(); out.disconnect(); };
    source.start(ctx.currentTime + delay);
  }

  /** Two worlds falling into step: one note, and the same note an octave up. */
  inStep() {
    this.play('bell', 13, 0.1, 0, true);
    this.tone(hertz(18), 0.09, 2.2, 0.06);
  }

  /** A pattern closing. A `grand` one opens out for much longer. */
  heart(grand: boolean) {
    (grand ? [5, 10, 13, 15, 17, 20, 22, 25] : [10, 13, 15, 18, 20]).forEach((step, i) => {
      this.tone(hertz(step), i * (grand ? 0.16 : 0.11), grand ? 6 : 3.4, 0.075 - i * 0.005);
      this.tone(hertz(step) * 2, i * (grand ? 0.16 : 0.11) + 0.03, 2.4, 0.014);
    });
    if (grand) [0, 3, 5].forEach((step) => this.tone(hertz(step), 0, 8, 0.11, 'triangle'));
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

  private dive: { gain: GainNode; filter: BiquadFilterNode; low: OscillatorNode; hum: GainNode } | null = null;
  /** The world going by outside a ship: louder the faster it goes, 0–1, and darker the deeper it is. Right in the middle there is nothing to hear. */
  descent(fast: number, deep: number) {
    const { ctx } = this;
    if (!ctx || (!this.dive && fast < 0.01)) return;
    if (!this.dive) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      const gain = ctx.createGain();
      const hum = ctx.createGain();
      gain.gain.value = hum.gain.value = 0;
      const source = this.static();
      source.connect(filter).connect(gain);
      const low = ctx.createOscillator();
      low.type = 'triangle';
      low.connect(hum);
      for (const g of [gain, hum]) { g.connect(this.master); g.connect(this.wet); }
      source.start();
      low.start();
      this.dive = { gain, filter, low, hum };
    }
    const t = ctx.currentTime;
    this.dive.gain.gain.setTargetAtTime(fast * 0.11, t, 0.25);
    this.dive.filter.frequency.setTargetAtTime(520 - 430 * deep, t, 0.4);
    this.dive.hum.gain.setTargetAtTime(fast * 0.07, t, 0.3);
    this.dive.low.frequency.setTargetAtTime(92 - 46 * deep, t, 0.5);
  }
  /** Then everything goes quiet, and one chord opens. */
  middle() { [0, 5, 10, 12, 15, 20].forEach((step, i) => this.tone(hertz(step), 0.5 + i * 0.42, 7.5 - i * 0.5, 0.07 - i * 0.008, i < 2 ? 'triangle' : 'sine')); }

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

  /** A star swelling: something vast and low, opening upwards. The second time it is deeper. */
  swell(deeper: boolean) {
    const { ctx } = this;
    if (!ctx || !useSettings.getState().soundOn) return;
    const root = deeper ? 41.2 : 49;
    const t = ctx.currentTime;
    for (const [ratio, level] of [[1, 0.3], [1.5, 0.16], [2, 0.14], [3, 0.05]] as const) {
      const o = ctx.createOscillator();
      o.type = ratio > 2 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(root * ratio * 0.84, t);
      o.frequency.exponentialRampToValueAtTime(root * ratio, t + 6.4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 10);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.wet);
      o.start(t);
      o.stop(t + 10.1);
    }
    this.rush(70, 260, 8.5, 0.13, 0.4);
    [4, 7, 9, 12].forEach((step, i) => this.tone(hertz(step), 5 + i * 0.34, 5.5, 0.042));
  }

  /** A giant going out: a deep hum that has always been there, by the sound of it, sinks and stops. Then nothing, and then the first ice. */
  sink() {
    const { ctx } = this;
    if (!ctx || !useSettings.getState().soundOn) return;
    const t = ctx.currentTime;
    for (const [ratio, level] of [[1, 0.26], [1.5, 0.13], [2, 0.12], [3, 0.045]] as const) {
      const o = ctx.createOscillator();
      o.type = ratio > 2 ? 'sine' : 'triangle';
      o.frequency.setValueAtTime(55 * ratio, t);
      o.frequency.setValueAtTime(55 * ratio, t + 4.4);
      o.frequency.exponentialRampToValueAtTime(20 * ratio, t + 11.4);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(level, t + 2.2);
      g.gain.setValueAtTime(level, t + 5);
      g.gain.linearRampToValueAtTime(level * 0.35, t + 9);
      g.gain.linearRampToValueAtTime(0, t + 11.6);
      o.connect(g);
      g.connect(this.master);
      g.connect(this.wet);
      o.start(t);
      o.stop(t + 11.7);
    }
    [22, 27, 25, 32].forEach((step, i) => this.tone(hertz(step), 18 + i * 0.85, 4, 0.02));
  }

  /** A star's last breath: three slow heartbeats, then a wash of air that comes nearer, passes, and leaves the sky singing. */
  breathe() {
    [0.4, 2.4].forEach((at) => { this.tone(55, at, 2.2, 0.3, 'triangle'); this.tone(82.4, at + 0.05, 1.6, 0.1); });
    this.rush(90, 420, 12.5, 0.2, 3.2);
    this.rush(300, 1500, 9, 0.1, 8.6);
    this.rush(1400, 240, 9.5, 0.15, 14);
    [0, 3, 5, 7, 10].forEach((step, i) => this.tone(hertz(step), 4 + i * 1.7, 8, 0.075, 'triangle'));
    [10, 12, 15, 17, 20, 22, 25].forEach((step, i) => this.tone(hertz(step), 13.6 + i * 0.55, 7, 0.05 - i * 0.003));
    [20, 25, 30].forEach((step, i) => this.tone(hertz(step), 20.5 + i * 0.7, 6, 0.018));
  }

  /** A world settling somewhere mild. Each is a step higher than the last. */
  safe(i: number) {
    const step = 10 + [0, 2, 4, 5, 7, 9][Math.max(0, i) % 6]!;
    this.play('bell', step, 0.13, 0, true);
    this.tone(hertz(step + 5), 0.1, 2.6, 0.04);
  }

  /** One lantern catching. Each is a step higher than the last. */
  lantern(i: number) {
    const hz = [261.6, 329.6, 392, 440, 523.3, 587.3, 659.3, 784][i % 8]!;
    this.tone(hz, 0, 4.2, 0.075);
    this.tone(hz * 2, 0.03, 2.6, 0.022);
    this.tone(hz / 2, 0, 5, 0.04, 'triangle');
  }

  /** Something is passing by: three soft bells, different for each kind. */
  visitor(kind: 'comet' | 'meteors' | 'lost-world') {
    const bells = { comet: [1174.7, 1568, 2349.3], meteors: [2093, 1760, 1318.5], 'lost-world': [392, 466.2, 587.3] }[kind];
    bells.forEach((hz, i) => {
      this.tone(hz, i * 0.24, 3.4, 0.045);
      this.tone(hz * 1.5, i * 0.24 + 0.02, 1.8, 0.012);
    });
  }
  /** A shooting star: a glassy tick, lower and longer for a bright one. */
  meteor(bright: boolean) {
    const hz = [2093, 2349.3, 2637, 3136][Math.floor(Math.random() * 4)]! / (bright ? 2 : 1);
    this.tone(hz, 0, bright ? 2.6 : 1.1, bright ? 0.03 : 0.011);
  }
  /** A moon's shadow landing on its world: a low, round note, higher for the second. */
  shade(count: number) {
    const hz = count > 1 ? 293.7 : 196;
    this.tone(hz, 0, 2.6, 0.09, 'triangle');
    this.tone(hz * 2, 0.02, 1.8, 0.04);
  }
  /** Two shadows meeting: deep, still chords that open upwards. */
  eclipse() {
    [98, 146.8, 196].forEach((hz) => this.tone(hz, 0, 7.5, 0.1, 'triangle'));
    [293.7, 370, 440, 587.3, 740, 880].forEach((hz, i) => this.tone(hz, 0.7 + i * 0.62, 4.8, 0.05));
    [1174.7, 1480, 1760].forEach((hz, i) => this.tone(hz, 4.2 + i * 0.4, 3.6, 0.018));
  }
  /** A comet lighting up under a finger. */
  kindle() {
    [783.99, 1174.7].forEach((hz, i) => this.tone(hz, i * 0.06, 1.3, 0.035));
  }
  private rush(from: number, to: number, seconds: number, level: number, delay = 0) {
    const { ctx } = this;
    if (!ctx || !useSettings.getState().soundOn) return;
    const t = ctx.currentTime + delay;
    const air = this.static();
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 1.4;
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(level, t + Math.min(0.12, seconds / 4));
    gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    air.connect(band).connect(gain);
    gain.connect(this.master);
    gain.connect(this.wet);
    air.start(t);
    air.stop(t + seconds + 0.05);
  }
  /** A comet on its way; faster ones rush more. */
  whoosh(speed: number) {
    this.rush(500 + speed * 900, 160, 1.5 + speed * 0.7, 0.07 + speed * 0.1);
    [587.3, 880, 1174.7].forEach((hz, i) => this.tone(hz * (1 + speed * 0.5), 0.05 + i * 0.09, 2.6, 0.028));
  }
  shutter() {
    this.rush(3400, 1500, 0.07, 0.22);
    this.rush(2200, 900, 0.09, 0.18, 0.09);
    this.tone(1318.5, 0.18, 1.4, 0.04);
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

  private sculpted = 0;
  /** Land moving under a finger: a low note and a rumble, different for each tool. */
  sculpt(tool: SculptTool) {
    const now = this.ctx?.currentTime ?? 0;
    if (now - this.sculpted < 0.13) return;
    this.sculpted = now;
    const [note, from, to, seconds, level] = {
      mountain: [130.8, 90, 330, 0.7, 0.16], volcano: [98, 70, 520, 1.1, 0.2], crater: [65.4, 700, 60, 0.8, 0.24],
      dig: [174.6, 420, 110, 0.5, 0.12], smooth: [392, 1500, 600, 0.45, 0.03],
    }[tool] as [number, number, number, number, number];
    this.rush(from, to, seconds, level);
    this.tone(note * (1 + Math.floor(Math.random() * 3) * 0.125), 0, seconds * 1.6, tool === 'smooth' ? 0.02 : 0.06, 'triangle');
  }

  /** Somebody calling, on their own world's instrument. Little ones are an octave and a bit higher. */
  call(instrument: Instrument, kind: Creature, home: number, young: boolean, level: number, pan = 0, delay = 0) {
    if (kind === 'skywhale') return this.song(young ? 7 : 0, level, pan, delay);
    const up = home + (young ? 7 : 0);
    const [steps, apart] = CALLS[kind];
    steps.forEach((step, i) => this.play(kind === 'beetle' ? 'crystal' : instrument, Math.max(0, up + step), level * (i ? 0.8 : 1), pan, true, delay + i * apart));
    // Whales sing under the water as well as over it, and faintly, a long way up, where even a phone can play it.
    if (kind === 'whale') {
      [0, 2].forEach((i) => this.tone(hertz(Math.max(0, up - 8 + i)), delay + i * 0.5, 3.2, level * 0.3, 'triangle'));
      this.sing(steps.map((step) => Math.max(0, up + step) + 15), apart, level * 0.3, { pan, delay, waver: 0.008 });
    }
    // and rays leave a trail of bubbles.
    if (kind === 'ray') [0, 0.13, 0.22].forEach((at, i) => this.rush(500 + i * 260, 1500 + i * 300, 0.09, level * 0.32, delay + 0.1 + at));
  }
  /** A voice that slides from one note to the next, `seconds` each, and wavers a little as it goes. */
  private sing(steps: readonly number[], seconds: number, level: number, { pan = 0, delay = 0, type = 'sine' as OscillatorType, waver = 0.01, rate = 4.6 } = {}) {
    const { ctx } = this;
    if (!ctx || !useSettings.getState().soundOn || level < 0.002) return;
    const t = ctx.currentTime + delay;
    const long = seconds * steps.length;
    const voice = ctx.createOscillator();
    voice.type = type;
    const pitch = voice.frequency;
    pitch.setValueAtTime(hertz(steps[0]!) * 0.93, t);
    steps.forEach((step, i) => {
      pitch.exponentialRampToValueAtTime(hertz(step), t + seconds * (i + 0.34));
      pitch.setValueAtTime(hertz(step), t + seconds * (i + 0.72));
    });
    pitch.exponentialRampToValueAtTime(hertz(steps.at(-1)!) * 0.9, t + long);
    const wobble = ctx.createOscillator();
    const depth = ctx.createGain();
    wobble.frequency.value = rate;
    depth.gain.value = hertz(steps[0]!) * waver;
    wobble.connect(depth).connect(pitch);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    steps.forEach((_, i) => {
      gain.gain.linearRampToValueAtTime(level, t + seconds * (i + 0.4));
      gain.gain.linearRampToValueAtTime(level * 0.55, t + seconds * (i + 0.98));
    });
    gain.gain.exponentialRampToValueAtTime(0.0001, t + long + seconds * 0.7);
    let out: AudioNode = gain;
    if (ctx.createStereoPanner) {
      const side = ctx.createStereoPanner();
      side.pan.value = Math.max(-0.85, Math.min(0.85, pan));
      out = gain.connect(side);
    }
    voice.connect(gain);
    out.connect(this.master);
    out.connect(this.wet);
    for (const o of [voice, wobble]) { o.start(t); o.stop(t + long + seconds * 0.75); }
    voice.onended = () => { voice.disconnect(); wobble.disconnect(); depth.disconnect(); gain.disconnect(); out.disconnect(); };
  }
  private verse = 0;
  /** What is sung in the clouds of a giant: long and slow, and never the same twice running. `higher` is in steps of the scale. */
  song(higher: number, level: number, pan = 0, delay = 0) {
    const verse = SONG[this.verse++ % SONG.length]!.map((step) => step + higher);
    const slow = higher > 5 ? 0.85 : 1.25;
    this.sing(verse, slow, level * 0.8, { pan, delay, waver: 0.008, rate: 3.6 });
    this.sing(verse.map((step) => step - 5), slow, level * 0.5, { pan, delay: delay + 0.05, type: 'triangle', waver: 0.006, rate: 3.1 });
    this.sing(verse.map((step) => step + 5), slow, level * 0.12, { pan: -pan, delay: delay + 0.3, waver: 0.012, rate: 4.4 });
  }
  /** Somebody small singing back, on a breath: the same song, higher up. */
  singBack(verse: number) {
    this.sing(SONG[verse % SONG.length]!.map((step) => step + 5), 0.5, 0.11, { waver: 0.014, rate: 5.2 });
    this.sing(SONG[verse % SONG.length]!.map((step) => step + 10), 0.5, 0.025, { waver: 0.014, rate: 5.4 });
  }
  /** Somebody enormous on their way up, who will be out in the light after so many seconds. */
  rise(breaks: number) {
    // Felt before it is heard.
    [-10, -7, -5].forEach((step, i) => this.depth(hertz(step), i * 0.5, breaks + 1.6 - i * 0.5, 0.15 - i * 0.03));
    [0, 1, 2, 3].forEach((i) => this.rush(70 + i * 18, 150 + i * 50, breaks * 0.62, 0.05 + i * 0.03, i * breaks * 0.2));
    // Cloud thrown aside, and all the light there is.
    this.rush(180, 2600, 1.1, 0.2, breaks - 0.25);
    this.rush(1500, 140, 4.4, 0.13, breaks + 0.5);
    [-5, 0, 3, 5, 7].forEach((step, i) => this.tone(hertz(step), breaks + i * 0.05, 9, 0.12 - i * 0.012, 'triangle'));
    // High enough for the speaker of a phone, which lets next to nothing of all that through.
    [10, 12, 13, 15, 17, 20].forEach((step, i) => this.tone(hertz(step), breaks + 0.2 + i * 0.14, 8, 0.092 - i * 0.007));
    [15, 18, 20, 22].forEach((step, i) => this.tone(hertz(step), breaks + 1.7 + i * 0.5, 7, 0.05 - i * 0.006));
  }
  /** Something coming down out of the sky: nothing at all to begin with, then the rush of it, and the blow a moment after its light. */
  fall(shows: number, lands: number, felt: number) {
    const way = lands - shows;
    [19, 17, 15].forEach((step, i) => this.tone(hertz(step), shows + i * 0.14, 2.2, 0.03 - i * 0.006));
    this.rush(260, 1900, way * 0.92, 0.1, shows + 0.2);
    this.rush(3600, 700, way * 0.8, 0.045, shows + 0.5);
    // Bits breaking off it.
    [0.55, 0.6, 0.78, 0.82].forEach((k, i) => this.rush(4200 - i * 500, 1400, 0.12, 0.06, shows + way * k));
    // Felt through the ground first, and high enough for a phone to play some of it.
    this.rush(900, 70, 1.6, 0.3, felt);
    this.rush(240, 48, 4.6, 0.34, felt + 0.05);
    [-10, -9, -5].forEach((step, i) => this.tone(hertz(step), felt + i * 0.04, 5 - i, 0.24 - i * 0.05, 'triangle'));
    [0, 0.21, 0.5, 0.92, 1.5].forEach((at, i) => this.rush(620 - i * 60, 180, 0.4, 0.09 - i * 0.012, felt + 0.7 + at));
    // And then how quiet it is.
    [5, 8, 10, 13, 15].forEach((step, i) => this.tone(hertz(step), felt + 2.6 + i * 0.42, 6, 0.045 - i * 0.004));
  }
  /** There it is. */
  found() { [10, 13, 15, 18].forEach((step, i) => this.tone(hertz(step), i * 0.11, 2.4, 0.055 - i * 0.006)); }
  /** Into a pocket: a rustle, and the same chord the other way round, low enough to be the end of something. */
  keep() {
    this.rush(1800, 420, 0.22, 0.08);
    [0, 5, 8, 10, 13, 15, 20].forEach((step, i) => this.tone(hertz(step), 0.12 + i * 0.1, 4.6, 0.075 - i * 0.007, i < 2 ? 'triangle' : 'sine'));
  }
  /** A low note that comes up slowly, and is gone again by the end. */
  private depth(hz: number, delay: number, seconds: number, level: number) {
    const { ctx } = this;
    if (!ctx || !useSettings.getState().soundOn) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(hz * 0.97, t);
    o.frequency.linearRampToValueAtTime(hz, t + seconds * 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + seconds * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    o.connect(g);
    g.connect(this.master);
    g.connect(this.wet);
    o.start(t);
    o.stop(t + seconds + 0.05);
  }
  /** Contented humming, through a great deal of fur. */
  hum(young: boolean, level: number, pan = 0, delay = 0) {
    const steps = [[7, 8, 7], [8, 10, 8], [7, 5, 7]][Math.floor(Math.random() * 3)]!.map((step) => step + (young ? 5 : 0));
    this.sing(steps, 0.55, level * 0.75, { pan, delay, type: 'triangle', waver: 0.02, rate: 6 });
  }
  /**
   * A stone that has been tapped: its world's own instrument, and over it whatever the stone is made of.
   * `step` is the note, and `small` runs from 0 for a boulder to 1 for a crumb.
   */
  stone(ring: Ring, instrument: Instrument, step: number, small = 0.5, level = 1, pan = 0, delay = 0) {
    const hz = hertz(step + 5);
    const own = (up: number, loud: number) => this.play(instrument, step + up, 0.2 * loud * level, pan, true, delay);
    const part = (times: number, seconds: number, loud: number, type?: OscillatorType) => this.tone(hz * times, delay, seconds * (1.25 - small * 0.5), loud * level, type);
    if (ring === 'chime') { own(5, 0.7); part(2, 1.8, 0.05); part(5.4, 0.7, 0.018); part(8.9, 0.3, 0.008); }
    else if (ring === 'sing') { own(5, 0.45); part(2, 3.2, 0.06); part(4.02, 2.2, 0.018); }
    // The voice of a bell: its notes don't belong to any scale, and the lowest goes on longest.
    else if (ring === 'toll') { own(-5, 0.5); part(0.5, 5, 0.12, 'triangle'); part(1, 4.2, 0.08); part(1.2, 3, 0.04); part(1.5, 2.4, 0.03); part(2, 2, 0.035); part(2.67, 1.1, 0.018); }
    else if (ring === 'knock') { own(0, 0.8); part(0.75, 0.16, 0.13, 'triangle'); this.rush(700, 260, 0.07, 0.12 * level, delay); }
    else if (ring === 'click') { own(5, 0.7); part(3.1, 0.09, 0.05, 'triangle'); this.rush(3200, 1500, 0.035, 0.13 * level, delay); }
    else if (ring === 'crunch') { own(0, 0.45); [0, 0.06, 0.1, 0.17].forEach((at, i) => this.rush(4200 - i * 500, 1600, 0.05, (0.1 - i * 0.015) * level, delay + at)); }
    // Sand sliding down: a hum that comes up from nowhere, and grains hissing over it.
    else { own(-5, 0.3); [0.5, 0.502, 1].forEach((times, i) => this.depth(hz * times, delay, 2.6, (0.12 - i * 0.03) * level)); this.rush(2600, 1500, 1.9, 0.035 * level, delay); }
  }
  /** A stone coming up out of the dust, or going back to where it lay. */
  lift(up: boolean) {
    this.rush(up ? 900 : 700, up ? 2400 : 240, up ? 0.28 : 0.16, 0.09);
    (up ? [10, 15] : [8]).forEach((step, i) => this.tone(hertz(step), i * 0.09, 1.1, 0.05));
  }
  /** The spark: a crack, and what is left of it ringing. */
  spark() {
    this.rush(6200, 900, 0.09, 0.3);
    this.rush(3000, 5200, 0.5, 0.045, 0.05);
    [20, 22, 25].forEach((step, i) => this.tone(hertz(step), 0.05 + i * 0.05, 1.2, 0.026));
  }
  /** Knuckles on a shell, and something inside knocking back. */
  knock(level = 1) {
    this.rush(1500, 500, 0.06, 0.12 * level);
    this.tone(392, 0, 0.16, 0.09 * level, 'triangle');
    [0.3, 0.44].forEach((at) => { this.tone(587.3, at, 0.12, 0.045 * level, 'triangle'); this.rush(2400, 1200, 0.03, 0.05 * level, at); });
  }
  /** A shell giving way bit by bit, and light coming out. */
  hatch() {
    [0, 0.22, 0.38, 0.72, 0.86, 1.02, 1.12].forEach((at, i) => { this.rush(3600 - i * 160, 900, 0.045, 0.1 + i * 0.014, at); this.tone(740 + (i % 3) * 90, at, 0.07, 0.03, 'triangle'); });
    [10, 12, 14, 15, 17, 20].forEach((step, i) => this.tone(hertz(step), 1.2 + i * 0.09, 2.8, 0.06 - i * 0.005));
  }
  /** Dawn: a slow chord that opens as the light comes up. */
  dawn() {
    [0, 3, 5, 7].forEach((step, i) => this.tone(hertz(step), 0.6 + i * 1.3, 8.5, 0.075, 'triangle'));
    [10, 12, 14, 15].forEach((step, i) => this.tone(hertz(step), 4.2 + i * 1.05, 5.5, 0.032));
  }
  /** Somebody large leaving the water, or coming back to it. */
  splash(level: number, leaving: boolean) {
    this.rush(leaving ? 500 : 900, leaving ? 1500 : 220, leaving ? 0.9 : 1.6, 0.16 * level);
    if (!leaving) this.tone(82.4, 0, 0.7, 0.14 * level, 'triangle');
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
