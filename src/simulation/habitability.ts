/**
 * A deliberately simple habitability model. It captures the intuition (distance,
 * air, water, steadiness) and is a game rule, not a scientific prediction.
 */
import type { EnvironmentState, Planet, PlanetType } from '../types/planet';
import { clamp } from '../utils/math';
import { hasGround, isGiant } from './planetFactory';

/** Comfortable surface range in °C, carried over from the original game. */
export const LIFE_MIN_C = 0;
export const LIFE_MAX_C = 45;
export const MIN_WATER_FOR_LIFE = 0.3;
export const MIN_AIR_FOR_LIFE = 0.15;

const STAR_K = 300;
const FALLOFF = 0.35;
const GREENHOUSE_K = 24;
/** Nowhere is colder than this, however far from any star: it is the last of the warmth from when the universe began. */
const COLDEST_K = 2.7;

export const greenhouse = (atmosphere: number) => atmosphere * GREENHOUSE_K;

/**
 * `warmth` here and below is the star's: how much further its heat reaches than
 * a yellow star's. A world twice as far from a star twice as warm feels the same.
 */
export const surfaceTemperature = (p: Pick<Planet, 'distance' | 'atmosphere'>, warmth = 1) =>
  Math.max(COLDEST_K, STAR_K / Math.pow(p.distance / warmth, FALLOFF)) + greenhouse(p.atmosphere) - 273.15;

/** Distance at which a world with this atmosphere reaches a given temperature. */
export const distanceForTemperature = (celsius: number, atmosphere: number, warmth = 1) =>
  warmth * Math.pow(STAR_K / (celsius + 273.15 - greenhouse(atmosphere)), 1 / FALLOFF);

export function habitableZone(atmosphere = 0.45, warmth = 1) {
  return {
    inner: distanceForTemperature(LIFE_MAX_C, atmosphere, warmth),
    outer: distanceForTemperature(LIFE_MIN_C, atmosphere, warmth),
  };
}

export const isTemperate = (celsius: number) => celsius >= LIFE_MIN_C && celsius <= LIFE_MAX_C;

const TYPE_SCORE: Record<PlanetType, number> = {
  rocky: 8, ocean: 10, bloom: 10, lantern: 10, reef: 10, ice: 6, aurora: 8, dwarf: 4, crystal: 0,
  gas: 0, 'hot-jupiter': 0, 'super-saturn': 0, 'ice-giant': 0, pearl: 0,
};

export function habitabilityScore(p: Planet, warmth = 1): number {
  const t = surfaceTemperature(p, warmth);
  // Full marks near 20 °C, fading out well beyond the comfortable range.
  const off = Math.max(0, Math.abs(t - 21) - 8);
  const temperature = 40 * clamp(1 - off / 45, 0, 1);
  const water = 25 * clamp(p.water / 0.5, 0, 1) * (p.water > 0.95 ? 0.8 : 1);
  const air = 15 * clamp(p.atmosphere / 0.45, 0, 1);
  const steadiness = 10 * p.stability * clamp(1 - p.eccentricity / 0.7, 0, 1);
  let score = temperature + water + air + steadiness + TYPE_SCORE[p.type];
  if (!isTemperate(t)) score *= 0.55;
  if (!hasGround(p.type)) score *= 0.12;
  return Math.round(clamp(score, 0, 100));
}

export function environmentState(p: Planet, warmth = 1): EnvironmentState {
  const t = surfaceTemperature(p, warmth);
  if (p.life >= 0.8 && isTemperate(t)) return 'thriving';
  if (p.life > 0.01) return 'life-detected';
  if (t > LIFE_MAX_C) return 'too-hot';
  if (t < LIFE_MIN_C) return p.water > 0.1 || p.type === 'ice' ? 'frozen' : 'too-cold';
  if (!hasGround(p.type)) return 'barren';
  if (p.water >= MIN_WATER_FOR_LIFE && p.atmosphere >= MIN_AIR_FOR_LIFE) return 'habitable';
  return p.atmosphere >= MIN_AIR_FOR_LIFE ? 'potentially-habitable' : 'barren';
}

/** What to say about a world: giants have weather rather than a surface to describe, and a crystal has only itself. */
export function environmentNote(p: Planet, warmth = 1): string {
  if (p.type === 'crystal') return 'One gem, all the way through. Touch it and it rings.';
  if (!isGiant(p.type)) {
    const state = environmentState(p, warmth);
    if (state === 'life-detected' && !isTemperate(surfaceTemperature(p, warmth))) return 'Life is struggling to hold on.';
    return ENVIRONMENT_COPY[state].note;
  }
  if (p.type === 'hot-jupiter')
    return surfaceTemperature(p, warmth) > LIFE_MAX_C
      ? 'So close to its star that its clouds glow.'
      : 'Out here it cools. Move it closer to make it glow.';
  if (p.type === 'super-saturn') return 'Its rings are far wider than the world itself.';
  if (p.type === 'ice-giant') return 'Fierce winds over a deep, slushy ocean.';
  if (p.type === 'pearl') return 'Thin, high clouds split the light like a shell.';
  return 'No solid ground, only weather.';
}

export const ENVIRONMENT_COPY: Record<EnvironmentState, { label: string; note: string }> = {
  'too-hot': { label: 'Too hot', note: 'Sunlight is scorching the surface. Move it further out.' },
  'too-cold': { label: 'Too cold', note: 'Too little sunlight reaches this world. Move it closer.' },
  barren: { label: 'Barren', note: 'Mild, but the air is far too thin for anything to live.' },
  frozen: { label: 'Frozen', note: 'Its water is locked away as ice.' },
  'potentially-habitable': { label: 'Potentially habitable', note: 'Gentle sunlight. Water could stay liquid here.' },
  habitable: { label: 'Habitable', note: 'Liquid water and steady air. Life could take hold.' },
  'life-detected': { label: 'Life detected', note: 'Something small is growing.' },
  thriving: { label: 'Thriving ecosystem', note: 'Life has reached every shore.' },
};
