/**
 * Three worlds falling into step. The view rises above them, and one lap of
 * the outermost strings both hearts, closing them one after the other. Like a
 * moon breaking up it runs in real time, whatever the speed of the game.
 */
import { clamp, lerp, smoothstep } from '../utils/math';
import { meeting, wrap } from './harmony';
import type { Body } from './runtime';

const TAU = Math.PI * 2;
/** Seconds for the view to rise. Nothing is strung until it is nearly there. */
export const RISE_SECONDS = 3.2;
/** Seconds the outermost world takes to go round once. */
const LAP_SECONDS = 13;
/** Seconds to look at the finished hearts. */
const HOLD_SECONDS = 4.6;
/** Anyone who has seen it before can bring the interface back after this long. */
export const SKIPPABLE_AFTER = 5;

export interface Hearts {
  /** From the star outwards. Each laps twice for every lap of the next. */
  ids: readonly [string, string, string];
  age: number;
  /** How much further the innermost has to go so that both hearts point the same way. */
  catchUp: number;
  /** Laps of the outermost world since the first thread. */
  laps: number;
  /** Seconds since the last heart closed. */
  held: number;
  /** Bearing for the camera, with the hearts the right way up. */
  bearing: number;
}

class HeartsTracker {
  current: Hearts | null = null;
  /** The view is looking down on them, and stays there until it is sent somewhere else. */
  framing = false;
  bearing = 0;
  /** How far each of the three goes round in this frame, in radians. */
  readonly led = new Map<string, number>();

  begin(ids: Hearts['ids'], bodies: ReadonlyMap<string, Pick<Body, 'phase' | 'omega'>>) {
    const [a, b, c] = ids.map((id) => bodies.get(id));
    if (!a || !b || !c) return false;
    const point = meeting(b, c);
    this.current = {
      ids, age: 0, laps: 0, held: 0,
      // Going further round turns the inner heart back by as much.
      catchUp: wrap(meeting(a, b) - point),
      // The worlds meet at the bottom of a heart, which is the side nearest the camera.
      bearing: Math.atan2(Math.cos(point), Math.sin(point)),
    };
    this.bearing = this.current.bearing;
    this.framing = true;
    return true;
  }

  get weaving() {
    return !!this.current && this.current.age >= RISE_SECONDS;
  }

  /** Returns true when the moment is over. */
  advance(real: number): boolean {
    const c = this.current;
    this.led.clear();
    if (!c) return false;
    const before = c.age;
    c.age += real;
    const swell = smoothstep(RISE_SECONDS - 0.6, RISE_SECONDS + 1.6, c.age);
    const done = smoothstep(0, 1.4, c.held);
    const step = (real / LAP_SECONDS) * lerp(lerp(0.12, 1, swell), 0.3, done);
    const eased = (t: number) => smoothstep(0.1, RISE_SECONDS - 0.2, t);
    const extra = c.catchUp * (eased(c.age) - eased(before));
    [4, 2, 1].forEach((laps, i) => this.led.set(c.ids[i]!, TAU * laps * step + (i === 0 ? extra : 0)));
    if (before >= RISE_SECONDS) c.laps += step;
    if (c.laps >= 1) c.held += real;
    return c.held >= HOLD_SECONDS;
  }

  /** How much the rest of the system steps back, 0–1. */
  get quiet() {
    const c = this.current;
    return c ? clamp(c.age / 1.6, 0, 1) : 0;
  }

  finish() {
    this.current = null;
    this.led.clear();
  }

  reset() {
    this.finish();
    this.framing = false;
  }
}
export const hearts = new HeartsTracker();
