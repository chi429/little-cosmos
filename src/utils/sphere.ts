/**
 * Getting about on a ball. Places are directions from its centre, 1 long, and
 * headings lie flat along the ground there. Distances are in radians.
 */
import { clamp } from './math';

export interface Point { x: number; y: number; z: number }

export const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
export const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
/** `a` with this much of `b` added. */
export const plus = (a: Point, b: Point, much = 1): Point => ({ x: a.x + b.x * much, y: a.y + b.y * much, z: a.z + b.z * much });
export const times = (a: Point, k: number): Point => ({ x: a.x * k, y: a.y * k, z: a.z * k });
export const unit = (a: Point): Point => times(a, 1 / (Math.hypot(a.x, a.y, a.z) || 1));

/** How far it is from one place to another. Exact even for places that are all but the same. */
export const apart = (a: Point, b: Point) => 2 * Math.asin(clamp(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 2, 0, 1));

/** Any heading at all, for a place that hasn't got one. */
const someWay = (at: Point) => unit(cross(Math.abs(at.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }, at));
/** Lays a direction flat along the ground. */
export const level = (v: Point, at: Point): Point => {
  const flat = plus(v, at, -dot(v, at));
  return Math.hypot(flat.x, flat.y, flat.z) < 1e-6 ? someWay(at) : unit(flat);
};
/** Which way to set off to get from one place to another. */
export const towards = (from: Point, to: Point) => level(to, from);
/** Where a walk ends up, and which way it is facing by then. */
export const walk = (at: Point, heading: Point, far: number) => {
  const c = Math.cos(far);
  const s = Math.sin(far);
  return { at: unit(plus(times(at, c), heading, s)), heading: unit(plus(times(heading, c), at, -s)) };
};
/** Turns a heading to the left. */
export const turn = (heading: Point, at: Point, angle: number): Point =>
  plus(times(heading, Math.cos(angle)), cross(at, heading), Math.sin(angle));
/** How far to the left one heading is of another at the same place, from -π to π. */
export const between = (from: Point, to: Point, at: Point) => Math.atan2(dot(cross(from, to), at), dot(from, to));
/** Turns towards a heading, by no more than this much. */
export const turnTo = (from: Point, to: Point, at: Point, most: number) => turn(from, at, clamp(between(from, to, at), -most, most));

/** How a world stands: how far it has turned, and how it leans. */
export interface Stance { spin: number; lean: number; roll: number }
/** Undoes a world's spin and lean, or puts them back. Spin comes first, then roll about z and lean about x. */
export function turned(p: Point, b: Stance, into: 'own' | 'scene'): Point {
  const spin = (q: Point, a: number) => ({ x: Math.cos(a) * q.x + Math.sin(a) * q.z, y: q.y, z: -Math.sin(a) * q.x + Math.cos(a) * q.z });
  const lean = (q: Point, a: number) => ({ x: q.x, y: Math.cos(a) * q.y - Math.sin(a) * q.z, z: Math.sin(a) * q.y + Math.cos(a) * q.z });
  const roll = (q: Point, a: number) => ({ x: Math.cos(a) * q.x - Math.sin(a) * q.y, y: Math.sin(a) * q.x + Math.cos(a) * q.y, z: q.z });
  return into === 'scene' ? lean(roll(spin(p, b.spin), b.roll), b.lean) : spin(roll(lean(p, -b.lean), -b.roll), -b.spin);
}
/**
 * How far a world has to have turned for the sun to stand this high over a place, as it rises, or in the
 * evening as it sets. `sun` is the way to the star in the scene. Where it never gets that high or low, as near as it comes.
 */
export function spinForSun(place: Point, sun: Point, b: Stance, elevation: number, evening = false): number {
  const s = turned(sun, { ...b, spin: 0 }, 'own');
  const east = place.z * s.x - place.x * s.z;
  const noon = place.x * s.x + place.z * s.z;
  const reach = Math.hypot(east, noon) || 1;
  return Math.atan2(east, noon) - (evening ? -1 : 1) * Math.acos(clamp((Math.sin(elevation) - place.y * s.y) / reach, -1, 1));
}
