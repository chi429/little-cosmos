/**
 * How somebody on foot, or under water, gets from one place to another. The
 * country round about is laid out in small squares, and explored outwards
 * from where they are, so that a way is always one that can really be taken.
 */
import { level, turn, walk, type Point } from '../utils/sphere';
import type { Ground, Spot } from './ground';

/** The width of a square in radians, and how many there are each way from the middle. */
const SQUARE = 0.022;
const REACH = 24;
const SIDE = REACH * 2 + 1;
/** Steps to the squares next door, and what they cost: straight on or across a corner. */
const STEPS = [[1, 0, 5], [-1, 0, 5], [0, 1, 5], [0, -1, 5], [1, 1, 7], [1, -1, 7], [-1, 1, 7], [-1, -1, 7]] as const;
/** Keeping to the very edge is this much worse, so that nobody has to walk along the waterline. */
const EDGE = 2;

export interface Reached { at: Point; far: number; way: () => Point[] }

/** Everywhere that can be got to from here, nearest first, and the way to each. */
export function explore(ground: Ground, from: Point, suits: (spot: Spot) => boolean): Reached[] {
  const north = level({ x: 0, y: 1, z: 0 }, from);
  const place = (n: number) => {
    const x = (n % SIDE) - REACH;
    const y = Math.floor(n / SIDE) - REACH;
    return x || y ? walk(from, turn(north, from, Math.atan2(y, x)), Math.hypot(x, y) * SQUARE).at : from;
  };
  const known = new Int8Array(SIDE * SIDE);
  const open = (n: number) => (known[n] ||= suits(ground(place(n))) ? 1 : -1) > 0;
  const start = REACH * SIDE + REACH;
  const cost = new Int32Array(SIDE * SIDE).fill(-1);
  const length = new Float32Array(SIDE * SIDE);
  const via = new Int32Array(SIDE * SIDE).fill(-1);
  const done = new Uint8Array(SIDE * SIDE);
  // Eggs may lie a little nearer the water than anybody would walk.
  known[start] = 1;
  cost[start] = 0;
  const queue: number[][] = [[start]];
  const found: Reached[] = [];
  for (let c = 0; c < queue.length; c++)
    for (const n of queue[c] ?? []) {
      if (done[n]) continue;
      done[n] = 1;
      found.push({ at: place(n), far: length[n]! * SQUARE, way: () => { const way: Point[] = []; for (let k = n; k >= 0 && k !== start; k = via[k]!) way.unshift(place(k)); return way; } });
      const x = n % SIDE;
      const y = Math.floor(n / SIDE);
      for (const [dx, dy, price] of STEPS) {
        const [nx, ny] = [x + dx, y + dy];
        if (nx < 1 || ny < 1 || nx > SIDE - 2 || ny > SIDE - 2) continue;
        const next = ny * SIDE + nx;
        if (done[next] || !open(next)) continue;
        // Nobody squeezes between two corners.
        if (dx && dy && !open(y * SIDE + nx) && !open(ny * SIDE + x)) continue;
        const edge = !open(next - 1) || !open(next + 1) || !open(next - SIDE) || !open(next + SIDE);
        const total = c + price * (edge ? EDGE : 1);
        if (cost[next]! >= 0 && cost[next]! <= total) continue;
        cost[next] = total;
        length[next] = length[n]! + price / 5;
        via[next] = n;
        (queue[total] ??= []).push(next);
      }
    }
  return found;
}
