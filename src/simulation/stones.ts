/** What lies round the player at the moment, which of it they last touched, and what they have in their hand. */
import { clamp, damp, lerp } from '../utils/math';
import { apart, type Point } from '../utils/sphere';
import type { Stone } from './finds';

/** Seconds a stone takes to hop when it is tapped, and how high it goes, next to its own height. */
const HOP = 0.55;
const HIGH = 0.34;
/** Seconds it takes to come up to the player. */
const RISE_SECONDS = 0.7;

class Stones {
  planetId: string | null = null;
  /** Everything within sight that is large enough to be picked up. */
  list: readonly Stone[] = [];
  chosen: Stone | null = null;
  private age = HOP;
  /** The one that has been picked up, which isn't on the ground meanwhile. */
  held: Stone | null = null;
  /** One that is being walked to, and will ring once somebody is there. */
  due: Stone | null = null;
  /** The violet torch is on. */
  torch = false;
  /** Seconds since the spark hit it. */
  sparked = Infinity;
  /** How far up to the player it has come, 0–1, how far it has gone round and been tipped, and how fast it is still turning. */
  risen = 0;
  round = 0;
  tip = 0;
  private going = 0;

  lay(planetId: string, list: readonly Stone[]) {
    this.planetId = planetId;
    this.list = list;
    if (this.chosen && !this.whereIs(this.chosen)) this.chosen = null;
  }
  private whereIs({ at, kind }: Stone) { return this.list.find((s) => s.kind === kind && apart(s.at, at) < 1e-5); }
  choose(stone: Stone) { this.chosen = stone; this.age = 0; }
  advance(dt: number) { this.age = Math.min(HOP, this.age + dt); }
  /** The one that was tapped has come to rest again. */
  get settled() { return this.age >= HOP; }
  /** How high the one that was tapped is by now, next to its own height. */
  get hop() { const t = this.age / HOP; return this.chosen ? HIGH * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 2 * (t < 0.8 ? 1 : 0) : 0; }

  /** The nearest to a place that will do. A large one counts as nearer than it is, if there is any `fondness` for them. */
  nearest(at: Point, suits: (s: Stone) => boolean = () => true, fondness = 0): Stone | null {
    let best: Stone | null = null;
    let least = Infinity;
    for (const s of this.list) { const far = apart(s.at, at) - s.size * fondness; if (far < least && suits(s)) { least = far; best = s; } }
    return best;
  }

  /** Up it comes. Null for one out of a pocket, which leaves no gap on the ground. */
  take(stone: Stone | null) {
    this.held = stone;
    if (stone) this.chosen = stone;
    this.due = null;
    this.risen = this.round = this.tip = this.going = 0;
    this.torch = false;
    this.sparked = Infinity;
  }
  drop() { this.held = null; this.torch = false; this.sparked = Infinity; }
  /** Turned by hand. Both are shares of the screen's height. */
  spin(x: number, y: number, dt: number) {
    this.round += x * 5;
    this.tip = clamp(this.tip + y * 3, -0.5, 0.75);
    this.going = lerp(this.going, (x * 5) / Math.max(dt, 0.004), 1 - Math.exp(-14 * dt));
  }
  /** While it is in the hand: it comes up, and goes round slowly by itself, unless `calm`. */
  hold(dt: number, touched: boolean, calm: boolean) {
    this.risen = calm ? 1 : Math.min(1, this.risen + dt / RISE_SECONDS);
    this.sparked += dt;
    if (touched) return;
    this.round += (this.going + (calm ? 0 : 0.32)) * dt;
    this.going = damp(this.going, 0, 2.2, dt);
  }
  reset() { this.drop(); this.due = null; this.planetId = null; this.list = []; this.chosen = null; }
}
export const stones = new Stones();
