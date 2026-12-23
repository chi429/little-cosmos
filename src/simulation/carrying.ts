/**
 * Living worlds that have to follow the warm zone when it moves. Each can be dragged there, or sent.
 * The climate holds its breath meanwhile, so nobody has to hurry and nothing is lost.
 */
import type { Planet } from '../types/planet';
import { clamp } from '../utils/math';
import { habitableZone, isTemperate, surfaceTemperature } from './habitability';
import { auToScene, phaseStep } from './orbitalPhysics';
import { LIMITS, hasGround } from './planetFactory';
import type { Body } from './runtime';

const TAU = Math.PI * 2;
const shortest = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Worlds with something living on them, those with the most to lose first. */
export const living = (planets: readonly Planet[]) =>
  planets.filter((p) => p.lifeSeeded && p.life > 0 && hasGround(p.type)).sort((a, b) => b.lights - a.lights || b.life - a.life);

export const isMild = (p: Planet, warmth: number) => isTemperate(surfaceTemperature(p, warmth));
/** The living worlds that the warm zone has left behind. */
export const stranded = (planets: readonly Planet[], warmth: number) => living(planets).filter((p) => !isMild(p, warmth));

/** A mild distance for any world, however thick its air, as a share of the star's warmth. */
const SHARED = 1.2;
/** Closer together than this, in scene units, and worlds side by side would touch. */
const ROOMY = 5;
/** So little room that everyone has to share one orbit, spread out around it. */
export const isSnug = (warmth: number) => {
  const { inner, outer } = habitableZone(undefined, warmth);
  return auToScene(outer) - auToScene(inner) < ROOMY;
};

/** Whether a world is in the warm zone, or no further from it than this, in scene units. */
export const nearZone = (p: Planet, warmth: number, room: number, slack: number) => {
  const { inner, outer } = habitableZone(p.atmosphere, warmth);
  const at = auToScene(p.distance, room);
  return at > auToScene(inner, room) - slack && at < auToScene(outer, room) + slack;
};

/** Where a world would be mild, a little way in from either edge. */
const shelter = (p: Planet, warmth: number) => {
  const { inner, outer } = habitableZone(p.atmosphere, warmth);
  return [inner * 1.05, outer * 0.95] as const;
};

export interface Place {
  distance: number;
  /** How much further round it has to go to have room, in radians. */
  turn: number;
}

/** Somewhere mild for a world, as near as can be to where it was let go. Left out, it goes where there is most room. */
export function findShelter(p: Planet, planets: readonly Planet[], warmth: number, angleOf: (id: string) => number, near?: number): Place {
  const round = (au: number) => Number(clamp(au, ...LIMITS.distance).toPrecision(4));
  if (isSnug(warmth)) {
    const distance = round(SHARED * warmth);
    const taken = living(planets).filter((o) => o.id !== p.id && isMild(o, warmth)).map((o) => shortest(angleOf(o.id))).sort((a, b) => a - b);
    if (!taken.length) return { distance, turn: 0 };
    // In the middle of the widest gap.
    let widest = { at: 0, gap: -1 };
    taken.forEach((a, i) => {
      const gap = i + 1 < taken.length ? taken[i + 1]! - a : taken[0]! + TAU - a;
      if (gap > widest.gap + 1e-3) widest = { at: a + gap / 2, gap };
    });
    return { distance, turn: shortest(widest.at - angleOf(p.id)) };
  }
  const [least, most] = shelter(p, warmth);
  if (near !== undefined) return { distance: round(clamp(near, least, most)), turn: 0 };
  const others = planets.filter((o) => o.id !== p.id).map((o) => auToScene(o.distance));
  let best = { distance: (least + most) / 2, room: -1 };
  for (let i = 0; i <= 20; i++) {
    const distance = least * (most / least) ** (i / 20);
    const room = Math.min(ROOMY, ...others.map((o) => Math.abs(o - auToScene(distance))));
    if (room > best.room + 1e-6) best = { distance, room };
  }
  return { distance: round(best.distance), turn: 0 };
}

class Carrier {
  /** The world being dragged, and where to, in the scene. */
  held: { id: string; x: number; z: number } | null = null;
  /** How much further round each world on its way still has to go. */
  private readonly turning = new Map<string, number>();
  private readonly travelling = new Map<string, number>();
  /** How far round each of them goes in this frame, in radians. */
  readonly led = new Map<string, number>();

  send(id: string, turn: number) {
    this.turning.set(id, turn);
    this.travelling.set(id, 0);
  }

  /** Works out this frame's step for every world that is being moved. */
  advance(planets: readonly Planet[], bodies: ReadonlyMap<string, Pick<Body, 'orbit'>>, dt: number, real: number) {
    this.led.clear();
    if (!this.held && !this.travelling.size) return;
    for (const p of planets) {
      const { held } = this;
      const b = bodies.get(p.id);
      if (held?.id === p.id && b) {
        const away = shortest(Math.atan2(held.z, held.x) - Math.atan2(b.orbit.z, b.orbit.x));
        this.led.set(p.id, away * (1 - Math.exp(-20 * real)));
        continue;
      }
      const left = this.turning.get(p.id);
      if (left === undefined) continue;
      const step = left * (1 - Math.exp(-3.4 * real));
      this.turning.set(p.id, left - step);
      this.led.set(p.id, step + phaseStep(dt, p));
    }
    for (const [id, age] of this.travelling) {
      if (age + real > 2.4) { this.travelling.delete(id); this.turning.delete(id); } else this.travelling.set(id, age + real);
    }
  }

  /** How far round a world is, or will be once it has arrived. */
  heading(id: string, bodies: ReadonlyMap<string, Pick<Body, 'orbit'>>) {
    const b = bodies.get(id);
    return b ? Math.atan2(b.orbit.z, b.orbit.x) + (this.turning.get(id) ?? 0) : 0;
  }

  /** How quickly a world closes on its orbit: right behind a finger, and unhurried when it was sent. */
  pace(id: string) {
    return this.held?.id === id ? 20 : this.travelling.has(id) ? 3 : 5;
  }

  /** Nothing is being moved, and everything sent has arrived. */
  get still() {
    return !this.held && !this.travelling.size;
  }

  reset() {
    this.held = null;
    this.turning.clear();
    this.travelling.clear();
    this.led.clear();
  }
}
export const carrier = new Carrier();
