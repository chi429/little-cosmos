/**
 * The timeline of a moon breaking up. The debris, the new rings and the camera
 * all read it, so they stay together. It runs in real time: the moment plays
 * out the same whether the game is paused or racing.
 */
import type { MoonLook } from '../types/planet';
import { smoothstep } from '../utils/math';
import type { Point } from './moons';

/** Seconds the interface stays out of the way. */
export const SPECTACLE_SECONDS = 8.5;
/** Seconds until the last loose rock has settled. */
export const WRECK_SECONDS = 14;

export interface Wreck {
  planetId: string;
  /** Where the moon was, in planet radii from its world's centre and equator. */
  at: Point;
  look: MoonLook;
  /** Inner edge of the band it becomes, as a share of the way across the rings. */
  inner: number;
  age: number;
  seed: number;
}

/** Inner debris overtakes outer debris, which is what winds the cloud into a ring. It slows as the ring settles. */
const WIND = 3.6;
const CALM = 4.5;
export const winding = (age: number) => WIND * CALM * (1 - Math.exp(-age / CALM));

/** How far debris has spread around the orbit, in radians each way. Past 7 it has closed the circle. */
export const spread = (age: number) => 0.14 + 8 * Math.pow(smoothstep(0.3, 8.4, age), 1.4);

/** How much of the new band can be seen, 0–1. */
export const showing = (age: number) => smoothstep(0.9, 4, age);

/** Glow left over from the break, 0–1. */
export const heat = (age: number) => Math.exp(-age / 2.6);

/** Light the break throws on its world. */
export const flash = (age: number) => (age < 0.05 ? age / 0.05 : Math.exp(-(age - 0.05) * 2.7));

class WreckTracker {
  current: Wreck | null = null;

  begin(wreck: Omit<Wreck, 'age'>) {
    this.current = { ...wreck, age: 0 };
  }

  /** Returns true on the frame the main event ends. */
  advance(dt: number): boolean {
    const w = this.current;
    if (!w) return false;
    const before = w.age;
    w.age += dt;
    if (w.age >= WRECK_SECONDS) this.current = null;
    return before < SPECTACLE_SECONDS && w.age >= SPECTACLE_SECONDS;
  }

  of(planetId: string): Wreck | null {
    return this.current?.planetId === planetId ? this.current : null;
  }

  reset() {
    this.current = null;
  }
}

export const wrecks = new WreckTracker();
