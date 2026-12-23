/**
 * Fast-changing state (positions, spin, clock) kept outside React. The scene
 * reads it every frame; the store only holds what the interface needs.
 */
import type { Planet } from '../types/planet';
import { clamp, damp, lerp } from '../utils/math';
import { ageing } from './ageing';
import { carrier } from './carrying';
import { axialTilt } from './planetFactory';
import { LINEUP_SECONDS, gather, lineupEase, realStarRadius, standAt, trueRadius, type Lineup } from './sizes';
import { DEFAULT_STAR, orbitRoom, orbitSize, starRadius, type Star } from './stars';
import { orbitOrientation, phaseStep, pointOnOrbit, solveKepler } from './orbitalPhysics';

export interface Body {
  id: string;
  x: number;
  /** Orbits are level, so this is 0 except in the line-up. */
  y: number;
  z: number;
  /** Where it is, or would be, on its orbit. */
  orbit: { x: number; z: number };
  /** Smoothed place in the line-up, once it has one. */
  spot: { x: number; y: number } | null;
  phase: number;
  /** How far round it went in the last frame, in radians. */
  turned: number;
  spin: number;
  /** How much further it is being turned to bring a place on it into view. */
  swing: number;
  /** Smoothed scene values, so edits glide rather than jump. */
  semiMajor: number;
  /** Its orbit as usual, and with everything at its real size. */
  usual: number;
  wide: number;
  eccentricity: number;
  /** Radius in orbit, where giants are drawn smaller than life. */
  size: number;
  /** Radius as drawn. */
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
  /** Radius of the star as drawn, in scene units. */
  starRadius = starRadius(DEFAULT_STAR);
  /** The same, smoothed, as usual and at its real size. */
  private star = { usual: starRadius(DEFAULT_STAR), real: realStarRadius(DEFAULT_STAR) };
  /** Where worlds stand to compare sizes. The camera sets it out, as it knows the shape of the screen. */
  lineup: Lineup | null = null;
  /** How far worlds are from orbit (0) to the line-up (1), in time and in distance. */
  lined = 0;
  gathered = 0;
  /** How far everything in orbit is from its usual size (0) to its real one (1), in time and in size. */
  private grown = 0;
  real = 0;

  /**
   * `dt` is simulation time; `realDt` drives visual smoothing even when paused.
   * `led` worlds go round by exactly this much instead, for a moment that sets their pace.
   */
  advance(
    planets: readonly Planet[], dt: number, realDt: number, star: Star = DEFAULT_STAR, comparing = false,
    led?: ReadonlyMap<string, number>, real = false,
  ) {
    this.time += dt;
    // Everything in the line-up is at its real size already, so orbits change while they are out of sight.
    if (this.lined === 1) this.grown = real ? 1 : 0;
    else if (!comparing) this.grown = clamp(this.grown + ((real ? 1 : -1) * realDt) / LINEUP_SECONDS, 0, 1);
    this.real = lineupEase(this.grown);
    this.lined = clamp(this.lined + ((comparing ? 1 : -1) * realDt) / LINEUP_SECONDS, 0, 1);
    this.gathered = lineupEase(this.lined);
    // A star growing old sets the pace for everything that has to make way for it.
    const { share } = ageing;
    const ease = (from: number, to: number, pace: number) => (share === null ? damp(from, to, pace, realDt) : lerp(from, to, share));
    this.star.usual = ease(this.star.usual, starRadius(star), 3);
    this.star.real = ease(this.star.real, realStarRadius(star), 3);
    this.starRadius = lerp(this.star.usual, this.star.real, this.real);
    const seen = new Set<string>();
    for (const p of planets) {
      seen.add(p.id);
      const tilt = axialTilt(p);
      let b = this.bodies.get(p.id);
      if (!b) {
        b = {
          id: p.id, x: 0, y: 0, z: 0, orbit: { x: 0, z: 0 }, spot: null, phase: p.phase, turned: 0, spin: 0, swing: 0, anomaly: 0,
          semiMajor: 0, usual: orbitSize(p, star), wide: orbitSize(p, star, true), eccentricity: p.eccentricity,
          size: p.radius, radius: p.radius, ...tilt, omega: orbitOrientation(p.seed),
        };
        this.bodies.set(p.id, b);
      }
      b.usual = ease(b.usual, orbitSize(p, star), carrier.pace(p.id));
      // No quicker than the star, or a star that shrinks would swallow a world on its way in.
      b.wide = ease(b.wide, orbitSize(p, star, true), 3);
      b.semiMajor = lerp(b.usual, b.wide, this.real);
      b.eccentricity = damp(b.eccentricity, p.eccentricity, carrier.pace(p.id), realDt);
      b.size = damp(b.size, p.radius, 6, realDt);
      b.lean = damp(b.lean, tilt.lean, 7, realDt);
      b.roll = damp(b.roll, tilt.roll, 7, realDt);
      b.turned = led?.get(p.id) ?? phaseStep(dt, p);
      b.phase = (b.phase + b.turned) % (Math.PI * 2);
      const swung = Math.abs(b.swing) < 0.002 ? b.swing : b.swing * (1 - Math.exp(-3 * realDt));
      b.swing -= swung;
      b.spin += dt * p.rotationSpeed + swung;
      b.anomaly = solveKepler(b.phase, b.eccentricity);
      pointOnOrbit(b.semiMajor, b.eccentricity, b.omega, b.anomaly, b.orbit);
      b.x = b.orbit.x;
      b.y = 0;
      b.z = b.orbit.z;
      b.radius = this.drawn(b.size);
      this.compare(b, realDt);
    }
    for (const id of this.bodies.keys()) if (!seen.has(id)) this.bodies.delete(id);
  }

  /** How large something is drawn in orbit just now, from its usual radius. */
  drawn(radius: number) {
    return lerp(radius, trueRadius(radius), this.real);
  }

  /** How far orbits are pushed out just now to clear the star. */
  room(star: Star) {
    return lerp(orbitRoom(star), orbitRoom(star, true), this.real);
  }

  /** Draws a world at its real size, in line with the others. */
  private compare(b: Body, dt: number) {
    const to = this.lineup?.plan?.spots.get(b.id);
    if (!this.gathered || !this.lineup || !to) {
      b.spot = null;
      return;
    }
    b.spot = b.spot ? { x: damp(b.spot.x, to.x, 7, dt), y: damp(b.spot.y, to.y, 7, dt) } : { x: to.x, y: to.y };
    gather(b, standAt(this.lineup, b.spot), this.gathered);
    b.radius = lerp(b.radius, trueRadius(b.size), this.gathered);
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
