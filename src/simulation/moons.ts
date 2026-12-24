/**
 * Where every moon really is. Left alone, a moon keeps to its orbit; it can also
 * be held, sent inwards, or be on its way back. Let go of one and it carries on
 * round from there. Pull one too close and it breaks.
 */
import type { MoonLook, Planet } from '../types/planet';
import { clamp, damp, easeInOutCubic, lerp } from '../utils/math';
import type { Point } from '../utils/sphere';
import { MAX_MOONS, moonHome, moonLane, moonLook, moonOrbit } from './planetFactory';
import { BREAK_REACH } from './rings';

/** Seconds a moon lasts inside the breaking line. */
const BREAK_SECONDS = 1.25;
/** Seconds a moon takes to spiral in by itself. */
const FALL_SECONDS = 3.4;
/** Cracks show on the way in, but only the line itself can finish a moon. */
const EARLY_STRAIN = 0.5;
/** Moons that share an orbit are put down at least this far apart, in radians. */
const APART = 0.4;
/** Kept clear of the world's face however hard a moon is pulled. */
const NEAREST = 1.24;

export type { Point };

export interface MoonBody extends Point {
  /** Radius, as a fraction of its world's. Grows and shrinks as moons come and go. */
  size: number;
  /** How close it is to breaking, 0–1. */
  strain: number;
  /** Which orbit it was following, so a change of orbit can be eased. */
  orbit: string;
  /** Its place among its world's moons, and how far round the player has moved it from where it formed. */
  index: number;
  turn: number;
  /** How far it is from where it belongs. */
  off: { angle: number; reach: number; height: number };
}

interface Pull {
  planetId: string;
  index: number;
  /** Where the player is holding it, or null while it falls by itself. */
  held: Point | null;
  t: number;
  from: number;
  angle: number;
}

export interface Break extends Point {
  planetId: string;
  index: number;
  look: MoonLook;
}

const TAU = Math.PI * 2;
const wrap = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
export const reachOf = (m: Point) => Math.hypot(m.x, m.z);

export class MoonMotion {
  private readonly worlds = new Map<string, MoonBody[]>();
  private pull: Pull | null = null;

  get pulling() {
    return this.pull && { planetId: this.pull.planetId, index: this.pull.index, held: this.pull.held !== null };
  }

  of(planetId: string): readonly MoonBody[] {
    return this.worlds.get(planetId) ?? [];
  }

  /** Take hold of a moon. Returns false if there is no such moon. */
  hold(planetId: string, index: number): boolean {
    const m = this.of(planetId)[index];
    if (!m) return false;
    this.pull = { planetId, index, held: { x: m.x, y: m.y, z: m.z }, t: 0, from: 0, angle: 0 };
    return true;
  }

  /** Move the held moon, in planet radii from its world's centre and equator. */
  moveTo(at: Point) {
    if (this.pull?.held) this.pull.held = { x: at.x, y: at.y, z: at.z };
  }

  /** Let a moon spiral in by itself. */
  sendIn(planetId: string, index: number): boolean {
    const m = this.of(planetId)[index];
    if (!m) return false;
    this.pull = { planetId, index, held: null, t: 0, from: reachOf(m), angle: Math.atan2(m.z, m.x) };
    return true;
  }

  /** Let go: the moon drifts back to its orbit, and carries on round from where it was put. */
  release() {
    this.pull = null;
  }

  /** Send a moon round its orbit to this angle, the short way. */
  turnTo(p: Planet, index: number, time: number, angle: number): boolean {
    const m = this.of(p.id)[index];
    if (!m || (this.pull?.planetId === p.id && this.pull.index === index)) return false;
    m.turn += wrap(angle - moonHome(p, index, time, m.turn).angle);
    m.off.angle = wrap(Math.atan2(m.z, m.x) - angle);
    return true;
  }

  /** Forget a broken moon. Those behind it move up a place and ease into their new orbits. */
  remove(planetId: string, index: number) {
    this.worlds.get(planetId)?.splice(index, 1);
    this.pull = null;
  }

  reset() {
    this.worlds.clear();
    this.pull = null;
  }

