/**
 * Where the player is when they have gone down to a world. They stand on it and
 * turn with it, looking along the ground at whatever is in front of them.
 */
import { clamp, damp, easeInOutCubic, lerp } from '../utils/math';
import { apart, between, level, spinForSun, towards, turn, turnTo, walk, type Point, type Stance } from '../utils/sphere';
import type { Animal } from './herds';

/** How far behind the place being looked at the camera is, how high, and how high it looks, from closest to furthest. */
const NEAR = { back: 0.115, up: 0.034, aim: 0.021 };
const FAR = { back: 0.62, up: 0.34, aim: 0 };
/** How far back it stands to begin with, 0–1. */
export const USUAL_REACH = 0.2;
/** Radians travelled for each full height of the screen dragged, at the usual reach. */
const STRIDE = 0.42;

/** The sky going round, from one hour of the day to another. */
interface Wheel { from: number; to: number; t: number; seconds: number }
const TAU = Math.PI * 2;

interface Trip { from: Point; to: Point; facing: number; t: number; seconds: number; far: number }

const START: Point = { x: 0, y: 0, z: 1 };

class Stroll {
  planetId: string | null = null;
  /** What is being looked at, and which way that is. */
  at: Point = START;
  facing: Point = { x: 1, y: 0, z: 0 };
  /** 0 = right up close, 1 = high above it. */
  reach = USUAL_REACH;
  private wanted = USUAL_REACH;
  private ahead = 0;
  private round = 0;
  /** Somebody to walk along with. */
  following: Animal | null = null;
  trip: Trip | null = null;
  wheel: Wheel | null = null;
  /** A finger is on the ground, or has just left it. */
  held = false;

  arrive(planetId: string, at: Point, facing: Point, reach = USUAL_REACH) {
    this.planetId = planetId;
    this.at = at;
    this.facing = level(facing, at);
    this.reach = this.wanted = reach;
    this.stop();
    this.following = null;
    this.trip = null;
  }
  leave() {
    this.planetId = null;
    this.following = null;
    this.trip = null;
    this.wheel = null;
    this.stop();
  }
  private stop() { this.ahead = this.round = 0; }

  /** Drags the ground along: down the screen to go forwards, sideways to look round. Both are shares of the screen's height. */
  drag(x: number, y: number, dt: number) {
    const far = y * STRIDE * (0.55 + this.reach * 2.2);
    const angle = x * 1.9;
    if (Math.abs(y) > Math.abs(x) * 0.6) this.following = null;
    this.trip = null;
    this.move(far, angle);
    const k = 1 - Math.exp(-14 * dt);
    this.ahead = lerp(this.ahead, far / Math.max(dt, 0.004), k);
    this.round = lerp(this.round, angle / Math.max(dt, 0.004), k);
  }
  /** Walks or turns with the keyboard. Each runs from -1 to 1. */
  steer(ahead: number, round: number) {
    if (ahead) { this.following = null; this.ahead = ahead * 0.2 * (0.5 + this.reach * 2); }
    if (round) this.round = round * 1.1;
    if (ahead || round) this.trip = null;
  }
  zoom(by: number) { this.wanted = clamp(this.wanted + by, 0, 1); }

  private move(far: number, angle: number) {
    this.facing = turn(this.facing, this.at, angle);
    if (far && !this.following) {
      const next = walk(this.at, this.facing, far);
      this.at = next.at;
      this.facing = level(next.heading, next.at);
    }
  }

  /**
   * Turns the world until the sun stands this high over the player, rising. Time only runs
   * forwards, unless it doesn't matter which way round is `shortest`.
   */
  wheelTo(elevation: number, sun: Point, b: Stance, seconds: number, shortest = false) {
    const goal = spinForSun(this.at, sun, b, elevation);
    const ahead = (((goal - b.spin) % TAU) + TAU) % TAU;
    this.wheel = { from: b.spin, to: b.spin + (shortest && ahead > Math.PI ? ahead - TAU : ahead), t: 0, seconds };
  }
  /** How far round the world is by now, while the sky is turning. */
  turnSky(dt: number): number | null {
    const w = this.wheel;
    if (!w) return null;
    w.t = w.seconds ? Math.min(1, w.t + dt / w.seconds) : 1;
    if (w.t >= 1) this.wheel = null;
    return lerp(w.from, w.to, easeInOutCubic(w.t));
  }

  /** Goes over to somewhere else on the same world, rising to see the way if it is far. */
  go(to: Point, facing?: Point, reach?: number) {
    const far = apart(this.at, to);
    this.following = null;
    this.stop();
    if (reach !== undefined) this.wanted = reach;
    if (far < 1e-3) return;
    const way = towards(this.at, to);
    const arriving = walk(this.at, way, far).heading;
    this.trip = { from: this.at, to, facing: facing ? between(arriving, level(facing, to), to) : 0, t: 0, seconds: clamp(0.9 + far * 1.5, 1, 4.2), far };
  }
  follow(a: Animal) {
    this.trip = null;
    this.stop();
    this.following = a;
  }

  advance(dt: number, calm = false) {
    this.reach = damp(this.reach, this.wanted, 7, dt);
    const trip = this.trip;
    if (trip) {
      trip.t = calm ? 1 : Math.min(1, trip.t + dt / trip.seconds);
      const k = easeInOutCubic(trip.t);
      const way = towards(trip.from, trip.to);
      const next = walk(trip.from, way, trip.far * k);
      this.at = next.at;
      // Turn to face the way it is going, and by the end whichever way was asked for.
      const goal = turn(next.heading, next.at, trip.facing * easeInOutCubic(clamp(trip.t * 2 - 1, 0, 1)));
      this.facing = trip.t >= 1 ? level(goal, next.at) : turnTo(level(this.facing, next.at), goal, next.at, dt * (2 + trip.t * 6));
      if (trip.t >= 1) this.trip = null;
      return;
    }
    const a = this.following;
    if (a) {
      const gap = apart(this.at, a.at);
      if (gap > 1e-5) this.at = walk(this.at, towards(this.at, a.at), gap * (1 - Math.exp(-(calm ? 30 : 2.6) * dt))).at;
      this.facing = level(this.facing, this.at);
      // Comes round behind it by and by, unless the player is looking round.
      if (!this.held && a.asleep < 0.5 && a.walk > 0.4) this.facing = turnTo(this.facing, level(a.heading, this.at), this.at, 0.35 * dt);
    }
    if (!this.held) {
      this.move(this.ahead * dt, this.round * dt);
      this.ahead = damp(this.ahead, 0, 3.4, dt);
      this.round = damp(this.round, 0, 4.2, dt);
    }
  }

  /** How high above the usual the camera is on its way somewhere, 0–1. */
  private get soaring() {
    const { trip } = this;
    return trip ? Math.sin(Math.PI * easeInOutCubic(trip.t)) * clamp((trip.far - 0.12) * 1.1, 0, 0.75) : 0;
  }
  /** The camera's place, in radians behind and radii above what it looks at. On tall screens it stands further back. */
  stance(tall = false) {
    const k = clamp(this.reach + this.soaring, 0, 1);
    const ease = k * k * 0.55 + k * 0.45;
    const wide = tall ? 1.3 : 1;
    return { back: lerp(NEAR.back, FAR.back, ease) * wide, up: lerp(NEAR.up, FAR.up, ease) * wide, aim: lerp(NEAR.aim, FAR.aim, ease) };
  }
}

export const stroll = new Stroll();
