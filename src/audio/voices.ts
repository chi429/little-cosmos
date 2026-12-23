/**
 * The instruments worlds play. Each note is worked out once, a sample at a
 * time, and kept: playing it again costs next to nothing, even on a phone.
 */
import type { Note } from '../simulation/music';

export type Instrument = Note['voice'];

/** One pure tone among those that make up a note. Times are in seconds, at middle C. */
interface Overtone {
  /** Its pitch, compared with the note's own. */
  ratio: number;
  level: number;
  rise: number;
  /** How long it is held before it starts to fade. */
  hold: number;
  /** How long it takes to fade to about a third. */
  fade: number;
}
const o = (ratio: number, level: number, rise: number, hold: number, fade: number): Overtone => ({ ratio, level, rise, hold, fade });

const INSTRUMENTS: Record<Instrument, { seconds: number; overtones: Overtone[] }> = {
  // A wooden bar: a round note under a quick knock.
  wood: { seconds: 1.8, overtones: [o(1, 1, 0.004, 0, 0.34), o(2.002, 0.16, 0.004, 0, 0.2), o(3.93, 0.26, 0.002, 0, 0.06), o(9.2, 0.07, 0.001, 0, 0.02)] },
  bell: { seconds: 4, overtones: [o(1, 1, 0.006, 0, 0.95), o(1.003, 0.4, 0.006, 0, 1), o(2, 0.34, 0.004, 0, 0.6), o(2.76, 0.2, 0.003, 0, 0.36), o(5.4, 0.09, 0.002, 0, 0.14)] },
  harp: { seconds: 2.8, overtones: [o(1, 1, 0.004, 0, 0.62), o(2, 0.42, 0.003, 0, 0.36), o(3, 0.2, 0.003, 0, 0.22), o(4, 0.1, 0.002, 0, 0.14), o(5, 0.05, 0.002, 0, 0.09)] },
  // A wet finger round the rim of a glass: it swells, and wavers a little.
  glass: { seconds: 4.4, overtones: [o(1, 1, 0.09, 0.15, 0.95), o(1.0045, 0.55, 0.14, 0.2, 1), o(2.01, 0.12, 0.05, 0, 0.7), o(3.02, 0.1, 0.02, 0, 0.35)] },
  // Every overtone comes in a little after the last, which is what makes it sound like brass.
  horn: { seconds: 3.4, overtones: [1, 2, 3, 4, 5, 6, 7].map((n) => o(n, [1, 0.8, 0.56, 0.34, 0.2, 0.11, 0.06][n - 1]!, 0.1 + n * 0.035, 0.62 - n * 0.05, 0.42 - n * 0.03)) },
  crystal: { seconds: 5, overtones: [o(1, 1, 0.003, 0, 1.2), o(1.0025, 0.7, 0.003, 0, 1.25), o(2.0, 0.3, 0.003, 0, 0.9), o(3.01, 0.22, 0.002, 0, 0.6), o(4.2, 0.12, 0.002, 0, 0.4), o(6.8, 0.07, 0.001, 0, 0.16)] },
  chime: { seconds: 2.2, overtones: [o(1, 1, 0.002, 0, 0.5), o(2.76, 0.24, 0.001, 0, 0.2), o(5.4, 0.08, 0.001, 0, 0.08)] },
  // Two notes a hair apart, breathing in and out for as long as the next takes to arrive.
  hum: { seconds: 17, overtones: [o(1, 1, 5, 3, 3.2), o(1.004, 0.7, 6, 3, 3), o(2, 0.5, 5.5, 2.5, 2.8), o(3, 0.22, 6.5, 2, 2.4), o(4, 0.1, 7, 1.5, 2)] },
};
/** So that they all sound about as loud as each other. */
const LOUDNESS: Record<Instrument, number> = { wood: 0.85, bell: 0.62, harp: 0.72, glass: 0.66, horn: 0.34, crystal: 0.5, chime: 0.6, hum: 0.42 };

const MIDDLE_C = 261.6;

/** The sound of one note, as samples between -1 and 1. */
export function pluck(instrument: Instrument, hz: number, rate: number): Float32Array {
  const { seconds, overtones } = INSTRUMENTS[instrument];
  // Small things ring for less time than large ones.
  const stretch = instrument === 'hum' || instrument === 'horn' ? 1 : Math.pow(MIDDLE_C / hz, 0.32);
  const length = Math.floor(seconds * stretch * rate);
  const out = new Float32Array(length);
  for (const { ratio, level, rise, hold, fade } of overtones) {
    const pitch = hz * ratio;
    if (pitch > rate * 0.4) continue;
    // Turning a point round a circle is far quicker than a sine for every sample.
    const c = Math.cos((Math.PI * 2 * pitch) / rate);
    const s = Math.sin((Math.PI * 2 * pitch) / rate);
    let x = 1;
    let y = 0;
    const up = Math.max(1, Math.floor(rise * rate));
    const from = up + Math.floor(hold * stretch * rate);
    const less = Math.exp(-1 / (fade * stretch * rate));
    let loud = level * LOUDNESS[instrument];
    for (let i = 0; i < length; i++) {
      const next = x * c - y * s;
      y = x * s + y * c;
      x = next;
      if (i > from) loud *= less;
      out[i]! += y * loud * (i < up ? 0.5 - 0.5 * Math.cos((Math.PI * i) / up) : 1);
    }
  }
  // Never cut off with a click.
  const tail = Math.min(length, Math.floor(rate * 0.12));
  for (let i = 0; i < tail; i++) out[length - 1 - i]! *= i / tail;
  let peak = 0;
  for (const v of out) peak = Math.max(peak, Math.abs(v));
  if (peak > 1) for (let i = 0; i < length; i++) out[i]! /= peak;
  return out;
}
