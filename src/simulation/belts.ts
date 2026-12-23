/** Asteroid belts: scenery that circles the star. Nothing in the climate depends on them. */
import type { AsteroidBelt, Planet } from '../types/planet';
import { uid } from '../utils/math';
import { auToScene, orbitalPeriod } from './orbitalPhysics';
import { ringOuter } from './planetFactory';

export const MAX_BELTS = 3;

export const BELT_LIMITS = {
  width: [0.06, 0.6],
  density: [0.05, 1],
} as const satisfies Record<string, readonly [number, number]>;

const NAMES = ['The Shoals', 'Cinder Reach', 'The Driftway', 'Pebble Run', 'The Long Scatter'];

/** Inner and outer edge, in AU. */
export const beltRange = (b: Pick<AsteroidBelt, 'distance' | 'width'>) =>
  [b.distance * (1 - b.width / 2), b.distance * (1 + b.width / 2)] as const;

/** Inner and outer edge, in scene units. */
export const beltEdges = (b: Pick<AsteroidBelt, 'distance' | 'width'>, room = 0) => {
  const [inner, outer] = beltRange(b);
  return [auToScene(inner, room), auToScene(outer, room)] as const;
};

/** Radians the middle of a belt turns per simulation second. */
export const beltSpeed = (distance: number) => (Math.PI * 2) / orbitalPeriod(distance);

/** How far from a world's centre it keeps a belt clear of rocks, in scene units. */
export const clearing = (p: Pick<Planet, 'rings' | 'type'>, radius: number) =>
  radius * (p.rings ? ringOuter(p.type) * 1.08 : 1.7);

/** The nearest stretch with room for a belt between the worlds and belts already there. */
export function findOpenBelt(width: number, planets: readonly Planet[], belts: readonly AsteroidBelt[], room = 0): number {
  const taken = [
    ...planets.map((p) => {
      const a = auToScene(p.distance, room);
      const clear = clearing(p, p.radius);
      return [a * (1 - p.eccentricity) - clear, a * (1 + p.eccentricity) + clear] as const;
    }),
    ...belts.map((b) => beltEdges(b, room)),
  ];
  let best = 1.8;
  let bestScore = -Infinity;
  for (let d = 0.8; d < 16; d *= 1.02) {
    const [inner, outer] = beltEdges({ distance: d, width }, room);
    const gap = Math.min(9, ...taken.map(([lo, hi]) => Math.max(lo - outer, inner - hi)));
    // Any clear stretch will do, so prefer the closest one.
    const score = Math.min(gap, 0.6) * 10 - auToScene(d) * 0.05;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return Math.round(best * 100) / 100;
}

export function createBelt(planets: readonly Planet[], belts: readonly AsteroidBelt[], room = 0): AsteroidBelt {
  const width = 0.22;
  const used = new Set(belts.map((b) => b.name));
  return {
    id: uid(),
    name: NAMES.find((n) => !used.has(n)) ?? `Belt ${belts.length + 1}`,
    distance: findOpenBelt(width, planets, belts, room),
    width,
    density: 0.6,
    color: '#a8957f',
    seed: Math.floor(Math.random() * 9000) + 10,
  };
}
