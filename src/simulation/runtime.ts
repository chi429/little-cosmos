/**
 * Fast-changing state (positions, spin, clock) kept outside React. The scene
 * reads it every frame; the store only holds what the interface needs.
 */
import type { Planet } from '../types/planet';
import { damp } from '../utils/math';
import { axialTilt } from './planetFactory';
import { advancePhase, auToScene, orbitOrientation, pointOnOrbit, solveKepler } from './orbitalPhysics';

export interface Body {
  id: string;
  x: number;
  z: number;
  phase: number;
  spin: number;
  /** Smoothed scene values, so edits glide rather than jump. */
  semiMajor: number;
  eccentricity: number;
  radius: number;
  /** Axial tilt, as rotations about x and z. */
  lean: number;
  roll: number;
  /** Eccentric anomaly, used to place the bright end of the orbit trail. */
  anomaly: number;
  omega: number;
}

export class SimulationRuntime {
  readonly bodies = new Map<string, Body>();
  /** Total simulation seconds. */
  time = 0;

  /** `dt` is simulation time; `realDt` drives visual smoothing even when paused. */
  advance(planets: readonly Planet[], dt: number, realDt: number) {
    this.time += dt;
    const seen = new Set<string>();
    for (const p of planets) {
      seen.add(p.id);
      const tilt = axialTilt(p);
      let b = this.bodies.get(p.id);
      if (!b) {
        b = {
          id: p.id, x: 0, z: 0, phase: p.phase, spin: 0, anomaly: 0,
          semiMajor: auToScene(p.distance), eccentricity: p.eccentricity,
          radius: p.radius, ...tilt, omega: orbitOrientation(p.seed),
        };
        this.bodies.set(p.id, b);
      }
      b.semiMajor = damp(b.semiMajor, auToScene(p.distance), 5, realDt);
      b.eccentricity = damp(b.eccentricity, p.eccentricity, 5, realDt);
      b.radius = damp(b.radius, p.radius, 6, realDt);
      b.lean = damp(b.lean, tilt.lean, 7, realDt);
      b.roll = damp(b.roll, tilt.roll, 7, realDt);
      b.phase = advancePhase(b.phase, dt, p);
      b.spin += dt * p.rotationSpeed;
      b.anomaly = solveKepler(b.phase, b.eccentricity);
      pointOnOrbit(b.semiMajor, b.eccentricity, b.omega, b.anomaly, b);
    }
    for (const id of this.bodies.keys()) if (!seen.has(id)) this.bodies.delete(id);
  }

  reset(time = 0) {
    this.bodies.clear();
    this.time = time;
  }

  /** Copy live orbital positions back onto planets, for saving. */
  withPhases(planets: readonly Planet[]): Planet[] {
    return planets.map((p) => ({ ...p, phase: this.bodies.get(p.id)?.phase ?? p.phase }));
  }
}

export const runtime = new SimulationRuntime();
