/**
 * The way down through a world, in a little ship that nobody could really build. Nothing here draws anything.
 * Shares are of the way from the middle (0) to the outside (1). The way itself is measured in seconds at full speed, because a
 * crust as thin as the skin of an apple would be gone before anybody had seen it.
 */
import { create } from 'zustand';
import type { Planet, PlanetType } from '../types/planet';
import { clamp, damp, lerp } from '../utils/math';
import type { Inside, LayerId } from './insides';
import { hasGround, radiusKm } from './planetFactory';

/** How heavy a litre of each is, in kilograms, squeezed as it is down there. The top of a giant is hardly there at all. */
const HEAVY: Record<LayerId, number> = {
  sea: 1, shell: 0.95, 'dark-sea': 1.05, 'hot-ice': 1.5, frost: 1, 'hard-ice': 0.95, crust: 2.8, pockets: 3.3, rock: 4.5, iron: 11, heart: 13,
  'old-rock': 3.4, 'cold-iron': 7, cloud: 0.05, gas: 0.35, helium: 0.8, metal: 1.8, blur: 4.5, slush: 1.9, diamonds: 2.6, 'black-ice': 3.4,
  'stone-heart': 9, shells: 2.7, seed: 2.7, gem: 2.65,
};
/** How hot each looks where it begins and where it ends; see hot() in the shader. Below about 0.15 nothing glows. */
export const GLOW: Record<LayerId, readonly [number, number]> = {
  sea: [0, 0], shell: [0, 0], 'dark-sea': [0, 0], 'hot-ice': [0, 0], frost: [0, 0], 'hard-ice': [0, 0], crust: [0, 0.05], pockets: [0.05, 0.24], rock: [0.06, 0.45],
  iron: [0.5, 0.68], heart: [0.76, 0.86], 'old-rock': [0.03, 0.27], 'cold-iron': [0.26, 0.36], cloud: [0, 0.02], gas: [0.04, 0.24], helium: [0.26, 0.31],
  metal: [0.3, 0.48], blur: [0.5, 0.82], slush: [0.12, 0.24], diamonds: [0.24, 0.28], 'black-ice': [0.28, 0.44], 'stone-heart': [0.56, 0.72], shells: [0, 0], seed: [0, 0], gem: [0, 0],
};

export interface Leg { id: LayerId; top: number; bottom: number; /** Where on the way it begins, and how much of the way it takes. */ from: number; long: number }
export interface Way { legs: readonly Leg[]; long: number }

/** Every layer gets long enough to be looked at, and a thick one gets longer. */
export function wayDown({ layers }: Inside): Way {
  let from = 0;
  const legs = layers.map(({ id, top }, i) => {
    const bottom = layers[i + 1]?.top ?? 0;
    const leg = { id, top, bottom, from, long: 4.4 + 11 * Math.sqrt(top - bottom) };
    from += leg.long;
    return leg;
  });
  return { legs, long: from };
}
export const legAt = ({ legs }: Way, at: number): number => { let i = legs.length - 1; while (i > 0 && at < legs[i]!.from) i--; return i; };
/** How far from the middle somebody is who has come this far. */
export function shareAt(way: Way, at: number) {
  const { top, bottom, from, long } = way.legs[legAt(way, at)]!;
  return lerp(top, bottom, clamp((at - from) / long, 0, 1));
}
/** And the other way round. */
export function placeOf(way: Way, share: number) {
  const { top, bottom, from, long } = way.legs.find((l) => share >= l.bottom) ?? way.legs.at(-1)!;
  return from + long * clamp((top - share) / (top - bottom), 0, 1);
}

/**
 * How hard the world pulls at a depth, next to how hard it pulls on top. Only what is further in still pulls: everything
 * further out pulls the same from every side, so none of it counts. That is why nothing at all pulls in the middle.
 */
export function pullAt({ layers }: Inside, share: number) {
  const within = (r: number) => layers.reduce((sum, { id, top }, i) => sum + HEAVY[id] * (Math.min(top, r) ** 3 - Math.min(layers[i + 1]?.top ?? 0, r) ** 3), 0);
  return share < 1e-4 ? 0 : within(share) / (share * share) / within(1);
}

/** As deep as people have ever dug, and as deep as anything has ever fallen into a giant and still sent word, in kilometres. */
const DEEPEST = { dug: 12.262, fallen: 180 } as const;
export type Record_ = keyof typeof DEEPEST;
export const recordOf = (type: PlanetType): Record_ => (hasGround(type) || type === 'crystal' || type === 'pearl' ? 'dug' : 'fallen');
/** How far from the middle of this world that would be. */
export const recordShare = ({ type, radius }: Planet) => 1 - DEEPEST[recordOf(type)] / radiusKm(radius);

