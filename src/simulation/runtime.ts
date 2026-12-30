/**
 * Fast-changing state (positions, spin, clock) kept outside React. The scene
 * reads it every frame; the store only holds what the interface needs.
 */
import type { Planet } from '../types/planet';
import { clamp, damp, lerp } from '../utils/math';
import { ageing } from './ageing';
import { carrier } from './carrying';
import { axialTilt } from './planetFactory';
import { lapOf, standing } from './dance';
import { LINEUP_SECONDS, gather, lineupEase, realStarRadius, standAt, trueRadius, type Lineup } from './sizes';
import { DEFAULT_STAR, MAX_STARS, danceOf, orbitRoom, orbitSize, starRadius, starReach, sunRadius, sunsOf, type Star } from './stars';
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

/** One of the stars as drawn just now. */
export interface SunBody {
  x: number;
  z: number;
  /** 0 when there is no such star. */
  radius: number;
  /** Smoothed, as usual and at its real size. */
  usual: number;
  real: number;
  /** As it was last drawn: narrower than `radius` for somebody beside a world at its real size. */
  seen: number;
  /** How far it still is from its place in the dance, after stars have come or gone. */
  adrift: { x: number; z: number };
}
const createSun = (usual = 0, real = 0): SunBody => ({ x: 0, z: 0, radius: usual, usual, real, seen: usual, adrift: { x: 0, z: 0 } });
/** Where they are to begin with: side by side in the first view, with the one beyond them off to one side. */
const FIRST_STEPS = { near: 0.4, far: 2.3 };

export class SimulationRuntime {
  readonly bodies = new Map<string, Body>();
  /** The stars, in the order the system lists them, then places for more. */
  readonly suns: SunBody[] = [createSun(starRadius(DEFAULT_STAR), realStarRadius(DEFAULT_STAR)), ...Array.from({ length: MAX_STARS - 1 }, () => createSun())];
  private steps = { ...FIRST_STEPS };
  private dancing: Star | null = null;
  /** Total simulation seconds. */
  time = 0;
  /** Radius of the star as drawn, in scene units. With several, how far from the middle they reach between them. */
  starRadius = starRadius(DEFAULT_STAR);
  /** How far whatever dust goes round reaches: the same, but for a black hole that gets all of it for itself. */
  core = starRadius(DEFAULT_STAR);
  /** The same as `starRadius`, smoothed, as usual and at its real size. */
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
    this.star.usual = ease(this.star.usual, starReach(star), 3);
    this.star.real = ease(this.star.real, starReach(star, true), 3);
    this.starRadius = lerp(this.star.usual, this.star.real, this.real);
    this.dance(star, dt, ease);
    this.core = star.vanishing ? this.suns[0]!.radius : this.starRadius;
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
      const orbit = orbitSize(p, star);
      // Called back from far out among the stars, it hurries until it is nearly home, or that would be a long wait.
      b.usual = b.usual > orbit * 8 ? Math.max(orbit, damp(b.usual, orbit, carrier.pace(p.id), realDt) * Math.exp(-Math.min(realDt, 0.05) * 6)) : ease(b.usual, orbit, carrier.pace(p.id));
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

  /** Moves the stars round each other. One that has just come grows in its place, and one that has left shrinks away where it was. */
  private dance(star: Star, dt: number, ease: (from: number, to: number, pace: number) => number) {
    const usual = danceOf(star);
    const real = danceOf(star, true);
    const turn = Math.PI * 2;
    this.steps.near = (this.steps.near + (dt * turn) / lapOf(usual.close.apart)) % turn;
    this.steps.far = (this.steps.far + (dt * turn) / lapOf(usual.wide.apart)) % turn;
    const { near, far } = this.steps;
    const count = sunsOf(star).length;
    const regrouped = star !== this.dancing;
    this.dancing = star;
    this.suns.forEach((s, i) => {
      const here = i < count;
      s.usual = ease(s.usual, here ? sunRadius(star, i) : 0, here ? 3 : 6);
      s.real = ease(s.real, here ? sunRadius(star, i, true) : 0, here ? 3 : 6);
      s.radius = lerp(s.usual, s.real, this.real);
      if (!here) return;
      const a = standing(usual, i, near, far);
      const b = standing(real, i, near, far);
      const x = lerp(a.x, b.x, this.real);
      const z = lerp(a.z, b.z, this.real);
      if (regrouped) s.adrift = s.radius > 0.2 ? { x: s.x - x, z: s.z - z } : { x: 0, z: 0 };
      s.adrift.x = ease(s.adrift.x, 0, 2);
      s.adrift.z = ease(s.adrift.z, 0, 2);
      s.x = x + s.adrift.x;
      s.z = z + s.adrift.z;
    });
  }

  /** Lets go of star number `i`, so that those after it move up the list without swapping places in the sky. */
  releaseSun(i: number) {
    this.suns.push(...this.suns.splice(i, 1));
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
