/** The kinds and sizes of star a system can have, and how each one changes the space around it. */
import type { Planet } from '../types/planet';
import { alongLog, clamp, logScale } from '../utils/math';
import { auToScene } from './orbitalPhysics';
import { realStarRadius, trueRadius } from './sizes';

export type StarType =
  | 'red-dwarf' | 'orange' | 'yellow' | 'white'
  | 'blue-giant' | 'red-giant' | 'white-dwarf' | 'pulsar';

export interface Star {
  type: StarType;
  /** Radius compared with the Sun's. */
  size: number;
  /** How far out its heat reaches, if the player has moved the warm zone. Left out, it is whatever suits its kind and size. */
  warmth?: number;
}

/** Smallest, typical and largest. */
type Spread = readonly [number, number, number];

export interface StarInfo {
  label: string;
  blurb: string;
  /** Real sizes for this kind of star, in Suns. */
  size: Spread;
  /** Radius in scene units at each of those sizes. Stylised, or a red giant would swallow the screen. */
  radius: Spread;
  /**
   * How much further out its warmth reaches than our Sun's, at each size.
   * Stylised, but in the right order, and every star can warm an orbit the game allows.
   */
  warmth: Spread;
  /** For drawing it in the interface. */
  color: string;
}

export const STAR_INFO: Record<StarType, StarInfo> = {
  yellow: {
    label: 'Yellow star', blurb: 'Steady and golden, like our Sun.', color: '#ffc95e',
    size: [0.8, 1, 1.4], radius: [1.95, 2.15, 2.4], warmth: [0.85, 1, 1.5],
  },
  orange: {
    label: 'Orange star', blurb: 'A little cooler than the Sun, and it lives far longer.', color: '#ff9b45',
    size: [0.6, 0.75, 0.9], radius: [1.65, 1.85, 2], warmth: [0.6, 0.7, 0.8],
  },
  'red-dwarf': {
    label: 'Red dwarf', blurb: 'Small, dim and spotted. The most common star of all.', color: '#f0553a',
    size: [0.1, 0.35, 0.6], radius: [0.85, 1.25, 1.6], warmth: [0.35, 0.45, 0.55],
  },
  white: {
    label: 'White star', blurb: 'Hot and brilliant, like Sirius.', color: '#f3f6ff',
    size: [1.4, 1.8, 2.6], radius: [2.4, 2.7, 3.1], warmth: [3, 5, 8],
  },
  'blue-giant': {
    label: 'Blue giant', blurb: 'So fierce that its mild orbits are out past Saturn.', color: '#7fb0ff',
    size: [4, 8, 20], radius: [3.1, 3.6, 4.6], warmth: [12, 20, 50],
  },
  'red-giant': {
    label: 'Red giant', blurb: 'An old star, swollen to many times its first size.', color: '#ff6a3c',
    size: [10, 40, 600], radius: [3.8, 4.7, 7], warmth: [4, 10, 150],
  },
  'white-dwarf': {
    label: 'White dwarf', blurb: 'The glowing core of a dead star, no bigger than a planet.', color: '#dcebff',
    size: [0.008, 0.01, 0.02], radius: [0.65, 0.8, 1.05], warmth: [0.36, 0.4, 0.46],
  },
  pulsar: {
    label: 'Pulsar', blurb: 'Only as wide as a city, sweeping the dark with two beams.', color: '#b7a8ff',
    size: [0.000017, 0.000017, 0.000017], radius: [0.55, 0.55, 0.55], warmth: [0.35, 0.35, 0.35],
  },
};

export const createStar = (type: StarType): Star => ({ type, size: STAR_INFO[type].size[1] });
export const DEFAULT_STAR = createStar('yellow');
export const resizeStar = (star: Star, size: number): Star => {
  const [least, , most] = STAR_INFO[star.type].size;
  return { ...star, size: clamp(size, least, most) };
};
/** Pulsars are all alike. */
export const canResize = (type: StarType) => STAR_INFO[type].size[0] < STAR_INFO[type].size[2];

const bySize = ({ type, size }: Star, values: Spread) =>
  canResize(type) ? alongLog(size, STAR_INFO[type].size.map((s, i) => [s, values[i]!] as const)) : values[1];

export const starRadius = (star: Star) => bySize(star, STAR_INFO[star.type].radius);
/** Larger stars of a kind shine more, so their warmth reaches further. */
export const ownWarmth = (star: Star) => bySize(star, STAR_INFO[star.type].warmth);
export const starWarmth = (star: Star) => star.warmth ?? ownWarmth(star);

/** How far the warm zone can be moved. At its furthest, thick air can still make a world mild right at the edge of the star's pull. */
export const WARMTH_LIMITS = [0.35, 60_000] as const;
export const WARMTH_SCALE = logScale([[WARMTH_LIMITS[0], 0], [10, 0.5], [WARMTH_LIMITS[1], 1]], 500);
/** Heats a star up or cools it down, which carries the warm zone out or in. */
export const heatStar = (star: Star, warmth: number): Star => ({ ...star, warmth: Number(clamp(warmth, ...WARMTH_LIMITS).toPrecision(3)) });
/** Back to the heat that suits its kind and size. */
export const restStar = ({ type, size }: Star): Star => ({ type, size });

/** How brightly a real star would have to shine for its warm zone to be there. Light spreads out, so twice as far takes four times as much. */
export function brightnessFor(warmth: number): string {
  const suns = warmth * warmth;
  if (suns < 0.95) return `${Number((suns * 100).toPrecision(2))}% of our Sun’s light`;
  if (suns < 1.05) return 'the light of our Sun';
  const n = Number(suns.toPrecision(2));
  if (n < 1e6) return `the light of ${n.toLocaleString('en')} Suns`;
  return n < 1e9 ? `the light of ${n / 1e6} million Suns` : `the light of ${n / 1e9} billion Suns`;
}

/**
 * How far every orbit is pushed out, in scene units, so none dips into a star larger than ours.
 * A star at its `real` size needs far more room, but enough is enough: worlds are tiny beside it.
 */
export const orbitRoom = (star: Star, real = false) =>
  Math.max(0, (real ? realStarRadius(star) : starRadius(star)) - starRadius(DEFAULT_STAR)) * (real ? 1.35 : 2.5);

/** A world's orbit in scene units, wide enough that even its closest pass clears the star. */
export const orbitSize = (p: Pick<Planet, 'distance' | 'eccentricity' | 'radius'>, star: Star, real = false) => {
  const touching = real ? realStarRadius(star) + trueRadius(p.radius) : starRadius(star) + p.radius;
  return Math.max(auToScene(p.distance, orbitRoom(star, real)), (touching * 1.12) / (1 - p.eccentricity));
};
