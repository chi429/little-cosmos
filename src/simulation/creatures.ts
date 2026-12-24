/**
 * Who can live where, and where eggs are laid. Nobody here ever dies, goes
 * hungry or is hunted. When a world stops being mild they curl up in their
 * eggs and sleep until somebody makes it mild again.
 */
import type { Creature, Nest, Planet } from '../types/planet';
import { clamp } from '../utils/math';
import { apart, dot, level, towards, turn, unit, walk, type Point } from '../utils/sphere';
import { FIRST_LIGHT, MAX_WATER_FOR_LIGHTS, supportsLife } from './terraforming';
import { distanceForTemperature, surfaceTemperature } from './habitability';
import type { Ground, Spot } from './ground';
import { explore } from './ways';

export interface Kind {
  /** What a family of them is called. */
  family: string;
  /** One egg, by name. */
  egg: string;
  /** Where it can be put down. */
  where: string;
  /** How many there are in a family, with the little one. */
  many: number;
  /** Height or length of a grown one, in world radii for each unit it is drawn at. */
  size: number;
  /** Radians a second at an easy pace. */
  pace: number;
}
export const KINDS: Record<Creature, Kind> = {
  grazer: { family: 'herd', egg: 'Herd egg', where: 'on grass', many: 8, size: 0.03, pace: 0.013 },
  whale: { family: 'pod', egg: 'Whale egg', where: 'in the sea', many: 3, size: 0.045, pace: 0.026 },
  flyer: { family: 'flock', egg: 'Bird egg', where: 'on land', many: 7, size: 0.013, pace: 0.034 },
};
export const CREATURES = Object.keys(KINDS) as Creature[];
/** As many families of one kind as a world has room for. */
export const MAX_FAMILIES = 4;

/** An egg has to be at least this warm to hatch. */
export const EGG_WARM_C = 10;
export const isWarm = (p: Planet, warmth: number) => supportsLife(p, warmth) && surfaceTemperature(p, warmth) >= EGG_WARM_C;
/** How near or far a world can be for its eggs to hatch, with a little to spare. */
export const hatchingRange = (atmosphere: number, warmth: number) =>
  [distanceForTemperature(32, atmosphere, warmth), distanceForTemperature(EGG_WARM_C + 1, atmosphere, warmth)] as const;

/** Whether this is a place where they can walk, swim or fly. */
export const livesOn = (kind: Creature, { above, icy }: Spot) =>
  kind === 'flyer' || (!icy && (kind === 'whale' ? above < -0.02 : above > 0.01 && above < 0.2));
/** Whether an egg can lie here. Whale eggs float. */
export const canLay = (kind: Creature, { above, icy }: Spot) => !icy && (kind === 'whale' ? above < -0.012 : above > 0.004 && above < 0.2);

/** Life has settled everywhere, its lights have had their moment, and nobody has laid any eggs yet. */
export const isExpecting = (p: Planet, warmth: number) =>
  !p.nests && p.life >= 1 && (p.lights >= FIRST_LIGHT || p.water > MAX_WATER_FOR_LIGHTS) && supportsLife(p, warmth);

export const placeOf = (n: Nest): Point => unit({ x: n.place[0], y: n.place[1], z: n.place[2] });
export const createNest = (kind: Creature, at: Point, stage: Nest['stage'] = 'egg'): Nest => ({ kind, place: [at.x, at.y, at.z].map((v) => Number(v.toFixed(4))) as [number, number, number], stage });
export const familiesOf = (nests: readonly Nest[], kind: Creature) => nests.filter((n) => n.kind === kind).length;

const LAPS = [0, 1, 2, 3, 4, 5, 6, 7];
/** How much of the ground around a place suits them, 0–1. */
const room = (ground: Ground, at: Point, kind: Creature, reach: number) => {
  const north = level({ x: 0, y: 1, z: 0 }, at);
  let good = 0;
  for (const far of [0.5, 1]) for (const i of LAPS) if (livesOn(kind, ground(walk(at, turn(north, at, (i * Math.PI) / 4), reach * far).at))) good++;
  return good / (LAPS.length * 2);
};

const ROWS = 72;
/** Highest and lowest places worth going to; nearer the poles the ice is never far off. */
const STEEPEST = 0.8;
/** Eggs are laid at least this far apart, so that each is found by itself. */
const SPREAD = 0.24;

function* places(): Generator<Point> {
  for (let r = 0; r < ROWS; r++) {
    const y = ((r + 0.5) / ROWS) * 2 - 1;
    if (Math.abs(y) > STEEPEST) continue;
    const flat = Math.sqrt(1 - y * y);
    const columns = Math.round(ROWS * 2 * flat);
    for (let c = 0; c < columns; c++) {
      const a = ((c + 0.5) / columns) * Math.PI * 2;
      yield { x: Math.cos(a) * flat, y, z: Math.sin(a) * flat };
    }
  }
}

