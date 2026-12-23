/**
 * The timeline of a world's first lights. The surface, the camera and the notes
 * all read it, so they stay together. Like a moon breaking up, it runs in real
 * time: the moment plays out the same whether the game is paused or racing.
 */
import type { Planet } from '../types/planet';
import { smoothstep } from '../utils/math';
import type { Point } from './moons';
import { FIRST_LIGHT } from './terraforming';

/** Seconds the interface stays out of the way. */
export const FIRST_LIGHTS_SECONDS = 11.5;
/** When each lantern is lit. The first has the dark to itself; the rest follow more and more closely. */
export const LIT_AT = [3.6, 5, 6, 6.9, 7.6, 8.2, 8.7, 9.1] as const;
export const LANTERNS = LIT_AT.length;
/** Seconds a lantern takes to reach full strength. */
const KINDLE = 1.3;
/** How far a world may turn each second while its lanterns are lit, in radians. */
const GENTLE_TURN = 0.02;
/** About how far that has carried the lanterns by the time most are lit. */
export const DRIFT = GENTLE_TURN * 7;
/** When a world's climate fails, its lanterns go out at these levels of `lights`, about a second apart. */
const LAST_TO_GO = 0.02;
const LAST_APART = 0.04;

export interface FirstLights {
  planetId: string;
  age: number;
}

/** How brightly a lantern burns, 0–1. It flares a little as it catches. */
export function kindled(i: number, age: number): number {
  const t = (age - LIT_AT[i]!) / KINDLE;
  return t <= 0 ? 0 : smoothstep(0, 1, t) * (1 + 0.5 * Math.exp(-t * 2.2) * Math.min(1, t * 4));
}

/** Worlds whose first light has just come on. Loading a game changes worlds too, but by leaps. */
export const newlyLit = (planets: readonly Planet[], before: readonly Planet[]) =>
  planets.filter((p) => {
    if (p.lights < FIRST_LIGHT) return false;
    const was = before.find((q) => q.id === p.id);
    return !!was && was.lights < FIRST_LIGHT && p.lights - was.lights < FIRST_LIGHT;
  });

class FirstLightsTracker {
  current: FirstLights | null = null;
  /** Worlds that lit up unwatched. Their moment waits for the player to come and look. */
  readonly waiting = new Set<string>();
  /** Where each world's lanterns stand, as directions in its own space. */
  readonly places = new Map<string, readonly Point[]>();
  /** Which way the camera faced for the last one: turned from the dark side's middle, and raised. */
  aim: { planetId: string; turn: number; rise: number } | null = null;

  begin(planetId: string) {
    this.waiting.delete(planetId);
    this.places.delete(planetId);
    this.aim = null;
    this.current = { planetId, age: 0 };
  }

  /** Returns the lanterns that catch in this frame, and whether the moment is over. */
  advance(dt: number): { lit: number[]; over: boolean } {
    const c = this.current;
    if (!c) return { lit: [], over: false };
    const before = c.age;
    c.age += dt;
    const lit = LIT_AT.flatMap((at, i) => (before < at && c.age >= at ? [i] : []));
    const over = c.age >= FIRST_LIGHTS_SECONDS;
    if (over) this.current = null;
    return { lit, over };
  }

  /** The player has seen enough: light everything that is left. */
  finish() {
    this.current = null;
  }

  /**
   * How brightly a world's lanterns burn now. Outside the moment they are all
   * alight, until its lights start `failing`: then the last eight go one by one.
   */
  burning(p: Pick<Planet, 'id' | 'lights'>, i: number, failing = false): number {
    if (this.current?.planetId === p.id) return kindled(i, this.current.age);
    return p.lights > (failing ? LAST_TO_GO + LAST_APART * i : 0) ? 1 : 0;
  }

  /** How fast time may run, so that the lights don't wheel out of sight. */
  slow(p: Planet | undefined, speed: number): number {
    if (!p || this.current?.planetId !== p.id) return speed;
    return Math.min(speed, GENTLE_TURN / Math.max(p.rotationSpeed, 1e-3), 1);
  }

  forget(planetId: string) {
    this.waiting.delete(planetId);
    this.places.delete(planetId);
    if (this.aim?.planetId === planetId) this.aim = null;
    if (this.current?.planetId === planetId) this.current = null;
  }

  reset() {
    this.current = null;
    this.aim = null;
    this.waiting.clear();
    this.places.clear();
  }
}

export const firstLights = new FirstLightsTracker();