interface Riding { id: string | null; /** On its way back out, and no longer listening. */ leaving: boolean; layer: LayerId | null; /** As far down as there is, where everything floats. */ middle: boolean; /** It has been further than anybody. */ past: boolean }
const OUTSIDE: Riding = { id: null, leaving: false, layer: null, middle: false, past: false };
/** What the screen needs to know. Everything that changes from one moment to the next is in `ride`. */
export const useRide = create<Riding>(() => OUTSIDE);
/** Whether somebody is in there, and staying. */
export const riding = (s: Riding = useRide.getState()) => !!s.id && !s.leaving;

/** How quickly the ship gets going, and stops. */
const EASE = 2.6;
/** Seconds that it goes on for after no more than a tap. */
const TAP = 1.1;
/** Seconds for the view to go dark, and as many for it to come back, for anybody who would rather not see the world rush by. */
const BLINK = 0.35;
/** Where in a layer it is best to stop and look. */
const SIGHT = 0.42;

class Ride {
  way: Way = { legs: [], long: 0 };
  inside: Inside = { layers: [], step: 0, whole: 0 };
  /** How far down the way it is, and how fast it is going: 1 is full speed down, -1 is full speed up. */
  at = 0;
  speed = 0;
  /** Which way whoever is in it looks, in radians: round, and up. */
  round = 0;
  up = 0;
  /** How much of it is there, 0-1, and how dark it is. */
  show = 0;
  dim = 0;
  private wish: -1 | 0 | 1 = 0;
  private glide = 0;
  private next: number | null = null;
  private record = 0;

  get id() { return useRide.getState().id; }
  get leaving() { return useRide.getState().leaving; }
  get share() { return shareAt(this.way, this.at); }
  get pull() { return pullAt(this.inside, this.share); }

  start(p: Planet, inside: Inside) {
    Object.assign(this, { inside, way: wayDown(inside), at: 0, speed: 0, wish: 0, glide: 0, next: null, round: 0, up: -0.42, show: 0, dim: 0, record: recordShare(p) });
    useRide.setState({ ...OUTSIDE, id: p.id, layer: inside.layers[0]!.id });
  }
  leave() { this.wish = 0; this.glide = 0; if (this.id) useRide.setState({ leaving: true }); }
  stop() { this.wish = 0; this.show = 0; if (this.id) useRide.setState(OUTSIDE); }

  /** Goes down, or up, for as long as it is held. 0 lets go. */
  hold(way: -1 | 0 | 1) { this.wish = way; this.glide = 0; }
  /** Goes on a little way by itself, for a tap or a key. */
  nudge(way: -1 | 1) { this.wish = way; this.glide = TAP; }
  /** Goes straight to the next thing worth seeing, in a blink. */
  hop(way: -1 | 1) {
    if (this.next !== null) return;
    const stops = [...this.way.legs.map(({ from, long }) => from + long * SIGHT), this.way.long];
    this.next = (way > 0 ? stops.find((x) => x > this.at + 0.05) : stops.findLast((x) => x < this.at - 0.05)) ?? null;
  }
  look(round: number, up: number) { this.round += round; this.up = clamp(this.up + up, -1.35, 1.35); }
  jump(at: number) { this.at = clamp(at, 0, this.way.long); this.speed = 0; this.tell(); }

  advance(dt: number) {
    if (!this.id) return;
    if (this.next !== null) {
      this.dim = Math.min(1, this.dim + dt / BLINK);
      if (this.dim >= 1) { this.jump(this.next); this.next = null; }
      return;
    }
    this.dim = Math.max(0, this.dim - dt / BLINK);
    if (this.glide > 0 && (this.glide -= dt) <= 0) this.wish = 0;
    // It slows down by itself at either end, and never bumps into anything.
    const left = this.wish > 0 ? this.way.long - this.at : this.at;
    this.speed = damp(this.speed, this.wish * clamp(left / 1.2 + 0.02, 0, 1), EASE, dt);
    if (Math.abs(this.speed) < 1e-3) this.speed = 0;
    this.at = clamp(this.at + this.speed * dt, 0, this.way.long);
    this.tell();
  }
  private tell() {
    const was = useRide.getState();
    const now = { layer: this.way.legs[legAt(this.way, this.at)]?.id ?? null, middle: this.at > this.way.long - 0.15, past: was.past || this.share < this.record };
    if (was.layer !== now.layer || was.middle !== now.middle || was.past !== now.past) useRide.setState(now);
  }
}
export const ride = new Ride();
