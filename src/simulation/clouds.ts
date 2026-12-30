/**
 * The clouds of a giant, as the player may arrange them: how many stripes, how bold, how stirred and how stormy.
 * Real giants differ in just these ways. Jupiter's stripes are bold and it has one great storm; Saturn's are
 * faint and many; Uranus has next to none to see.
 */
import type { Clouds, GiantLike, Planet } from '../types/planet';
import { MAX_SHUFFLES } from './planetFactory';

export const NATURAL_CLOUDS: Clouds = { stripes: 1, contrast: 1, swirl: 1, storms: 1, shuffle: 0 };

export const CLOUD_LIMITS = {
  stripes: [0.4, 2.5],
  contrast: [0, 2],
  swirl: [0, 2],
  storms: [0, 2],
} as const satisfies Record<string, readonly [number, number]>;

/** A giant has this many storms when it forms, and may be given as many again. */
export const STORMS = 9;

export const cloudsOf = (p: Pick<Planet, 'clouds'>): Clouds => p.clouds ?? NATURAL_CLOUDS;

/** What the clouds of a real giant are laid out by. */
export const LIKE_SEEDS: Record<GiantLike, number> = { jupiter: 19, saturn: 64, uranus: 33, neptune: 47, 'blue-glass': 58, coal: 12 };
/** What its clouds are laid out by. Shuffling them leaves its tilt, orbit, rings and moons alone. */
export const cloudSeed = (p: Pick<Planet, 'seed' | 'clouds'>) => {
  const { like, shuffle } = cloudsOf(p);
  return like ? LIKE_SEEDS[like] : p.seed + shuffle * 131;
};

/** How far round a giant its greatest storm is, from where its map begins. The same sums as in BAKE_GAS and hash33. */
export function greatStorm(seed: number) {
  const part = (v: number) => v - Math.floor(v);
  const y = part((seed % 997) * 0.103);
  const k = y * 33.33;
  const round = part(2 * k * (y + k)) * 6.2831;
  return Math.atan2(Math.cos(round), Math.sin(round));
}

/** Clouds that are just as they formed are not worth keeping note of. */
export function tidyClouds(c: Clouds): Clouds | undefined {
  const same = (['stripes', 'contrast', 'swirl', 'storms', 'shuffle'] as const).every((k) => Math.abs(c[k] - NATURAL_CLOUDS[k]) < 1e-6);
  return same && !c.belts && !c.spots && !c.like ? undefined : c;
}

export const nextShuffle = (shuffle: number) => (shuffle + 1 + Math.floor(Math.random() * MAX_SHUFFLES)) % (MAX_SHUFFLES + 1);

/** How many storms there are to see. */
export const stormCount = (storms: number) => Math.max(0, Math.ceil(storms * STORMS - 1e-6));

export const stripesWord = (v: number) => (v < 0.75 ? 'Few' : v < 1.4 ? 'Some' : 'Many');
export const contrastWord = (v: number) => (v < 0.06 ? 'None' : v < 0.6 ? 'Faint' : v < 1.4 ? 'Clear' : 'Bold');
export const swirlWord = (v: number) => (v < 0.12 ? 'Smooth' : v < 0.7 ? 'Gentle' : v < 1.4 ? 'Windy' : 'Wild');
export function stormsWord(v: number) {
  const n = stormCount(v);
  return n === 0 ? 'None' : n === 1 ? 'One' : n <= 5 ? 'A few' : n <= STORMS ? 'Several' : 'Many';
}
