import type { Planet } from '../types/planet';
import { clamp } from '../utils/math';
import {
  LIFE_MAX_C,
  MIN_AIR_FOR_LIFE,
  MIN_WATER_FOR_LIFE,
  isTemperate,
  surfaceTemperature,
} from './habitability';
import { hasGround, isGiant } from './planetFactory';

export const WATER_FILL_TARGET = 0.6;
/** Simulation seconds for an empty world to fill completely. */
const WATER_SECONDS = 14;
const LIFE_SECONDS = 38;
const STABILITY_SECONDS = 20;
/** From life settling everywhere to lights joining up across the whole night side. */
const LIGHTS_SECONDS = 150;
/** Lights go out faster than they came, but still one by one. */
const LIGHTS_OUT_SECONDS = 26;
/** How far lights have to spread before the first one can be seen. */
export const FIRST_LIGHT = 0.05;
/** Lights need somewhere to stand: any more sea than this and the last islands are gone. */
export const MAX_WATER_FOR_LIGHTS = 0.96;
const OCEAN_AIR = 0.45;
/** How dense released air gets, and how long an airless world takes to get there. */
export const AIR_TARGET = 0.9;
const AIR_SECONDS = 18;

export interface Check {
  ok: boolean;
  reason: string;
}
const yes: Check = { ok: true, reason: '' };
const no = (reason: string): Check => ({ ok: false, reason });

export function canAddWater(p: Planet, warmth = 1): Check {
  if (!hasGround(p.type)) return no(isGiant(p.type) ? 'A giant has no surface to hold an ocean.' : 'Water would run straight off a crystal.');
  if (p.water >= 0.5) return no('Oceans already cover this world.');
  if (p.waterTarget >= WATER_FILL_TARGET) return no('Oceans are already forming.');
  const t = surfaceTemperature(p, warmth);
  if (t > 45) return no('Too hot. Water would boil away.');
  if (t < 0) return no('Too cold. Water would freeze.');
  return yes;
}

export function canSeedLife(p: Planet, warmth = 1): Check {
  if (!hasGround(p.type)) return no(isGiant(p.type) ? 'A giant has no surface to live on.' : 'Nothing can take root in a crystal.');
  if (p.lifeSeeded) return no('Life has already been seeded.');
  if (p.water < MIN_WATER_FOR_LIFE) return no('Life needs oceans first.');
  if (!isTemperate(surfaceTemperature(p, warmth))) return no('Bring the temperature to 0–45°C first.');
  if (p.atmosphere < MIN_AIR_FOR_LIFE) return no('The air is too thin.');
  return yes;
}

/** Thicker air keeps more warmth, so this is how a world beyond the warm zone thaws. */
export function canThickenAir(p: Planet, warmth = 1): Check {
  if (!hasGround(p.type)) return no(isGiant(p.type) ? 'A giant is all air already.' : 'A crystal has no air to thicken.');
  if (p.atmosphere >= AIR_TARGET) return no('The air is as thick as it gets. Move closer to the star for more warmth.');
  if (p.airTarget > p.atmosphere) return no('The air is already thickening.');
  if (surfaceTemperature({ ...p, atmosphere: AIR_TARGET }, warmth) > LIFE_MAX_C)
    return no('Thicker air would make this world too hot.');
  return yes;
}

export const thickenAir = (p: Planet, warmth = 1): Planet =>
  canThickenAir(p, warmth).ok ? { ...p, airTarget: AIR_TARGET } : p;

export const addWater = (p: Planet, warmth = 1): Planet =>
  canAddWater(p, warmth).ok ? { ...p, waterTarget: WATER_FILL_TARGET } : p;

export const seedLife = (p: Planet, warmth = 1): Planet =>
  canSeedLife(p, warmth).ok ? { ...p, lifeSeeded: true, life: 0.02 } : p;

/** Whether living things already on a world can go on living there. */
export const supportsLife = (p: Planet, warmth = 1) =>
  hasGround(p.type) && p.water >= MIN_WATER_FOR_LIFE && p.atmosphere >= MIN_AIR_FOR_LIFE && isTemperate(surfaceTemperature(p, warmth));

/** Water enough for a sea. */
export const SEA_WATER = 0.25;
/** A world that has just lost its sea remembers that it had one. */
export const remembering = (was: Planet, is: Planet): Planet =>
  was.water >= SEA_WATER && is.water < SEA_WATER && !is.flooded ? { ...is, flooded: true } : is;

const approach = (v: number, target: number, step: number) =>
  Math.abs(target - v) <= step ? target : v + Math.sign(target - v) * step;

/**
 * Advance one world's climate. Returns the same object when nothing changed so
 * callers can skip updates.
 */
export function stepEnvironment(p: Planet, dt: number, warmth = 1): Planet {
  if (dt <= 0) return p;
  const temperate = isTemperate(surfaceTemperature(p, warmth));

  const water = approach(p.water, p.waterTarget, dt / WATER_SECONDS);
  // Rising oceans release vapour and thicken a thin sky.
  let atmosphere =
    water > p.water && p.atmosphere < OCEAN_AIR
      ? Math.min(OCEAN_AIR, p.atmosphere + (dt / WATER_SECONDS) * 0.7)
      : p.atmosphere;
  if (p.airTarget > atmosphere) atmosphere = Math.min(p.airTarget, atmosphere + dt / AIR_SECONDS);

  const stability = clamp(
    p.stability + ((temperate ? 1 : -1.5) * dt) / STABILITY_SECONDS,
    0,
    1,
  );

  const supported = supportsLife({ ...p, water, atmosphere }, warmth);
  let { life, lifeSeeded, lights } = p;
  if (lifeSeeded) {
    life = clamp(life + (supported ? 1 : -1) * (dt / LIFE_SECONDS), 0, 1);
    if (life === 0) lifeSeeded = false;
  }
  // While life is still finding its feet, lights hold where they are.
  if (!supported || !lifeSeeded) lights = Math.max(0, lights - dt / LIGHTS_OUT_SECONDS);
  else if (life >= 1 && water <= MAX_WATER_FOR_LIGHTS) lights = Math.min(1, lights + dt / LIGHTS_SECONDS);

  if (
    water === p.water &&
    atmosphere === p.atmosphere &&
    stability === p.stability &&
    life === p.life &&
    lights === p.lights
  )
    return p;
  return remembering(p, { ...p, water, atmosphere, stability, life, lifeSeeded, lights });
}
