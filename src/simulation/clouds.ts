/**
 * The clouds of a giant, as the player may arrange them: how many stripes, how bold, how stirred and how stormy.
 * Real giants differ in just these ways. Jupiter's stripes are bold and it has one great storm; Saturn's are
 * faint and many; Uranus has next to none to see.
 */
import type { Clouds, Planet } from '../types/planet';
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

/** What its clouds are laid out by. Shuffling them leaves its tilt, orbit, rings and moons alone. */
export const cloudSeed = (p: Pick<Planet, 'seed' | 'clouds'>) => p.seed + cloudsOf(p).shuffle * 131;

/** Clouds that are just as they formed are not worth keeping note of. */
export function tidyClouds(c: Clouds): Clouds | undefined {
  const same = (['stripes', 'contrast', 'swirl', 'storms', 'shuffle'] as const).every((k) => Math.abs(c[k] - NATURAL_CLOUDS[k]) < 1e-6);
  return same && !c.belts && !c.spots ? undefined : c;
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
