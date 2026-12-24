/**
 * The end of The Deep Sky: whoever has been singing down there comes up to see who sang back. The giant, the
 * camera and the whales all read this timeline, so they stay together. Like an egg hatching, it runs in real
 * time, and plays out the same whether the game is paused or racing.
 */
import { clamp, easeInOutCubic, lerp, smoothstep } from '../utils/math';
import { apart, between, level, spinForSun, towards, turn, turned, walk, type Point, type Stance } from '../utils/sphere';
import type { Animal } from './animals';
import type { Pose } from './stroll';

/** When the first of them breaks through the clouds. */
export const BREAKS_AT = 5.6;
/** Seconds the interface stays out of the way. */
export const RISING_SECONDS = 14.6;
/** From when on it can be cut short. Until then there is hardly anything to see, and a tap is only somebody who can't wait. */
export const RISING_SKIPPABLE = 9.4;
/** How long the camera takes to come round, and the sun to where it looks best. */
const SETTLED_BY = 4.2;
/** How high the sun stands. */
const SUN = 0.18;
/** How far down in the clouds somebody counts as being out of them. */
const SURFACE = -0.008;
/** How high somebody is a second before or after that, if they are leaping. */
const LEAP = 0.04;

/** Second by second: how far to the side, how far ahead and how high somebody is, all in radii, and how far they lean over. */
type Way = readonly (readonly [second: number, side: number, ahead: number, up: number, lean: number])[];
interface Scene {
  /**
   * The ways of the little one, the largest, and the last, who is further off. The place that is looked at is in the
   * middle, and the sun on the side below zero. The largest dives right past it, and then comes round to have a look
   * at whoever has been singing.
   */
  ways: readonly Way[];
  /** What the camera looks after. */
  watched: Way;
  /** Where it stands to see them pass underneath, and then to see them come up. */
  above: Pose;
  low: Pose;
  /** How far the sun is to the side. */
  beside: number;
}
const WIDE: Scene = {
  ways: [
    [[0, 0.22, -0.5, -0.06, 0], [2.9, 0.24, -0.1, -0.055, 0], [5.6, 0.25, 0.04, -0.042, 0.1], [7, 0.2, 0.1, 0, 0.3], [8, 0.13, 0.12, 0.072, 0.25], [9, 0.05, 0.115, 0.096, -0.15], [10.1, -0.04, 0.1, 0.045, -0.35], [11, -0.11, 0.09, -0.01, -0.25], [12, -0.22, 0.09, -0.03, 0], [12.9, -0.26, 0.15, -0.014, 0.15], [13.8, -0.2, 0.18, 0.012, 0.1], [15.2, -0.14, 0.16, 0.016, 0]],
    [[0, 0.06, -0.48, -0.072, 0], [1.3, 0.05, -0.2, -0.068, 0], [2.7, 0.09, 0.03, -0.062, 0], [4.2, 0.15, 0.13, -0.05, 0.1], [5.6, 0.12, 0.17, 0, 0.3], [6.7, 0.04, 0.2, 0.115, 0.25], [8.1, -0.06, 0.205, 0.188, -0.15], [9.4, -0.16, 0.19, 0.12, -0.4], [10.6, -0.26, 0.14, -0.006, -0.3], [11.4, -0.31, 0.05, -0.03, -0.2], [12.2, -0.25, -0.02, -0.03, 0.1], [13, -0.15, -0.01, 0.004, 0.16], [13.9, -0.07, 0.03, 0.026, 0.08], [15.2, -0.01, 0.06, 0.03, 0]],
    [[0, 0.1, 0.25, -0.075, 0], [6, 0.34, 0.38, -0.06, 0], [8.4, 0.3, 0.38, -0.034, 0.1], [9.6, 0.21, 0.37, 0, 0.25], [10.8, 0.1, 0.35, 0.115, 0.05], [12, -0.01, 0.33, 0.07, -0.25], [12.9, -0.09, 0.31, -0.006, -0.2], [15.2, -0.2, 0.3, -0.02, 0]],
  ],
  watched: [[0, 0, 0.2, 0, 0], [4, 0, 0.2, 0, 0], [5.8, 0.045, 0.2, 0.02, 0], [7.4, 0, 0.2, 0.13, 0], [9.2, -0.09, 0.2, 0.14, 0], [10.8, -0.01, 0.2, 0.08, 0], [12, -0.01, 0.2, 0.05, 0], [13.4, -0.06, 0.2, 0.02, 0], [15.2, -0.03, 0.2, 0.02, 0]],
  above: { back: 0.4, up: 0.2, aim: 0 }, low: { back: 0.32, up: 0.094, aim: 0.012 }, beside: 0.5,
};
/** A picture that is taller than it is wide has more room for going away than for going past. */
const TALL: Scene = {
  ways: [
    [[0, 0.12, -0.55, -0.06, 0], [2.9, 0.14, -0.14, -0.055, 0], [5.6, 0.14, 0, -0.042, 0.1], [7, 0.11, 0.05, 0, 0.3], [8, 0.07, 0.1, 0.072, 0.2], [9, 0.03, 0.14, 0.096, -0.15], [10.1, -0.02, 0.17, 0.045, -0.35], [11, -0.07, 0.18, -0.01, -0.25], [12.1, -0.14, 0.11, -0.03, -0.1], [13.1, -0.11, 0.02, -0.014, 0.1], [14, -0.05, 0, 0.012, 0.1], [15.2, 0, 0.02, 0.016, 0]],
    [[0, 0, -0.55, -0.072, 0], [1.3, 0.01, -0.26, -0.068, 0], [2.7, 0.04, -0.02, -0.062, 0], [4.2, 0.09, 0.08, -0.05, 0.1], [5.6, 0.07, 0.13, 0, 0.3], [6.7, 0.04, 0.18, 0.115, 0.25], [8.1, -0.02, 0.24, 0.188, -0.15], [9.4, -0.09, 0.29, 0.12, -0.4], [10.6, -0.16, 0.31, -0.006, -0.3], [11.6, -0.23, 0.25, -0.03, -0.15], [12.4, -0.19, 0.17, -0.03, 0.1], [13.1, -0.11, 0.15, 0.004, 0.15], [14, -0.05, 0.17, 0.026, 0.06], [15.2, -0.01, 0.2, 0.03, 0]],
    [[0, 0, 0.3, -0.075, 0], [6.4, 0.2, 0.42, -0.06, 0], [8.4, 0.18, 0.43, -0.034, 0.1], [9.6, 0.13, 0.42, 0, 0.25], [10.8, 0.06, 0.41, 0.125, 0.05], [12, -0.02, 0.4, 0.08, -0.25], [12.9, -0.08, 0.39, -0.006, -0.2], [15.2, -0.16, 0.38, -0.02, 0]],
  ],
  watched: [[0, 0, 0.2, 0, 0], [4, 0, 0.2, 0, 0], [5.8, 0.045, 0.2, 0.02, 0], [7.4, 0.01, 0.2, 0.13, 0], [9.2, -0.06, 0.2, 0.14, 0], [10.8, 0.015, 0.2, 0.08, 0], [12, -0.01, 0.2, 0.05, 0], [13.4, -0.06, 0.2, 0.01, 0], [15.2, -0.015, 0.2, 0.01, 0]],
  above: { back: 0.5, up: 0.25, aim: 0 }, low: { back: 0.42, up: 0.125, aim: 0.012 }, beside: 0.2,
};
/** When each of them sings, out in the light at last: the largest first, and once more to whoever sang back. */
const SINGS: readonly (readonly [second: number, index: number])[] = [[6.6, 1], [8.6, 0], [10.9, 2], [13.3, 1]];
/** Seconds the light of a song takes to go out again. */
const PHRASE = 4.2;

