/**
 * Moons that stand between a world and its star, and the shadows they drop on
 * it. When a mission wants two at once, time runs slowly so that neither gets
 * away, and the moment they meet has a timeline of its own.
 */
import type { Planet } from '../types/planet';
import type { MoonBody, Point } from './moons';
import { MAX_MOONS, moonHome, moonLook } from './planetFactory';
import type { Body } from './runtime';
import { damp } from '../utils/math';

/** Seconds the interface stays out of the way while the shadows cross. */
export const ECLIPSE_SECONDS = 7.5;
/** How fast time may run while moons are being lined up, while the shadows cross, and while they wait for a picture. */
const LINING_PACE = 0.12;
const CROSSING_PACE = 0.07;
const LINED_PACE = 0.02;
/** How fast it runs, and for how long, after a player casts a shadow of their own accord. */
const LINGER_PACE = 0.08;
export const LINGER_SECONDS = 14;
/** How near the middle of the world's face a shadow has to fall, as a share of its radius. */
const WELL_ON = 0.84;
/** One further across than this is on its way off again. */
const LATE = 0.3;

export interface Shadow {
  moon: number;
  /** Where its middle falls on the world, as a direction from the world's centre in the scene. */
  at: Point;
  /** How far that is from the middle of the sunlit face, 0–1. */
  off: number;
  /** How far across it has slid, from -1 as it comes onto the face to 1 as it leaves. */
  across: number;
}

/** Leans a point out of a world's own space, where its equator is level, into the scene. */
const leaned = ({ x, y, z }: Point, { lean, roll }: Pick<Body, 'lean' | 'roll'>): Point => {
  const x1 = Math.cos(roll) * x - Math.sin(roll) * y;
  const y1 = Math.sin(roll) * x + Math.cos(roll) * y;
  return { x: x1, y: Math.cos(lean) * y1 - Math.sin(lean) * z, z: Math.sin(lean) * y1 + Math.cos(lean) * z };
};

/** Every moon shadow whose middle falls on the world. */
export function shadowsOn(b: Pick<Body, 'x' | 'z' | 'lean' | 'roll'>, moons: readonly MoonBody[]): Shadow[] {
  const away = Math.hypot(b.x, b.z) || 1;
  const sun = { x: -b.x / away, z: -b.z / away };
  return moons.flatMap((m, moon) => {
    const p = leaned(m, b);
    const along = p.x * sun.x + p.z * sun.z;
    const side = { x: p.x - sun.x * along, y: p.y, z: p.z - sun.z * along };
    const off = Math.hypot(side.x, side.y, side.z);
    if (along <= 0 || off >= 1 || m.size < 0.01) return [];
    const front = Math.sqrt(1 - off * off);
    // Shadows slide the way their moons go round.
    return [{ moon, off, across: side.z * sun.x - side.x * sun.z, at: { x: side.x + sun.x * front, y: side.y, z: side.z + sun.z * front } }];
  });
}

const between = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
/** Far enough from each other to be seen as two shadows rather than one; `gap` is 1 when they only just touch. */
const apart = (a: Shadow, b: Shadow, moons: readonly Pick<MoonBody, 'size'>[], gap = 0.8) =>
  between(a.at, b.at) > (moons[a.moon]!.size + moons[b.moon]!.size) * gap;

/** Whether a shadow will soon be gone. */
export const isLate = (s: Shadow) => s.across > LATE;

/** Whether a moon's shadow is well onto the face with time to spare, and clear of every other shadow there. */
export const wellPlaced = (moon: number, shadows: readonly Shadow[], moons: readonly MoonBody[]) => {
  const own = shadows.find((s) => s.moon === moon);
  return !!own && own.off < WELL_ON && !isLate(own) && shadows.every((s) => s === own || apart(own, s, moons));
};

/** Two separate shadows, both well onto the face, from moons that have settled on their orbits. */
export const linedUp = (shadows: readonly Shadow[], moons: readonly MoonBody[]) => {
  const good = shadows.filter((s) => s.off < WELL_ON && Math.abs(moons[s.moon]!.off.reach) < 0.15 && moons[s.moon]!.orbit !== 'pulled');
  return good.some((a, i) => good.slice(i + 1).some((b) => apart(a, b, moons)));
};

/** Which way round its orbit a moon has to be for its shadow to fall near the middle, beside any that are there already. */
export function beamAngle(p: Planet, b: Pick<Body, 'x' | 'z' | 'lean' | 'roll'>, moon: number, moons: readonly MoonBody[], time: number): number {
  const others = shadowsOn(b, moons).filter((s) => s.moon !== moon);
  const sizes = Array.from({ length: MAX_MOONS }, (_, i) => ({ size: i < p.moons ? moonLook(p, i).size : 0 }));
  let best = 0;
  let least = Infinity;
  for (let turn = 0; turn < Math.PI * 2; turn += 0.03) {
    const { angle, reach, height } = moonHome(p, moon, time, turn);
    const [s] = shadowsOn(b, [{ x: Math.cos(angle) * reach, y: height, z: Math.sin(angle) * reach, size: sizes[moon]!.size } as MoonBody]);
    if (!s) continue;
    const own = { ...s, moon };
    // One that starts a little early has the whole face still to cross.
    const score = Math.abs(own.across + 0.2) + own.off * 0.05 + others.filter((o) => !apart(own, o, sizes, 1.25)).length * 2;
    if (score < least) {
      least = score;
      best = angle;
    }
  }
  return best;
}

class EclipseTracker {
  /** The world whose moons are being lined up, while the player is with it. */
  lining: string | null = null;
  /** A shadow the player has just cast is still on its world, so time gives them a good look at it. */
  lingering = false;
  /** How far time has slowed, 0–1, and to what. It never changes pace with a jerk. */
  private slowed = 0;
  private pace = 1;
  /** Both shadows are on it now. */
  lined = false;
  current: { planetId: string; age: number } | null = null;
  /** The moon last put down by the player: how long ago, and whether it still needs a hand into the beam. */
  placed = { moon: -1, ago: Infinity, helped: true, shown: true };

  place(moon: number, helped = false) {
    this.placed = { moon, ago: 0, helped, shown: false };
  }

  begin(planetId: string) {
    this.current = { planetId, age: 0 };
  }

  /** Returns true on the frame the moment ends. */
  advance(dt: number): boolean {
    if (!this.current) return false;
    this.current.age += dt;
    if (this.current.age < ECLIPSE_SECONDS) return false;
    this.current = null;
    return true;
  }

  finish() {
    this.current = null;
    this.placed.ago = 0; // the shadows stay a while longer, for anyone who wants a picture
  }

  /** The speed time should run at now, given the one the player chose. */
  slow(speed: number, realDt: number): number {
    const goal = this.current ? CROSSING_PACE : this.lining ? (this.lined ? LINED_PACE : LINING_PACE) : this.lingering ? LINGER_PACE : null;
    if (goal !== null) this.pace = goal;
    this.slowed = damp(this.slowed, goal === null ? 0 : 1, goal === null ? 2 : 9, realDt);
    return speed + (Math.min(speed, this.pace) - speed) * this.slowed;
  }

  reset() {
    this.lining = null;
    this.lingering = false;
    this.slowed = 0;
    this.lined = false;
    this.current = null;
    this.placed = { moon: -1, ago: Infinity, helped: true, shown: true };
  }
}

export const eclipses = new EclipseTracker();
