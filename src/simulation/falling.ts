/**
 * The big moment of The Fallen Star: something crosses the night and comes down beyond the horizon. The sky, the
 * ground, the camera and the sound all read this timeline, so they stay together. Like an egg hatching, it runs in
 * real time, and plays out the same whether the game is paused or racing.
 */
import type { Planet, Stroke } from '../types/planet';
import { clamp, easeInOutCubic, lerp, smoothstep } from '../utils/math';
import { apart, between, level, plus, times, towards, turn, unit, walk, type Point } from '../utils/sphere';
import type { Stone } from './finds';
import { begin } from './sculpt';
import type { Pose } from './stroll';

/** Where on Cinder it comes down, and how wide a hole it leaves. */
export const FALL: Point = unit({ x: 0.62, y: 0.16, z: 0.77 });
export const CRATER = 0.09;
/** What comes down there. */
export const FALLEN: Stone = { kind: 'iron-stone', at: FALL, size: 0.0125, own: 0.618 };
export const isFallen = (s: Pick<Stone, 'kind' | 'own'> | null | undefined) => !!s && s.kind === FALLEN.kind && s.own === FALLEN.own;

/** When it first shows, and when it lands. */
export const SHOWS_AT = 2.5;
export const LANDS_AT = 5.3;
/** Seconds the interface stays out of the way. */
export const FALLING_SECONDS = 13.6;
/** From when on it can be cut short. Until then there is hardly anything to see, and a tap is only somebody who can't wait. */
export const FALLING_SKIPPABLE = 8.2;
/** Seconds before the sound of it gets here, through the ground. */
export const RUMBLES_AFTER = 0.9;
/** Seconds it takes for the dust to come down again. */
export const DUST_SECONDS = 15;
/** How long the camera takes to come round. */
const SETTLED_BY = 2.6;
/** How far off it lands, for whoever is watching: beyond the horizon, but not a long walk. */
const OFF = 0.52;
const NO_NEARER = 0.42;
const NO_FURTHER = 0.66;

/** The hole it leaves, as if somebody had made it with the sculpting tools. */
const HOLE: Stroke = begin('crater', CRATER, FALL);
export const hasLanded = ({ land }: Pick<Planet, 'land'>) => !!land.shaped?.some((s) => s.tool === 'crater' && s.size === CRATER && s.path.every((v, i) => v === HOLE.path[i]));
export const withCrater = (land: Planet['land']): Planet['land'] => ({ ...land, shaped: [...(land.shaped ?? []), HOLE] });

/** Where to stand to see it come down: to the east of it, so that whoever goes to find it walks away from the sunrise. */
const SOUTH = turn(level({ x: 0, y: 1, z: 0 }, FALL), FALL, -2.5);
export const WATCH: Point = walk(FALL, SOUTH, OFF).at;
/** And to have a good look at what it left. */
export const RIM: Point = walk(FALL, SOUTH, 0.03).at;

export interface Falling {
  planetId: string;
  age: number;
  /** Where the player is standing, and which way they were looking when it began. */
  at: Point;
  facing: Point;
  /** Where it comes from, in world radii from the middle of the world. */
  start: Point;
}

/** Far enough off to watch it, and near enough. */
export const canWatchFrom = (at: Point) => { const far = apart(at, FALL); return far > NO_NEARER && far < NO_FURTHER; };

class FallingTracker {
  current: Falling | null = null;
  /** Somebody is looking up already, but it isn't dark yet, or they aren't in the right place. */
  due = false;
  /** Where any of this is going on. */
  planetId: string | null = null;
  /** Seconds since it landed, for the dust. None is left by the time that somebody comes back to it another day. */
  since = Infinity;
  /** How hot the ground still is there, 0–1. */
  heat = 0;

