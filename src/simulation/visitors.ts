/**
 * Things that pass through by themselves: comets, shooting stars and worlds
 * with no star. One comes every few minutes, and all of them come back, so
 * missing one never matters.
 */
import type { Planet } from '../types/planet';
import { clamp, smoothstep } from '../utils/math';
import { boil } from './comets';
import type { Point } from './moons';
import { hasGround } from './planetFactory';

export type VisitorKind = 'comet' | 'meteors' | 'lost-world';
export const VISIT_SECONDS: Record<VisitorKind, number> = { comet: 95, meteors: 50, 'lost-world': 105 };
/** Seconds of play before the first visitor, and between the end of one and the start of the next. */
export const FIRST_WAIT = 55;
export const WAIT = [140, 240] as const;
/** Waiting goes by faster when time does, but only up to a point: a racing clock shouldn't bring a crowd. */
const FASTEST_WAIT = 3;
/** Air this thick is enough to burn up a shooting star. */
const AIR_FOR_METEORS = 0.2;

export interface Visitor extends Point {
  id: number;
  kind: VisitorKind;
  age: number;
  seconds: number;
  seed: number;
  /** The world the shooting stars fall on. */
  planetId: string | null;
  velocity: Point;
  /** How brightly it shows, 0–1: they come out of the dark, and go back into it. */
  shine: number;
}

/** A comet's orbit: how near the star it comes, and the plane it moves in. */
interface CometPath { near: number; first: Point; second: Point }
/** A lost world's path: where it passes nearest, and which way it is going. */
interface DriftPath { middle: Point; along: Point }

const add = (a: Point, b: Point, k = 1): Point => ({ x: a.x + b.x * k, y: a.y + b.y * k, z: a.z + b.z * k });
const long = (p: Point) => Math.hypot(p.x, p.y, p.z);
export const unit = (p: Point): Point => {
  const l = long(p) || 1;
  return { x: p.x / l, y: p.y / l, z: p.z / l };
};
export const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

/** How far out a comet comes from, and goes back to. */
const COMET_FAR = 105;

/**
 * A parabola round the star. It really does hurry past the star and dawdle far
 * out, though less than a true comet would, so there is time to enjoy it.
 */
function cometAt({ near, first, second }: CometPath, share: number): Point {
  const most = Math.sqrt(COMET_FAR / near - 1);
  const time = (d: number) => d + (d * d * d) / 9;
  const goal = (share * 2 - 1) * time(most);
  let d = clamp(goal, -most, most);
  for (let i = 0; i < 12; i++) d -= (time(d) - goal) / (1 + (d * d) / 3);
  return add({ x: first.x * near * (1 - d * d), y: first.y * near * (1 - d * d), z: first.z * near * (1 - d * d) }, second, 2 * near * d);
}

const DRIFT_LENGTH = 150;
const driftAt = ({ middle, along }: DriftPath, share: number) => add(middle, along, (share - 0.5) * DRIFT_LENGTH);

/** Where shooting stars can be seen: under real sky, on a world with ground to watch from. The chosen world comes first. */
export function skyFor(planets: readonly Planet[], selectedId: string | null): string | null {
  const able = planets.filter((p) => hasGround(p.type) && p.atmosphere >= AIR_FOR_METEORS);
  return (able.find((p) => p.id === selectedId) ?? [...able].sort((a, b) => b.life - a.life || b.atmosphere - a.atmosphere)[0])?.id ?? null;
}

export class VisitorTracker {
  current: Visitor | null = null;
  /** Seconds until the next one. */
  wait = FIRST_WAIT;
  private comet: CometPath | null = null;
  private drift: DriftPath | null = null;
  private due: VisitorKind[] = [];
  private next = 1;

  /** Every kind comes once before any comes twice, and a comet is always first. */
  private pick(canFall: boolean): VisitorKind {
    if (!this.due.length) this.due = this.next === 1 ? ['comet', 'meteors', 'lost-world'] : (['comet', 'meteors', 'lost-world'] as VisitorKind[]).sort(() => Math.random() - 0.5);
    const i = this.due.findIndex((k) => k !== 'meteors' || canFall);
    if (i < 0) { this.due = []; return 'comet'; }
    return this.due.splice(i, 1)[0]!;
  }

