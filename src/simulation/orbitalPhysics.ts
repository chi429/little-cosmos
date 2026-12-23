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

const SCENE_PER_AU = 6.1;
/** Past here orbits bunch up, so even the furthest still fits on screen with the inner worlds. */
const FAR_AU = 4.6;
const FAR_SPREAD = 12;

/** Stylised AU → scene units. Offset keeps close-in worlds clear of the star; a large star needs more `room`. */
export const auToScene = (au: number, room = 0) =>
  5 + room + Math.min(au, FAR_AU) * SCENE_PER_AU +
  (au > FAR_AU ? FAR_SPREAD * Math.log(1 + ((au - FAR_AU) * SCENE_PER_AU) / FAR_SPREAD) : 0);

/** The other way round: how many AU out a place in the scene stands for. */
export const sceneToAu = (at: number, room = 0) => {
  const out = Math.max(0, at - 5 - room);
  const near = FAR_AU * SCENE_PER_AU;
  return out <= near ? out / SCENE_PER_AU : FAR_AU + (FAR_SPREAD / SCENE_PER_AU) * (Math.exp((out - near) / FAR_SPREAD) - 1);
};

/** Kepler's third law: P² ∝ a³. */
export const orbitalPeriod = (distance: number, speed = 1) =>
  (BASE_PERIOD * Math.pow(distance, 1.5)) / speed;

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

/** How far round its orbit a world goes in this time, in radians. */
export const phaseStep = (dt: number, planet: Pick<Planet, 'distance' | 'orbitSpeed'>) =>
  (TAU * dt) / orbitalPeriod(planet.distance, planet.orbitSpeed);

export const advancePhase = (
  phase: number,
  dt: number,
  planet: Pick<Planet, 'distance' | 'orbitSpeed'>,
) => (phase + phaseStep(dt, planet)) % TAU;