/** Where something is after so many seconds, going smoothly from each of these places to the next. */
function along(way: Way, second: number): [side: number, ahead: number, up: number, lean: number] {
  const last = way.length - 1;
  const t = clamp(second, way[0]![0], way[last]![0]);
  const i = clamp(way.findIndex((k) => t < k[0]) - 1, 0, last - 1);
  const [a, b] = [way[i]!, way[i + 1]!];
  const slope = (at: number, n: number) => {
    const [before, after] = [way[Math.max(0, at - 1)]!, way[Math.min(last, at + 1)]!];
    return (after[n]! - before[n]!) / (after[0] - before[0]);
  };
  const long = b[0] - a[0];
  const u = (t - a[0]) / long;
  return ([1, 2, 3, 4] as const).map((n) =>
    a[n] * (1 + 2 * u) * (1 - u) ** 2 + slope(i, n) * long * u * (1 - u) ** 2 + b[n] * u * u * (3 - 2 * u) + slope(i + 1, n) * long * u * u * (u - 1)) as [number, number, number, number];
}

export interface Rising {
  planetId: string;
  nest: number;
  age: number;
  /** The place that is looked at, which way the player was looking, and how far round from there the camera comes. */
  place: Point;
  facing: Point;
  round: number;
  /** How far the giant had turned when it began, and has to. */
  spins: readonly [now: number, then: number];
  /** The side they come up on. */
  side: 1 | -1;
  scene: Scene;
  /** Where each of them was when it began. */
  from: readonly Pick<Animal, 'at' | 'heading' | 'up'>[];
}
/** What there is for the scene to do about it just now. */
export type Moment = { kind: 'leaves' | 'lands' | 'sings'; index: number };

const TURN = Math.PI * 2;
const shortest = (angle: number) => angle - TURN * Math.round(angle / TURN);

class RisingTracker {
  current: Rising | null = null;

  /** `sun` is the way to the star, in the scene. The sky turns, and the camera with it, as little as they have to for a low sun beside them. */
  begin(planetId: string, nest: number, place: Point, facing: Point, sun: Point, stance: Stance, singers: readonly Animal[], tall = false) {
    const scene = tall ? TALL : WIDE;
    const ways = [false, true].flatMap((evening) => {
      const then = stance.spin + shortest(spinForSun(place, sun, stance, SUN, evening) - stance.spin);
      const light = level(turned(sun, { ...stance, spin: then }, 'own'), place);
      return ([1, -1] as const).map((side) => ({ side, then, round: between(facing, turn(light, place, -side * scene.beside), place) }));
    });
    const effort = (w: (typeof ways)[number]) => Math.abs(w.round) + 0.3 * Math.abs(w.then - stance.spin);
    const { side, then, round } = ways.reduce((a, b) => (effort(b) < effort(a) ? b : a));
    this.current = {
      planetId, nest, age: 0, place, facing: level(facing, place), round, spins: [stance.spin, then], side, scene,
      from: singers.map(({ at, heading, up }) => ({ at, heading, up })),
    };
  }