  begin(planetId: string, at: Point, facing: Point, tall = false) {
    const ahead = towards(at, FALL);
    // Out of the dark high up on the left, and down past the edge of the world. On a tall screen there is more up than left.
    const side = turn(ahead, at, Math.PI / 2);
    const start = plus(plus(times(at, tall ? 1.78 : 1.6), ahead, 0.62), side, tall ? 0.3 : 0.66);
    this.current = { planetId, age: 0, at, facing: level(facing, at), start };
    this.planetId = planetId;
    this.due = false;
    this.since = Infinity;
  }
  /** Says whether it has just landed, whether the sound of that has just got here, and whether the moment is over. */
  advance(dt: number, calm = false): { lands: boolean; rumbles: boolean; over: boolean } {
    const c = this.current;
    if (!c) return { lands: false, rumbles: false, over: false };
    const before = c.age;
    c.age += dt;
    const passes = (second: number) => before < second && c.age >= second;
    if (passes(LANDS_AT)) { this.since = 0; this.heat = 1; }
    this.calm = calm;
    return { lands: passes(LANDS_AT), rumbles: passes(LANDS_AT + RUMBLES_AFTER), over: c.age >= FALLING_SECONDS };
  }
  private calm = false;
  /** What it lights the ground with at the moment: where that light is, in world radii from the middle of the world, and how bright. */
  get light(): { at: Point; much: number } {
    const c = this.current;
    if (c && c.age < LANDS_AT) { const { gone, shine } = streakAt(c.age); return { at: headAt(c, gone), much: shine * 0.42 }; }
    return { at: ABOVE, much: flashAt(this.since) * (this.calm ? 0.4 : 1.5) };
  }
  finish() { this.current = null; }
  reset() { this.current = null; this.planetId = null; this.due = false; this.since = Infinity; this.heat = 0; }
}
/** Where the light of the blow seems to come from. */
const ABOVE = times(FALL, 1.3);
export const falling = new FallingTracker();

/** How far along its way it is, 0–1, and how brightly it burns by then. It flares more than once as bits of it break off. */
export function streakAt(age: number): { gone: number; shine: number } {
  const t = clamp((age - SHOWS_AT) / (LANDS_AT - SHOWS_AT), 0, 1);
  const flares = 0.7 * Math.exp(-(((t - 0.55) / 0.05) ** 2)) + 0.9 * Math.exp(-(((t - 0.78) / 0.04) ** 2));
  return { gone: t ** 1.25, shine: t <= 0 || t >= 1 ? 0 : smoothstep(0, 0.35, t) * (0.55 + 0.75 * t) + flares };
}
/** Where it is then, in world radii from the middle of the world. */
export const headAt = ({ start }: Pick<Falling, 'start'>, gone: number): Point => plus(times(start, 1 - gone), FALL, gone);
/** The light of the blow itself. */
export const flashAt = (since: number) => (since === Infinity ? 0 : smoothstep(0, 0.09, since) * Math.exp(-Math.max(0, since - 0.09) * 1.15));

/** Which way the camera looks by now, and from where. */
export function viewAt({ age, at, facing }: Falling, tall = false, calm = false): Pose & { facing: Point } {
  const k = calm ? 1 : easeInOutCubic(clamp(age / SETTLED_BY, 0, 1));
  // Up at the sky to begin with, and then down after it.
  const down = calm ? 0.6 : smoothstep(SHOWS_AT + 1, LANDS_AT + 0.3, age);
  const felt = age - LANDS_AT - RUMBLES_AFTER;
  const shake = calm || felt < 0 ? 0 : Math.exp(-felt * 1.5) * 0.0016 * (Math.sin(felt * 47) + 0.6 * Math.sin(felt * 71 + 1));
  return {
    facing: turn(facing, at, between(facing, towards(at, FALL), at) * k),
    back: tall ? 0.15 : 0.125, up: (tall ? 0.044 : 0.037) + shake * 0.5, aim: lerp(tall ? 0.072 : 0.058, tall ? 0.046 : 0.038, down) + shake,
  };
}
