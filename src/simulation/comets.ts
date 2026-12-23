/** Comets the player has sent. They fall round the star, as real ones do, and fade once they are far away. */
import { clamp, damp } from '../utils/math';
import type { Point } from './moons';

/** How many fly at once, and how many can be drawn while older ones fade to make room. */
export const MAX_THROWN = 4;
export const THROWN_SLOTS = MAX_THROWN + 2;
/** Pull of the star, in scene units and seconds. Stylised, so that a gentle flick near it swings right round. */
const PULL = 700;
/** Keeps a comet that dives straight at the star from being flung out at a silly speed. */
const SOFT = 3.2;
const SPEED = [5.5, 17] as const;
/** How far one may stray before it fades, and how long the most settled of them stays. */
const FAR = 78;
const LONGEST = 70;
const FADE_SECONDS = 2.4;

export interface Comet extends Point {
  id: number;
  /** Which of the drawn comets it is. */
  slot: number;
  velocity: Point;
  /** Everything about it is this much larger, so that it suits a view from further back. */
  scale: number;
  age: number;
  /** Still under the player's finger. */
  held: boolean;
  /** Counts down once it has started to go; null until then. */
  fading: number | null;
}

const length = (p: Point) => Math.hypot(p.x, p.y, p.z);

/** How strongly the star brings out a comet's tails at this distance, 0–1. */
export const boil = (away: number) => clamp(Math.pow(17 / Math.max(away, 1), 0.8), 0.16, 1);

export class CometThrower {
  readonly comets: Comet[] = [];
  private next = 1;
  private to: Point = { x: 0, y: 0, z: 0 };

  get held() {
    return this.comets.find((c) => c.held) ?? null;
  }

  /** Lights a comet under the player's finger. The oldest makes way if there are too many. */
  hold(at: Point, scale = 1) {
    this.release();
    const flying = this.comets.filter((c) => c.fading === null);
    if (flying.length >= MAX_THROWN) flying[0]!.fading = 1;
    if (this.comets.length >= THROWN_SLOTS) this.comets.shift();
    const slot = Array.from({ length: THROWN_SLOTS }, (_, i) => i).find((i) => !this.comets.some((c) => c.slot === i))!;
    this.to = at;
    this.comets.push({ id: this.next++, slot, ...at, velocity: { x: 0, y: 0, z: 0 }, scale, age: 0, held: true, fading: null });
  }

  moveTo(at: Point) {
    this.to = at;
  }

  /** Lets go. One that was barely moving is sent gently round the star instead of dropping into it. */
  release() {
    const c = this.held;
    if (!c) return null;
    c.held = false;
    const v = c.velocity;
    const flick = length(v) / c.scale;
    if (flick < 1.5) {
      const away = length(c) || 1;
      // Square to the star, and level with the view it was thrown in.
      const side = { x: -c.z / away, y: c.y / away * 0.2, z: c.x / away };
      const s = (SPEED[0] * 1.35 * c.scale) / (length(side) || 1);
      c.velocity = { x: side.x * s, y: side.y * s, z: side.z * s };
    } else {
      const k = clamp(flick * 0.34, ...SPEED) / flick;
      c.velocity = { x: v.x * k, y: v.y * k, z: v.z * k };
    }
    return c;
  }

  /** `dt` is the comets' own time; `real` moves the one under the finger, even while time is paused. */
  advance(dt: number, real: number, starRadius: number) {
    for (const c of this.comets) {
      if (c.held) {
        const before = { x: c.x, y: c.y, z: c.z };
        for (const k of ['x', 'y', 'z'] as const) {
          c[k] = damp(c[k], this.to[k], 16, real);
          if (real > 0) c.velocity[k] = damp(c.velocity[k], (c[k] - before[k]) / real, 12, real);
        }
        c.age += real;
        continue;
      }
      c.age += dt;
      // Small steps, so the closest swings stay smooth.
      const steps = Math.max(1, Math.ceil(dt / 0.012));
      const h = dt / steps;
      for (let i = 0; i < steps; i++) {
        const r = length(c) / c.scale;
        const a = -PULL / Math.pow(r * r + SOFT * SOFT, 1.5);
        for (const k of ['x', 'y', 'z'] as const) {
          c.velocity[k] += a * c[k] * h;
          c[k] += c.velocity[k] * h;
        }
      }
      const away = length(c);
      if (c.fading === null && (away > FAR * c.scale || c.age > LONGEST || away < starRadius * 0.9)) c.fading = away < starRadius ? 0.35 : FADE_SECONDS;
      if (c.fading !== null) c.fading -= dt;
    }
    for (let i = this.comets.length - 1; i >= 0; i--) if ((this.comets[i]!.fading ?? 1) <= 0) this.comets.splice(i, 1);
  }

  /** How brightly one shows, 0–1. */
  shine(c: Comet) {
    return Math.min(1, c.age / 0.5) * (c.fading === null ? 1 : clamp(c.fading / FADE_SECONDS, 0, 1));
  }

  reset() {
    this.comets.length = 0;
  }
}

export const thrown = new CometThrower();
