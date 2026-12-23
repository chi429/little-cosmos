/** Where a living world's night sea has been touched. The glow spreads and fades within a few seconds. */
import { clamp } from '../utils/math';
import type { Point } from './moons';

/** How many places can glow at once; the oldest makes way. */
export const TOUCHES = 32;
const FADE_SECONDS = 4.6;
/** Radians between touches along a stroke, close enough to join into one line. */
const SPACING = 0.05;
/** How many touches at the end of a long stroke trail off, so it never ends in a hard edge. */
const TAIL = 14;
/** A jump longer than this is a new stroke. */
const LONGEST = 0.5;

export interface Touch extends Point {
  /** How much of its glow is left, 0–1. */
  left: number;
}

const angle = (a: Point, b: Point) => Math.acos(clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1));

export class SeaGlow {
  planetId: string | null = null;
  readonly touches: Touch[] = [];
  private tip: Point | null = null;

  /** Touch the sea at a direction from the world's centre. Returns how far this stroke has moved on, in radians. */
  stir(planetId: string, at: Point): number {
    if (this.planetId !== planetId) this.reset();
    this.planetId = planetId;
    const from = this.tip;
    const gap = from ? angle(from, at) : Infinity;
    if (gap > LONGEST) {
      this.add(at);
      return 0;
    }
    if (gap < SPACING) {
      // Held still, it keeps glowing under the finger.
      const last = this.touches.at(-1);
      if (last) last.left = Math.max(last.left, 0.9);
      return 0;
    }
    const steps = Math.floor(gap / SPACING);
    for (let i = 1; i <= steps; i++) {
      const t = (i * SPACING) / gap;
      const p = { x: from!.x + (at.x - from!.x) * t, y: from!.y + (at.y - from!.y) * t, z: from!.z + (at.z - from!.z) * t };
      const n = Math.hypot(p.x, p.y, p.z);
      this.add({ x: p.x / n, y: p.y / n, z: p.z / n });
    }
    return steps * SPACING;
  }

  /** How brightly the touch at this place in the list glows, 0–1. */
  glow(i: number) {
    const from = i + 1 + TOUCHES - this.touches.length; // 1 for the next to make way
    return this.touches[i]!.left * Math.min(1, from / TAIL);
  }

  private add(p: Point) {
    this.tip = { ...p };
    this.touches.push({ ...p, left: 1 });
    if (this.touches.length > TOUCHES) this.touches.shift();
  }

  /** The finger has left the water. */
  lift() {
    this.tip = null;
  }

  advance(dt: number) {
    for (const t of this.touches) t.left -= dt / FADE_SECONDS;
    while (this.touches.length && this.touches[0]!.left <= 0) this.touches.shift();
  }

  reset() {
    this.touches.length = 0;
    this.tip = null;
    this.planetId = null;
  }
}

export const seaGlow = new SeaGlow();