  /** Says what has just happened, and when it is over. */
  advance(dt: number): { moments: Moment[]; over: boolean } {
    const c = this.current;
    if (!c) return { moments: [], over: false };
    const before = c.age;
    c.age += dt;
    const moments: Moment[] = [];
    c.scene.ways.slice(0, c.from.length).forEach((way, index) => {
      const [was, is] = [along(way, before)[2], along(way, c.age)[2]];
      if (was < SURFACE === is < SURFACE) return;
      // Coming up just far enough to look about makes no splash.
      const rises = was < SURFACE;
      if (along(way, c.age + (rises ? 1 : -1))[2] > LEAP) moments.push({ kind: rises ? 'leaves' : 'lands', index });
    });
    for (const [second, index] of SINGS) if (before < second && c.age >= second && c.from[index]) moments.push({ kind: 'sings', index });
    return { moments, over: c.age >= RISING_SECONDS };
  }

  finish() { this.current = null; }
  reset() { this.current = null; }
}
export const rising = new RisingTracker();

const facingOf = ({ facing, place, round }: Rising, share = 1) => turn(facing, place, round * share);
const spot = (r: Rising, side: number, ahead: number): Point => {
  const { at, heading } = walk(r.place, facingOf(r), ahead);
  return walk(at, turn(heading, at, -Math.PI / 2), side * r.side).at;
};

/** Where one of them is by now, and what they look like there. Null for anybody who has no part in it. */
export function poseOf(r: Rising, index: number): Pick<Animal, 'at' | 'heading' | 'up' | 'pitch' | 'bank' | 'shine' | 'under'> | null {
  const way = r.scene.ways[index];
  const from = r.from[index];
  if (!way || !from) return null;
  const { age } = r;
  const [side, ahead, up, lean] = along(way, age);
  const [side2, ahead2, up2] = along(way, age + 0.06);
  const at = spot(r, side, ahead);
  const next = spot(r, side2, ahead2);
  const far = apart(at, next);
  const heading = far > 1e-6 ? towards(at, next) : facingOf(r);
  const pitch = clamp(Math.atan2(up2 - up, Math.max(far, 1e-4)) * 0.92, -0.95, 1.05) * smoothstep(-0.05, -0.01, up);
  // From wherever it was, while it is still only a shadow.
  const k = smoothstep(0, 2.6, age);
  const here = k < 1 ? walk(from.at, towards(from.at, at), apart(from.at, at) * k).at : at;
  const sung = Math.max(0, ...SINGS.map(([second, who]) => (who === index && age > second && age < second + PHRASE ? smoothstep(0, 0.5, age - second) * smoothstep(PHRASE, PHRASE * 0.4, age - second) : 0)));
  // The largest lights up the clouds from below on its way.
  const coming = index === 1 ? smoothstep(0.2, BREAKS_AT - 0.4, age) * smoothstep(BREAKS_AT + 2.4, BREAKS_AT + 0.6, age) : 0;
  const breaks = way.find((k) => k[3] >= 0)?.[0] ?? 0;
  return {
    at: here, up: lerp(from.up, up, k), pitch, bank: lean * r.side,
    heading: level(k < 1 ? turn(from.heading, from.at, between(from.heading, level(heading, from.at), from.at) * k) : heading, here),
    shine: Math.max(sung * (0.8 + 0.2 * Math.sin(age * 5)), coming),
    // Nothing but a shadow, until the clouds open over it.
    under: age < breaks ? smoothstep(-0.012, -0.024, up) : 0,
  };
}

/** How far round the giant is by now. */
export const spinAt = ({ age, spins: [now, then] }: Rising, calm = false) => lerp(now, then, calm ? 1 : easeInOutCubic(clamp(age / SETTLED_BY, 0, 1)));

/** Which way the camera looks by now, and from where. */
export function viewAt(r: Rising, calm = false): Pose & { facing: Point } {
  const { age, side, scene: { watched, above, low } } = r;
  // One picture that everything fits in, for anybody who would rather not be moved about.
  if (calm) return { facing: facingOf(r), back: low.back * 1.12, up: low.up * 1.15, aim: 0.055 };
  const down = smoothstep(1.7, BREAKS_AT - 0.7, age);
  const back = lerp(above.back, low.back, down);
  const [x, z, height] = along(watched, age);
  return {
    facing: turn(facingOf(r, easeInOutCubic(clamp(age / SETTLED_BY, 0, 1))), r.place, -Math.atan2(x * side, z + back)),
    back, up: lerp(above.up, low.up, down), aim: lerp(above.aim, low.aim, down) + 0.36 * height,
  };
}
