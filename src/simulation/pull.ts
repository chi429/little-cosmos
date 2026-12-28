/**
 * What becomes of a world too close to its star. The star pulls harder on the near side than on the far one,
 * and there comes a point where that is more than the world can hold together. Its air goes first, then its
 * moons and rings, then the world itself, streaming away into a ring of dust round the star.
 */
import type { Dust, Planet } from '../types/planet';
import { clamp, damp, lerp } from '../utils/math';
import { NEAREST } from './orbitalPhysics';
import { LIMITS, isGiant } from './planetFactory';
import { TAKEN, darkShare, isAlone, isDarkSun, sunsOf, type Star } from './stars';

/** Closer in than this, in AU, a world comes apart. Giants are puffed up with gas, so theirs is easier to take. */
export const PULL_LIMIT = { giant: 0.05, solid: TAKEN } as const;
export const pullLimit = (p: Pick<Planet, 'type'>) => (isGiant(p.type) ? PULL_LIMIT.giant : PULL_LIMIT.solid);

/** How hard the star is pulling a world apart: 0 where it can hold together, just above that inside the limit, 1 at the very closest. */
export const pullOn = (p: Pick<Planet, 'type' | 'distance'>) => {
  const limit = pullLimit(p);
  return p.distance >= limit ? 0 : clamp(0.15 + (0.85 * (limit - p.distance)) / (limit - NEAREST), 0, 1);
};

/** How long a world lasts, in simulation seconds: just inside the limit, and right beside the star. */
const LASTS = [75, 24] as const;
/** How fast it sinks towards the star on the way, as a share of its distance each second. */
const SINKS = 0.006;
/** A world let go before the star has more of it than this springs back, as if nothing had happened. */
export const SCRATCHED = 0.03;
/** By when the air, the rings and the last of the moons have gone. */
const GONE_BY = { air: 0.3, rings: 0.05, moons: 0.2 } as const;
/** As many lost worlds as a ring remembers. */
export const MAX_DUST = 40;

export const dustOf = (dust: readonly Dust[], id: string) => dust.find((d) => d.world.id === id);
/** Worlds there is nothing left of but their dust, newest first. */
export const lostWorlds = (dust: readonly Dust[], planets: readonly Planet[]) =>
  dust.filter((d) => !planets.some((p) => p.id === d.world.id)).reverse();

/** A world as it was before the star took hold, with whatever the player has done to it since. */
export function madeWhole({ world }: Dust, now: Planet = world): Planet {
  const { name, color, land, voice, tune, distance, eccentricity, orbitSpeed, phase, tilt, rotationSpeed, quiet } = now;
  const whole: Planet = { ...world, name, color, land, voice, tune, distance, eccentricity, orbitSpeed, phase, tilt, rotationSpeed };
  if (quiet) whole.quiet = true;
  else delete whole.quiet;
  if (now.sea) whole.sea = now.sea;
  else delete whole.sea;
  return whole;
}

/** One world after the star has had `dt` seconds more of it. */
function strip(p: Planet, d: Dust, dt: number): { planet: Planet; dust: Dust } {
  const pull = pullOn(p);
  const taken = Math.min(1, d.taken + dt / lerp(...LASTS, pull));
  // What is left is a ball again, so half as much of it is still four fifths as wide.
  const less = Math.cbrt((1 - taken) / Math.max(1e-6, 1 - d.taken));
  const air = 1 - clamp((taken - d.taken) / Math.max(1e-6, GONE_BY.air - d.taken), 0, 1);
  const planet: Planet = {
    ...p,
    radius: Math.max(LIMITS.radius[0], p.radius * less),
    distance: Math.max(NEAREST, p.distance * Math.exp(-SINKS * dt)),
    atmosphere: isGiant(p.type) ? p.atmosphere : p.atmosphere * air,
    airTarget: 0,
    rings: p.rings && taken < GONE_BY.rings,
    moons: Math.min(p.moons, Math.ceil(d.world.moons * Math.max(0, 1 - taken / GONE_BY.moons))),
  };
  return { planet, dust: { ...d, taken } };
}

export interface Pulled {
  planets: Planet[];
  dust: Dust[];
  /** Worlds the star has only now taken hold of. */
  caught: Planet[];
  /** Worlds it has had the last of. They are no longer among the planets. */
  lost: Planet[];
}

