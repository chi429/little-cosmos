/**
 * Songs in the clouds of a giant. Each spreads out through them as a ring of light, so that anybody can see
 * where it came from, whether or not they can hear it.
 */
import type { Point } from '../utils/sphere';
import { smoothstep } from '../utils/math';

/** `own` if it was the player who sang it. */
export interface Ripple { at: Point; t: number; own: boolean }
/** How many the clouds can carry at once, how fast one spreads in radians a second, and how long it takes to die away. */
export const RIPPLES = 3;
const SPREADS = 0.32;
const LASTS = 6.5;

class Songs {
  ripples: Ripple[] = [];
  spread(at: Point, own = false) { this.ripples = [{ at, t: 0, own }, ...this.ripples].slice(0, RIPPLES); }
  advance(dt: number) { this.ripples = this.ripples.filter((r) => (r.t += dt) < LASTS); }
  reset() { this.ripples = []; }
}
export const songs = new Songs();

/** How far out a ring is by now, how wide, and how bright. With less motion it doesn't travel: the whole of that side lights up, and dims again. */
export function ringOf({ t, own }: Ripple, calm = false): { far: number; wide: number; bright: number } {
  const dying = smoothstep(LASTS, LASTS * 0.45, t);
  if (calm) return { far: 0, wide: own ? 0.22 : 0.62, bright: 0.75 * smoothstep(0, 1.2, t) * dying };
  const far = SPREADS * t;
  return { far, wide: 0.022 + far * 0.055, bright: smoothstep(0, 0.35, t) * dying * Math.exp(-far * (own ? 1.5 : 0.75)) };
}
