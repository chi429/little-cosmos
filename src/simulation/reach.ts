/** How much of a system to show. Drawn to scale, one far-off world can leave the rest too small to see, so there is more than one answer. */
import type { AsteroidBelt, Planet } from '../types/planet';
import { beltEdges } from './belts';
import { auToScene } from './orbitalPhysics';
import { ringOuter } from './planetFactory';
import { orbitRoom, orbitSize, type Star } from './stars';

/** Everything, the crowd nearest the star, or whatever is selected. */
export type Scope = 'all' | 'near' | 'chosen';

/** A view this many times wider than another shows its worlds too small to follow. */
const WIDE = 2.2;
export const isWide = (all: number, part: number) => all > part * WIDE;

/** No view of a system is closer than this, in AU. */
const LEAST = 2.2;
export const leastReach = (star: Star, real: boolean) => auToScene(LEAST, orbitRoom(star, real));

/** How far a world gets from the star, in scene units, with its rings if they are vast. */
export const worldReach = (p: Planet, star: Star, real: boolean) =>
  orbitSize(p, star, real) * (1 + p.eccentricity) + p.radius * (p.type === 'super-saturn' && p.rings ? ringOuter(p.type) : 1);

/** Worlds this many times further out than the last still belong with it. */
const NEXT = 1.6;
/** But not if they are this many times further out than the closer half, or evenly spread worlds would all belong together. */
const FURTHEST = 2;
/** Takes in the closer half of the worlds, and carries on outwards to the next real gap. */
export function innerReach(planets: readonly Planet[], star: Star, real: boolean): number {
  const out = planets.map((p) => worldReach(p, star, real)).sort((a, b) => a - b);
  let i = Math.ceil(out.length / 2) - 1;
  const limit = (out[i] ?? 0) * FURTHEST;
  while (i >= 0 && i + 1 < out.length && out[i + 1]! <= Math.min(out[i]! * NEXT, limit)) i++;
  return Math.max(leastReach(star, real), out[i] ?? 0);
}

/** Takes in every world and belt. */
export const fullReach = (planets: readonly Planet[], belts: readonly AsteroidBelt[], star: Star, real: boolean): number =>
  planets.reduce((far, p) => Math.max(far, worldReach(p, star, real)),
    belts.reduce((far, b) => Math.max(far, beltEdges(b, orbitRoom(star, real))[1]), leastReach(star, real)));