  /** `time` is simulation time; `dt` is real, so moons can be moved while time is paused. Returns a moon that has just broken. */
  advance(planets: readonly Planet[], time: number, dt: number): Break | null {
    let broken: Break | null = null;
    const seen = new Set<string>();
    for (const p of planets) {
      seen.add(p.id);
      let moons = this.worlds.get(p.id);
      if (!moons) this.worlds.set(p.id, (moons = []));
      for (let i = 0; i < MAX_MOONS; i++) {
        let m = moons[i];
        if (!m) {
          if (i >= p.moons) break;
          m = { x: 0, y: 0, z: 0, size: 0, strain: 0, orbit: '', index: i, turn: 0, off: { angle: 0, reach: 0, height: 0 } };
          moons.push(m);
        }
        m.size = damp(m.size, i < p.moons ? moonLook(p, i).size : 0, 4, dt);
        if (i >= p.moons && m.size < 0.002) {
          moons.length = i;
          break;
        }
        const pulled = this.pull?.planetId === p.id && this.pull.index === i ? this.pull : null;
        if (pulled && i >= p.moons) this.pull = null;
        else if (pulled) {
          if (pulled.held) this.follow(m, pulled.held, dt);
          else this.fall(m, pulled, dt);
          m.orbit = 'pulled';
          if (this.wear(m, moonOrbit(p, i), dt)) broken = { planetId: p.id, index: i, look: moonLook(p, i), x: m.x, y: m.y, z: m.z };
          continue;
        }
        if (m.orbit === 'pulled' && m.index === i) m.turn += wrap(this.clearAngle(moons, p, i) - moonHome(p, i, time, m.turn).angle);
        this.orbit(m, p, i, time, dt);
      }
    }
    for (const id of this.worlds.keys()) if (!seen.has(id)) this.worlds.delete(id);
    if (this.pull && !seen.has(this.pull.planetId)) this.pull = null;
    return broken;
  }

  /** The nearest angle to where a moon was let go that no other moon on its orbit is using. */
  private clearAngle(moons: readonly MoonBody[], p: Planet, i: number): number {
    const at = (m: MoonBody) => Math.atan2(m.z, m.x);
    const others = moons.filter((_, k) => k !== i && k < p.moons && moonLane(k) === moonLane(i)).map(at);
    const angle = at(moons[i]!);
    for (let step = 0; step < Math.PI; step += 0.05)
      for (const a of [angle + step, angle - step]) if (others.every((o) => Math.abs(wrap(a - o)) >= APART)) return a;
    return angle;
  }

  private orbit(m: MoonBody, p: Planet, i: number, time: number, dt: number) {
    if (m.index !== i) m.turn = 0; // it has moved up a place, to an orbit of its own
    m.index = i;
    const home = moonHome(p, i, time, m.turn);
    const orbit = `${i}${p.rings}`;
    if (m.orbit && m.orbit !== orbit)
      m.off = { angle: wrap(Math.atan2(m.z, m.x) - home.angle), reach: reachOf(m) - home.reach, height: m.y - home.height };
    m.orbit = orbit;
    m.off.angle = damp(m.off.angle, 0, 2.2, dt);
    m.off.reach = damp(m.off.reach, 0, 2.2, dt);
    m.off.height = damp(m.off.height, 0, 2.2, dt);
    const angle = home.angle + m.off.angle;
    const reach = home.reach + m.off.reach;
    m.x = Math.cos(angle) * reach;
    m.y = home.height + m.off.height;
    m.z = Math.sin(angle) * reach;
    m.strain = m.strain < 0.002 ? 0 : damp(m.strain, 0, 1.6, dt);
  }

  /** Trails the finger a little, so a moon feels heavy. */
  private follow(m: MoonBody, to: Point, dt: number) {
    m.x = damp(m.x, to.x, 11, dt);
    m.y = damp(m.y, to.y, 11, dt);
    m.z = damp(m.z, to.z, 11, dt);
    const away = Math.hypot(m.x, m.y, m.z) || 1;
    const out = Math.max(1, NEAREST / away);
    m.x *= out;
    m.y *= out;
    m.z *= out;
  }

  private fall(m: MoonBody, pull: Pull, dt: number) {
    pull.t = Math.min(1, pull.t + dt / FALL_SECONDS);
    const reach = lerp(pull.from, BREAK_REACH - 0.05, easeInOutCubic(pull.t));
    // Closer in, it has to hurry.
    pull.angle += dt * 0.75 * Math.pow(pull.from / reach, 1.5);
    m.x = Math.cos(pull.angle) * reach;
    m.z = Math.sin(pull.angle) * reach;
    m.y = damp(m.y, 0, 1.5, dt);
  }

  /** Builds strain. True once the moon can take no more. */
  private wear(m: MoonBody, home: number, dt: number): boolean {
    const away = Math.hypot(m.x, m.y, m.z);
    if (away <= BREAK_REACH) m.strain += dt / BREAK_SECONDS;
    else {
      const near = clamp((home - away) / (home - BREAK_REACH), 0, 1);
      m.strain = damp(m.strain, EARLY_STRAIN * near * near, 4, dt);
    }
    return m.strain >= 1;
  }
}

export const moonMotion = new MoonMotion();