/** How far a first little one has to go to find its herd, in radians, wherever there is land enough. */
const JOURNEY = 0.28;

/**
 * Lays a world's first eggs, one for each kind that can live there, along the
 * shore nearest to where the player is looking (`view`, from its centre).
 */
export function layEggs(ground: Ground, view: Point, kinds: readonly Creature[] = CREATURES): Nest[] {
  const shore: (Point & Spot)[] = [];
  const inland: typeof shore = [];
  const shallows: typeof shore = [];
  for (const p of places()) {
    const spot = ground(p);
    if (spot.icy) continue;
    if (spot.above > 0.006) (spot.above < 0.045 ? shore : inland).push({ ...p, ...spot });
    else if (spot.above < -0.016 && spot.above > -0.075) shallows.push({ ...p, ...spot });
  }
  const laid: Nest[] = [];
  for (const kind of kinds) {
    const pool = kind === 'whale' ? shallows : shore.length ? shore : inland;
    const near = pool.filter((p) => laid.every((n) => apart(placeOf(n), p) > SPREAD))
      .sort((a, b) => dot(b, view) - b.cloud * 0.3 - (dot(a, view) - a.cloud * 0.3));
    // Looking round every last place would take too long, and the nearest are the ones that matter.
    const likely = near.slice(0, 900).filter((_, n) => n % 7 === 0)
      .map((p) => { const space = room(ground, p, kind, 0.2); return { p, space, score: space * 1.4 + dot(p, view) }; })
      .filter(({ space }) => space > 0.3).sort((a, b) => b.score - a.score);
    // Following somebody home is only a journey if home is some way off.
    const best = (kind === 'grazer' && likely.filter((_, n) => n % 3 === 0).slice(0, 10).find(({ p }) => apart(p, findHome(ground, p, kind)) > JOURNEY)?.p) || likely[0]?.p;
    if (best) laid.push(createNest(kind, best));
  }
  return laid;
}

/** The nearest place to put this egg down, or null if there is nowhere within reach of a finger. */
export function settleEgg(ground: Ground, at: Point, kind: Creature, reach = 0.12): Point | null {
  const north = level({ x: 0, y: 1, z: 0 }, at);
  for (let far = 0; far <= reach; far += 0.012)
    for (let i = 0; i < (far ? 14 : 1); i++) {
      const p = walk(at, turn(north, at, (i * Math.PI) / 7 + far * 40), far).at;
      if (canLay(kind, ground(p))) return p;
    }
  return null;
}

/** How far a little one likes its walk home to be, in radians. */
const WALK = 0.36;

/**
 * The way a little one takes to its family: to somewhere over the horizon with
 * room for them all, round whatever is in between. The last step of it is home.
 * On a small island it is a short one, and may be no way at all.
 */
export function wayHome(ground: Ground, place: Point, kind: Creature): Point[] {
  const all = explore(ground, place, (spot) => livesOn(kind, spot));
  let best = all[0]!;
  let most = -Infinity;
  // The first look is at how far it is, and only then at how much room there is.
  const likely = all.filter(({ at, far }, i) => i && (all.length < 60 || i % 5 === 0) && far < 0.62 && Math.abs(at.y) < STEEPEST)
    .map((r) => ({ r, score: Math.min(apart(place, r.at), 0.3) * 4 - Math.abs(r.far - WALK) * 1.4 }))
    .sort((a, b) => b.score - a.score).slice(0, 90);
  for (const { r, score } of likely) {
    const total = score + room(ground, r.at, kind, 0.1) * 1.2 + (kind === 'flyer' && ground(r.at).above > 0 ? 0.6 : 0);
    if (total > most) { most = total; best = r; }
  }
  return best.way();
}
export const findHome = (ground: Ground, place: Point, kind: Creature): Point => wayHome(ground, place, kind).at(-1) ?? place;

/** Whether there is nothing in the way between two places, going straight there. */
export function clearWay(ground: Ground, from: Point, to: Point, kind: Creature): boolean {
  const heading = towards(from, to);
  const far = apart(from, to);
  for (let d = 0.011; d < far; d += 0.011) if (!livesOn(kind, ground(walk(from, heading, d).at))) return false;
  return true;
}

/** Any place at all where they could live, nearest first. The sea may have risen since they moved in. */
export function findRefuge(ground: Ground, near: Point, kind: Creature): Point {
  let best = near;
  let most = -Infinity;
  for (const p of places()) {
    const score = dot(p, near);
    if (score > most && livesOn(kind, ground(p))) { most = score; best = p; }
  }
  return unit(best);
}

/** How the ways of a family differ from one world to the next, but never for the same egg. */
export const seedOf = (n: Nest) => clamp(Math.abs(Math.sin(n.place[0] * 127.1 + n.place[1] * 311.7 + n.place[2] * 74.7) * 43758.5453) % 1, 0, 1);