  begin(kind: VisitorKind, { planetId = null, starRadius = 2.15, seed = Math.random() * 1000 }: { planetId?: string | null; starRadius?: number; seed?: number } = {}) {
    const r = (n: number) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
    const a = r(1) * Math.PI * 2;
    if (kind === 'comet') {
      // Highest where it is nearest the star, so it sails over the worlds rather than through them.
      const rise = 0.42 + r(2) * 0.3;
      const first = { x: Math.cos(a) * Math.cos(rise), y: Math.sin(rise), z: Math.sin(a) * Math.cos(rise) };
      const way = r(3) < 0.5 ? -1 : 1;
      const level = { x: -Math.sin(a) * way, y: 0, z: Math.cos(a) * way };
      const twist = (r(4) - 0.5) * 0.5;
      this.comet = { near: 7 + starRadius * 1.3, first, second: unit(add(level, cross(first, level), Math.tan(twist))) };
    }
    if (kind === 'lost-world') {
      const away = 24 + starRadius * 1.5 + r(2) * 8;
      const slope = (r(3) - 0.5) * 0.24;
      this.drift = {
        middle: { x: Math.cos(a) * away, y: 9 + r(4) * 5, z: Math.sin(a) * away },
        along: unit({ x: -Math.sin(a), y: slope, z: Math.cos(a) }),
      };
    }
    this.current = {
      id: this.next++, kind, age: 0, seconds: VISIT_SECONDS[kind], seed,
      planetId: kind === 'meteors' ? planetId : null, x: 0, y: 0, z: 0, velocity: { x: 0, y: 0, z: 0 }, shine: 0,
    };
    this.place(this.current);
    return this.current;
  }

  private place(v: Visitor) {
    const path = v.kind === 'comet' ? (s: number) => cometAt(this.comet!, s) : v.kind === 'lost-world' ? (s: number) => driftAt(this.drift!, s) : null;
    const share = v.age / v.seconds;
    v.shine = smoothstep(0, 0.07, share) * smoothstep(1, 0.93, share);
    if (!path) return;
    Object.assign(v, path(share));
    const ahead = path(share + 0.002);
    v.velocity = add({ x: 0, y: 0, z: 0 }, add(ahead, v, -1), 1 / (0.002 * v.seconds));
  }

  /**
   * `quiet` holds the next one back while something else has the player's
   * attention. Shooting stars need a `sky` to fall through.
   */
  advance(real: number, speed: number, { quiet, sky, starRadius }: { quiet: boolean; sky: string | null; starRadius: number }): 'arrived' | 'left' | null {
    const v = this.current;
    if (v) {
      v.age += real * Math.min(speed, 1);
      if (v.age < v.seconds) {
        this.place(v);
        return null;
      }
      this.leave();
      return 'left';
    }
    if (quiet) return null;
    this.wait -= real * Math.min(speed, FASTEST_WAIT);
    if (this.wait > 0) return null;
    this.begin(this.pick(sky !== null), { planetId: sky, starRadius });
    return 'arrived';
  }

  leave() {
    this.current = null;
    this.wait = WAIT[0] + Math.random() * (WAIT[1] - WAIT[0]);
  }

  /** The middle of the view when travelling along: part of the way down a comet's tails, so that they are in the picture. */
  focus(): Point | null {
    const v = this.current;
    if (!v) return null;
    return v.kind === 'comet' ? add(v, unit(v), 4.4 * boil(long(v))) : { x: v.x, y: v.y, z: v.z };
  }

  /** Where to watch from: a direction from the visitor, and how far across the view should be, either side of it. */
  viewpoint(): { from: Point; reach: number } {
    const v = this.current;
    if (v?.kind === 'comet' && this.comet) {
      // Square on to the plane it moves in, where neither tail hides the other.
      const { first, second } = this.comet;
      const pole = cross(first, second);
      const above = pole.y < 0 ? { x: -pole.x, y: -pole.y, z: -pole.z } : pole;
      return { from: unit(add(add(above, unit(v.velocity), -0.45), unit(v), 0.25)), reach: 7.2 };
    }
    if (v) {
      // From the dark side, with a thin crescent of starlight.
      const sun = Math.atan2(-v.x, -v.z) + 2.15;
      return { from: unit({ x: Math.sin(sun), y: 0.34, z: Math.cos(sun) }), reach: LOST_WORLD_RADIUS * 1.5 };
    }
    return { from: { x: 0, y: 0.5, z: 1 }, reach: 10 };
  }

  reset() {
    this.current = null;
    this.comet = null;
    this.drift = null;
    this.due = [];
    this.wait = FIRST_WAIT;
  }
}

export const LOST_WORLD_RADIUS = 1.15;
export const visitors = new VisitorTracker();
