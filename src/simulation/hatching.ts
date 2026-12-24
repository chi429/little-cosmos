/**
 * The timeline of the first egg to hatch on a world. The world, the camera and
 * the egg all read it, so they stay together. Like the first lights, it runs
 * in real time and plays out the same whether the game is paused or racing.
 */
import { easeInOutCubic, lerp, smoothstep } from '../utils/math';
import { between, level, spinForSun, towards, turn, turned, type Point, type Stance } from '../utils/sphere';

/** Seconds the camera takes to come down to the beach, before dawn. */
export const DOWN_BY = 3.4;
/** When the sun has finished coming up. */
const RISEN_BY = 9;
/** When the shell cracks. */
export const CRACKS_AT = 6.6;
/** Seconds the interface stays out of the way. */
export const HATCHING_SECONDS = 12.4;
/** How high the sun stands to begin with, and once it is up, in radians. */
const BEFORE_DAWN = -0.13;
const RISEN = 0.24;
/** How far the camera comes round, from looking into the sunrise to seeing who it is. */
const ROUND = 1.25;

export interface Hatching {
  planetId: string;
  nest: number;
  age: number;
  place: Point;
  /** Which way the camera looks as the sun comes up, in the world's own space. */
  facing: Point;
  /** How far the world had turned when it began, and has to before and after dawn. */
  spins: readonly [now: number, dark: number, light: number];
  /** Which way round there is more to see. */
  side: 1 | -1;
}

const TAU = Math.PI * 2;
const nearest = (angle: number, to: number) => to + Math.atan2(Math.sin(angle - to), Math.cos(angle - to));

class HatchingTracker {
  current: Hatching | null = null;

  /** `sun` is the way to the star, in the scene. `home` is where the little one will be going. On a tall screen the sun would fill the view. */
  begin(planetId: string, nest: number, place: Point, home: Point, sun: Point, stance: Stance, tall = false) {
    const dark = nearest(spinForSun(place, sun, stance, BEFORE_DAWN), stance.spin);
    let light = spinForSun(place, sun, stance, RISEN);
    light = dark + ((((light - dark) % TAU) + TAU) % TAU);
    // Near a pole the sun may hardly rise at all, and going right round to look for it would make anyone dizzy.
    if (light - dark > Math.PI) light = dark + 0.4;
    const mid = lerp(dark, light, 0.55);
    // Just to one side of where it comes up, so that egg and sun both have room.
    const dawn = level(turned(sun, { ...stance, spin: mid }, 'own'), place);
    const side = between(dawn, towards(place, home), place) > 0 ? 1 : -1;
    this.current = { planetId, nest, age: 0, place, facing: turn(dawn, place, side * (tall ? 0.33 : 0.2)), spins: [stance.spin, dark, light], side };
  }

  /** Says when the shell should crack, and when the moment is over. */
  advance(dt: number): { cracks: boolean; over: boolean } {
    const c = this.current;
    if (!c) return { cracks: false, over: false };
    const before = c.age;
    c.age += dt;
    return { cracks: before < CRACKS_AT && c.age >= CRACKS_AT, over: c.age >= HATCHING_SECONDS };
  }

  finish() { this.current = null; }
  reset() { this.current = null; }
}

/** How far round the world is by now. */
export function spinAt({ age, spins: [now, dark, light] }: Hatching, calm = false) {
  const down = calm ? 1 : easeInOutCubic(Math.min(1, age / DOWN_BY));
  return lerp(lerp(now, dark, down), light, smoothstep(DOWN_BY - 0.3, RISEN_BY, age));
}
/** Which way the camera looks by now, and how far back it stands: 0 is close, 1 is well back. */
export function viewAt({ age, place, facing, side }: Hatching, calm = false) {
  const round = calm ? 1 : smoothstep(CRACKS_AT - 1.8, HATCHING_SECONDS - 1.6, age);
  return { facing: turn(facing, place, -side * ROUND * round), reach: lerp(0.16, 0.05, smoothstep(DOWN_BY, CRACKS_AT + 1.4, age)) };
}
/** How hard the egg is rocking, 0–1: a stir at first, then more and more. */
export const stirring = (age: number) =>
  age < DOWN_BY || age > CRACKS_AT + 1.4 ? 0 : (0.25 + 0.75 * smoothstep(DOWN_BY, CRACKS_AT, age)) * Math.max(0, Math.sin((age - DOWN_BY) * 3.4));

export const hatching = new HatchingTracker();