/** Lets the star pull for `dt` seconds. Null when it has nothing within reach. */
export function pullWorlds(planets: readonly Planet[], dust: readonly Dust[], dt: number): Pulled | null {
  let changed = false;
  const next: Planet[] = [];
  let ring = [...dust];
  const caught: Planet[] = [];
  const lost: Planet[] = [];
  for (const p of planets) {
    const had = dustOf(ring, p.id);
    if (!pullOn(p)) {
      if (had && had.taken < SCRATCHED) {
        changed = true;
        ring = ring.filter((d) => d !== had);
        next.push(madeWhole(had, p));
      } else next.push(p);
      continue;
    }
    changed = true;
    const { planet, dust: d } = strip(p, had ?? { world: p, taken: 0 }, dt);
    // Said once it is really losing something, not to somebody whose finger only slipped.
    if ((had?.taken ?? 0) < SCRATCHED && d.taken >= SCRATCHED) caught.push(p);
    const kept = d.taken >= 1 ? { ...d, world: madeWhole(d, p) } : d;
    ring = had ? ring.map((o) => (o === had ? kept : o)) : [...ring, kept];
    if (d.taken >= 1) lost.push(kept.world);
    else next.push(planet);
  }
  return changed ? { planets: next, dust: ring.slice(-MAX_DUST), caught, lost } : null;
}

/** How much there was of a world, beside a middling one. Dust counts for less in a giant, which is mostly gas. */
const heft = (p: Planet) => Math.min(isGiant(p.type) ? 2.2 : 1.4, Math.max(0.55, p.radius ** 1.1));
/** How thick the ring is with dust: 0 for none, 1 for a proper ring, and never much more. */
export const dustiness = (dust: readonly Dust[]) => 1.35 * (1 - Math.exp(-dust.reduce((sum, d) => sum + d.taken * heft(d.world), 0) * 1.9));
/** How brightly a black hole shines by gas of its own. A world that is pulled apart makes it brighter still. */
const GAS_GLOW = 0.7;
/** All the dust goes to the first star, rather than round it and its company together. */
const getsAll = (star: Star, i: number) => isAlone(star) || (!!star.vanishing && !i);
/**
 * How brightly the gas close round star number `i` shines, 0–1. Only a black hole has any.
 * By itself it also gets all the dust there is. With company the dust goes round all of them, and little of it comes so close.
 */
export const gasGlow = (star: Star, i: number, dusty: number) => {
  const sun = sunsOf(star)[i];
  if (!sun || !isDarkSun(sun)) return 0;
  return getsAll(star, i) ? Math.min(1, (sun.gas ? GAS_GLOW : 0) + dusty) : sun.gas ? Math.min(1, GAS_GLOW + 0.3 * dusty) : 0;
};
/** How much light the worlds get from whatever is on its way into black holes, 0–1. */
export const ringLight = (star: Star, dusty: number) => {
  if (getsAll(star, 0)) return gasGlow(star, 0, dusty);
  const suns = sunsOf(star);
  const gas = suns.reduce((sum, _, i) => sum + gasGlow(star, i, dusty), 0) / suns.length;
  return Math.min(1, gas + darkShare(star) * Math.min(1, dusty));
};
/** What each world has given to the ring, as shares of all of it. */
export const dustShares = (dust: readonly Dust[]) => {
  const parts = dust.map((d) => d.taken * heft(d.world));
  const all = parts.reduce((a, b) => a + b, 0) || 1;
  return parts.map((n) => n / all);
};

/** The ring's edges, in radii of the star: just outside where dust turns to vapour, and as far as it spreads. */
export const DUST_RING = [1.24, 2.3] as const;
/** Inner and outer edge of the ring round stars that reach this far, in scene units. */
export const dustEdges = (starReach: number) => [starReach * DUST_RING[0], Math.max(starReach * DUST_RING[1], starReach + 1.7)] as const;

/** How firmly the star has hold of each world just now, smoothed for the scene. */
class Grips {
  private held = new Map<string, number>();
  /** The firmest, for the rumble of it. */
  firmest = 0;

  of(id: string) {
    return this.held.get(id) ?? 0;
  }

  advance(planets: readonly Planet[], dt: number) {
    this.firmest = 0;
    for (const p of planets) {
      const to = pullOn(p);
      const from = this.of(p.id);
      if (!to && !from) continue;
      const now = damp(from, to, to > from ? 1.1 : 1.8, dt);
      if (!to && now < 0.004) this.held.delete(p.id);
      else this.held.set(p.id, now);
      this.firmest = Math.max(this.firmest, now);
    }
    for (const id of this.held.keys()) if (!planets.some((p) => p.id === id)) this.held.delete(id);
  }

  reset() {
    this.held.clear();
    this.firmest = 0;
  }
}
export const grips = new Grips();
