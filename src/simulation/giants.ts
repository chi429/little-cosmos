/**
 * Giants like real ones, in one tap: the four that go round our Sun, and two that go round other stars.
 * A world that takes after one keeps its own name, size, orbit and moons.
 */
import type { Clouds, GiantLike, Planet, PlanetType, Skies } from '../types/planet';
import { NATURAL_CLOUDS, cloudsOf } from './clouds';
import { convertPlanet } from './planetFactory';
import { tidySky } from './skies';

interface Giant {
  label: string;
  blurb: string;
  type: PlanetType;
  color: string;
  clouds: Omit<Clouds, 'shuffle' | 'like'>;
  atmosphere: number;
  rings: boolean;
  /** In degrees, and as a share of its radius. Nobody knows either for worlds round other stars. */
  tilt?: number;
  flattening: number;
  sky: Skies;
}

export const GIANTS_WE_KNOW: Record<GiantLike, Giant> = {
  jupiter: {
    label: 'Jupiter', blurb: 'Bold stripes, and a red storm wider than Earth that people have watched for well over a hundred years.',
    type: 'gas', color: '#d8b48c', clouds: { stripes: 1.25, contrast: 1.35, swirl: 1.25, storms: 0.45, belts: '#99623f', spots: '#c64a28' },
    atmosphere: 0.8, rings: false, tilt: 3, flattening: 0.065, sky: { clouds: 0.1, aurora: 0.75, field: 1 },
  },
  saturn: {
    label: 'Saturn', blurb: 'Soft gold, with stripes so faint that you have to look for them. Haze lies over its clouds.',
    type: 'gas', color: '#dcc08c', clouds: { stripes: 1.7, contrast: 0.55, swirl: 0.12, storms: 0, belts: '#b8935e' },
    atmosphere: 0.92, rings: true, tilt: 27, flattening: 0.098, sky: { clouds: 0, aurora: 0.6, field: 0.75 },
  },
  uranus: {
    label: 'Uranus', blurb: 'Pale blue-green and nearly smooth. It rolls round the Sun lying on its side.',
    type: 'ice-giant', color: '#a9dbe0', clouds: { stripes: 0.6, contrast: 0.15, swirl: 0.1, storms: 0, belts: '#93ccd6' },
    atmosphere: 0.92, rings: false, tilt: 98, flattening: 0.023, sky: { clouds: 0.06, aurora: 0.4, field: 0.6 },
  },
  neptune: {
    label: 'Neptune', blurb: 'White clouds float high above the blue ones. Its winds are the fastest of any planet here.',
    type: 'ice-giant', color: '#7fb0dc', clouds: { stripes: 0.8, contrast: 0.7, swirl: 0.5, storms: 0.12, spots: '#33547f' },
    atmosphere: 0.8, rings: false, tilt: 28, flattening: 0.017, sky: { clouds: 0.4, aurora: 0.4, field: 0.6 },
  },
  'blue-glass': {
    label: 'HD 189733 b', blurb: 'A real world round another star, and deep blue. It may rain glass there, sideways in the wind.',
    type: 'gas', color: '#2f5fb8', clouds: { stripes: 0.7, contrast: 0.9, swirl: 1.6, storms: 0.3, belts: '#173a86', spots: '#7fa8e6' },
    atmosphere: 0.85, rings: false, flattening: 0, sky: { clouds: 0.3, aurora: 0.6, field: 0.7 },
  },
  coal: {
    label: 'TrES-2 b', blurb: 'The darkest world anybody has found. It is blacker than coal, and nobody is sure why.',
    type: 'gas', color: '#1d1a1e', clouds: { stripes: 0.8, contrast: 0.6, swirl: 0.8, storms: 0.2, belts: '#0d0b0e', spots: '#3a1712' },
    atmosphere: 0.35, rings: false, flattening: 0, sky: { clouds: 0, aurora: 0.4, field: 0.7 },
  },
};
export const GIANT_LIKES = Object.keys(GIANTS_WE_KNOW) as GiantLike[];

/** What changes when a giant takes after a real one. Rings that somebody made from moons are kept, whatever the real one has. */
export function takeAfterGiant(p: Planet, like: GiantLike): Partial<Planet> {
  const { type, color, clouds, atmosphere, rings, tilt, flattening, sky } = GIANTS_WE_KNOW[like];
  return {
    ...(p.type !== type && convertPlanet(p, type)),
    color, clouds: { ...clouds, shuffle: 0, like }, atmosphere, airTarget: 0, flattening,
    rings: rings || (p.rings && p.ringBands.length > 0),
    ...(tilt !== undefined && { tilt }),
    sky: tidySky({ ...sky, ...(p.sky?.lines && { lines: true }) }),
  };
}

/** Which real one it still looks like, if nobody has changed its clouds since. */
export function giantLike(p: Pick<Planet, 'type' | 'color' | 'clouds'>): GiantLike | null {
  const { like, ...own } = cloudsOf(p);
  if (!like) return null;
  const real = GIANTS_WE_KNOW[like];
  const keys = Object.keys({ ...NATURAL_CLOUDS, ...real.clouds, ...own }) as (keyof typeof own)[];
  const wanted: Partial<Clouds> = { ...real.clouds, shuffle: 0 };
  return p.type === real.type && p.color === real.color && keys.every((k) => own[k] === wanted[k]) ? like : null;
}
