/**
 * What is above a world: clouds that float over it, auroras, and the magnetic field that leads the light of those to
 * its poles. Each is as it would be by itself until the player says otherwise. Clouds need air to float in, and auroras
 * need air to glow in and a field to follow.
 */
import type { Likeness, Planet, PlanetType, Skies } from '../types/planet';
import { seeded, smoothstep } from '../utils/math';
import { isGiant } from './planetFactory';

/** With the slider all the way up there is half as much cloud again as the wettest world has by itself. */
export const MOST_CLOUD = 1.5;

/** Earth's is in the middle; Jupiter's is the strongest of any planet we know well. */
const EARTHLIKE = 0.45;
const FIELDS: Record<PlanetType, number> = {
  gas: 1, 'super-saturn': 0.75, 'hot-jupiter': 0.7, pearl: 0.7, 'ice-giant': 0.6,
  ocean: EARTHLIKE, bloom: EARTHLIKE, lantern: EARTHLIKE, aurora: 0.6, reef: EARTHLIKE,
  ice: 0.35, rocky: 0.3, dwarf: 0.15, crystal: 0.2,
};
/** Of the real worlds that land can be laid out like, only two have a field of their own. */
const KNOWN: Partial<Record<Likeness, number>> = { earth: EARTHLIKE, mercury: 0.1 };

type Sky = Pick<Planet, 'type' | 'atmosphere' | 'water' | 'life' | 'land' | 'sky'>;

export const fieldOf = (p: Pick<Sky, 'type' | 'land' | 'sky'>) =>
  p.sky?.field ?? (p.land.like && !isGiant(p.type) && p.type !== 'crystal' ? KNOWN[p.land.like] ?? 0 : FIELDS[p.type]);

/** How cloudy it is by itself. Clouds are made of water, so it takes both a sea and the air; a giant has a few that float above the rest. */
const naturalClouds = (p: Sky) =>
  p.type === 'crystal' ? 0 : isGiant(p.type) ? (p.type === 'ice-giant' ? 0.25 : 0.1)
    : (smoothstep(0.08, 0.5, p.atmosphere) * smoothstep(0.02, 0.45, p.water) * (p.type === 'reef' ? 0.58 : 1)) / MOST_CLOUD;
export const cloudsAbove = (p: Sky) => p.sky?.clouds ?? naturalClouds(p);

/** Ice worlds grow theirs once they have thick air and living things. */
const naturalAurora = (p: Sky) => (p.type === 'aurora' ? 1 : p.type === 'ice' ? p.life * smoothstep(0.35, 0.8, p.atmosphere) : 0.45);
export const auroraOf = (p: Sky) => p.sky?.aurora ?? naturalAurora(p);

/** Too little air for clouds to float in, or for an aurora to glow in. */
const THIN = 0.02;
const inAir = (atmosphere: number) => smoothstep(THIN, 0.1, atmosphere);
/** How cloudy it is drawn: 1 is as cloudy as a world gets by itself. */
export const cloudCover = (p: Sky) => (p.sky?.clouds === undefined ? naturalClouds(p) : p.sky.clouds * inAir(p.atmosphere)) * MOST_CLOUD;
/** How bright its auroras are, once the air and the field have had their say. */
export const auroraGlow = (p: Sky) => auroraOf(p) * inAir(p.atmosphere) * smoothstep(0, 0.1, fieldOf(p));

/** How far a world's magnetic poles are from the ones it turns round, in radians. Earth's are 10° or so apart, Saturn's not at all, and those of the ice giants are far out. */
export const fieldTilt = (p: Pick<Planet, 'type' | 'seed'> & { clouds?: Planet['clouds'] }) => {
  const like = isGiant(p.type) ? p.clouds?.like : undefined;
  if (like === 'uranus') return 1.03;
  if (like === 'neptune') return 0.82;
  if (like === 'saturn' || p.type === 'super-saturn') return 0.01;
  // The light painted on these goes round the poles they turn on.
  if (p.type === 'ice' || p.type === 'aurora') return 0;
  return p.type === 'ice-giant' ? 0.9 : 0.1 + seeded(p.seed, 71) * 0.16;
};

/** A sky that nobody has touched is not worth keeping note of. */
export const tidySky = (s: Skies): Skies | undefined =>
  (s.clouds === undefined && s.aurora === undefined && s.field === undefined && !s.lines ? undefined : s);

export const cloudsWord = (v: number) => (v < 0.02 ? 'None' : v < 0.25 ? 'A few' : v < 0.55 ? 'Some' : v < 0.85 ? 'Many' : 'Nearly everywhere');
export const auroraWord = (v: number) => (v < 0.02 ? 'None' : v < 0.35 ? 'Faint' : v < 0.7 ? 'Bright' : 'Dazzling');
export const fieldWord = (v: number) => (v < 0.02 ? 'None' : v < 0.35 ? 'Weak' : v < 0.58 ? 'Like Earth’s' : v < 0.93 ? 'Strong' : 'Like Jupiter’s');

/** What to say about a sky: whatever is missing first, then what is going on in it. */
export function skyNote(p: Sky): string {
  if (p.atmosphere <= THIN + 0.02) return 'With hardly any air, clouds have nothing to float in and auroras nothing to light up. Try the Atmosphere slider.';
  if (fieldOf(p) < 0.02) return 'It has no magnetic field, as on Mars and Venus, so there are no rings of light round its poles.';
  if (auroraOf(p) < 0.02) return 'A magnetic field turns aside most of what its star throws at it.';
  return isGiant(p.type) ? 'Its star throws tiny bits of itself at it. The magnetic field leads some to the poles, and there the air glows pink and violet.'
    : 'Its star throws tiny bits of itself at it. The magnetic field leads some to the poles, and there the air glows green.';
}
