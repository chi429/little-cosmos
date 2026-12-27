/**
 * Kepler-inspired guided orbits. Worlds follow fixed ellipses with the star at
 * one focus; they do not attract each other.
 */
import type { Planet } from '../types/planet';
import { seeded } from '../utils/math';

const TAU = Math.PI * 2;

/** Simulation seconds for one lap at 1 AU. */
export const BASE_PERIOD = 80;
/** Simulation seconds per displayed "day". */
export const SECONDS_PER_DAY = 1.5;

export interface OrbitPoint {
  x: number;
  z: number;
}

const SCENE_PER_AU = 9;
/** Nothing is drawn closer in than this, as the star is far larger here than it should be. */
const CLEAR_OF_STAR = 5;
/** The nearest to the star that anything can go round it, in AU, and where that is drawn. Real worlds have been found this close. */
export const NEAREST = 0.01;
const NEAREST_AT = 4;
/** From about where Mercury is and outwards, orbits are drawn to scale. Closer in, there would be no room between them. */
export const HOME = 0.4;
/** Past this, in AU, the drawing takes shorter and shorter steps, or the numbers would grow too coarse to place anything with. */
const BEYOND = 1e9;

const toScale = (au: number) => Math.cbrt((au * SCENE_PER_AU) ** 3 + CLEAR_OF_STAR ** 3);
const HOME_AT = toScale(HOME);
/** How much of the room for a larger star is left at the closest orbit: just what the star itself takes up. */
const SNUG = 0.4;
const INWARDS = Math.log(HOME / NEAREST);

/**
 * AU → scene units, to scale: twice as far away is drawn twice as far away, all the way out.
 * Only the closest orbits are nudged outwards, to keep them clear of the star; at 1 AU that is
 * already down to a twentieth. A star larger than ours pushes every orbit out by `room`.
 */
export const auToScene = (au: number, room = 0) => {
  if (au < HOME) {
    const t = Math.max(0, Math.log(au / NEAREST) / INWARDS);
    return room * (SNUG + (1 - SNUG) * t) + NEAREST_AT + (HOME_AT - NEAREST_AT) * t;
  }
  return room + (au > BEYOND ? BEYOND * SCENE_PER_AU * (1 + 0.5 * Math.log10(au / BEYOND)) : toScale(au));
};

/** The other way round: how many AU out a place in the scene stands for. */
export const sceneToAu = (at: number, room = 0) => {
  if (at < room + HOME_AT) {
    const t = (at - room * SNUG - NEAREST_AT) / (room * (1 - SNUG) + HOME_AT - NEAREST_AT);
    return t < 0 ? 0 : NEAREST * Math.exp(t * INWARDS);
  }
  const far = (at - room) / (BEYOND * SCENE_PER_AU);
  return far > 1 ? BEYOND * 10 ** ((far - 1) * 2) : Math.cbrt(Math.max(0, (at - room) ** 3 - CLEAR_OF_STAR ** 3)) / SCENE_PER_AU;
};

/** How laps shorten closer in than `HOME`. By Kepler's law the nearest would take a tenth of a second, too fast to see. */
const HURRY = 0.33;
const HOME_PERIOD = BASE_PERIOD * HOME ** 1.5;
/** Kepler's third law: P² ∝ a³. */
export const orbitalPeriod = (distance: number, speed = 1) =>
  (distance < HOME ? HOME_PERIOD * (distance / HOME) ** HURRY : BASE_PERIOD * Math.pow(distance, 1.5)) / speed;
/** The other way round: how far out a lap takes this long. */
export const distanceForPeriod = (period: number, speed = 1) => {
  const lap = period * speed;
  return lap < HOME_PERIOD ? HOME * (lap / HOME_PERIOD) ** (1 / HURRY) : Math.pow(lap / BASE_PERIOD, 2 / 3);
};

/** Solve M = E − e·sin E with Newton's method. */
export function solveKepler(meanAnomaly: number, e: number): number {
  let m = meanAnomaly % TAU;
  if (m > Math.PI) m -= TAU;
  if (m < -Math.PI) m += TAU;
  let E = e < 0.8 ? m : Math.PI;
  for (let i = 0; i < 8; i++) {
    const d = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
    E -= d;
    if (Math.abs(d) < 1e-7) break;
  }
  return E;
}

/** Direction of closest approach, so neighbouring ellipses don't all line up. */
export const orbitOrientation = (seed: number) => seeded(seed, 7) * TAU;

export function pointOnOrbit(
  semiMajor: number,
  e: number,
  omega: number,
  E: number,
  out: OrbitPoint = { x: 0, z: 0 },
): OrbitPoint {
  const px = semiMajor * (Math.cos(E) - e);
  const pz = semiMajor * Math.sqrt(1 - e * e) * Math.sin(E);
  const c = Math.cos(omega);
  const s = Math.sin(omega);
  out.x = px * c - pz * s;
  out.z = px * s + pz * c;
  return out;
}

/** The part of an orbit that is about closest to somewhere, and how far along it that is. */
export function closestOnOrbit(semiMajor: number, e: number, omega: number, to: OrbitPoint) {
  const c = Math.cos(omega);
  const s = Math.sin(omega);
  const across = (to.x * c + to.z * s) / semiMajor + e;
  const along = (to.z * c - to.x * s) / (semiMajor * Math.sqrt(1 - e * e));
  const anomaly = Math.atan2(along, across);
  return { anomaly, ...pointOnOrbit(semiMajor, e, omega, anomaly) };
}

/** How far round its orbit a world goes in this time, in radians. */
export const phaseStep = (dt: number, planet: Pick<Planet, 'distance' | 'orbitSpeed'>) =>
  (TAU * dt) / orbitalPeriod(planet.distance, planet.orbitSpeed);

export const advancePhase = (
  phase: number,
  dt: number,
  planet: Pick<Planet, 'distance' | 'orbitSpeed'>,
) => (phase + phaseStep(dt, planet)) % TAU;
