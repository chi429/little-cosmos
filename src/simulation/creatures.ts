/**
 * Who can live where, and where eggs are laid. Nobody here ever dies, goes
 * hungry or is hunted. When a world stops being mild they curl up in their
 * eggs and sleep until somebody makes it mild again.
 */
import type { Creature, Nest, Planet, PlanetType, Upbringing } from '../types/planet';
import { clamp } from '../utils/math';
import { apart, dot, level, towards, turn, unit, walk, type Point } from '../utils/sphere';
import { FIRST_LIGHT, MAX_WATER_FOR_LIGHTS, supportsLife } from './terraforming';
import { LIFE_MAX_C, LIFE_MIN_C, MIN_WATER_FOR_LIFE, distanceForTemperature, surfaceTemperature } from './habitability';
import type { Ground, Spot } from './ground';
import { natureOf, unlike } from './nature';
import { hasGround, isGiant } from './planetFactory';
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
  ray: { family: 'shoal', egg: 'Ray egg', where: 'in the sea', many: 6, size: 0.021, pace: 0.024 },
  petal: { family: 'flutter', egg: 'Petal egg', where: 'on land', many: 9, size: 0.0115, pace: 0.021 },
  firefly: { family: 'sparkle', egg: 'Lamp egg', where: 'on land', many: 26, size: 0.0042, pace: 0.012 },
  beetle: { family: 'chime', egg: 'Glass egg', where: 'on the crystal', many: 7, size: 0.03, pace: 0.02 },
  skywhale: { family: 'choir', egg: 'Sky egg', where: 'in the clouds', many: 3, size: 0.085, pace: 0.03 },
};
export const CREATURES = Object.keys(KINDS) as Creature[];
/** As many families of one kind as a world has room for. */
export const MAX_FAMILIES = 6;

/** Whether a kind can be on a world like this at all, whatever the weather. If not, its eggs wait out of sight until the world is changed back. */
export const belongs = (kind: Creature, type: PlanetType) =>
  kind === 'skywhale' ? isGiant(type) : kind === 'beetle' ? type === 'crystal' : hasGround(type);
/** Everybody who comes to live on a world like this by themselves, once it is ready for them. */
export const dwellers = (type: PlanetType): readonly Creature[] =>
  isGiant(type) ? ['skywhale'] : type === 'crystal' ? ['beetle']
    : ['grazer', 'whale', type === 'bloom' ? 'petal' : type === 'lantern' ? 'firefly' : 'flyer', ...(type === 'reef' ? ['ray'] as const : [])];
/** Those who are at home on one sort of world only, and come there however many others have already. */
const PARTICULAR: ReadonlySet<Creature> = new Set(['ray', 'petal', 'firefly', 'beetle', 'skywhale']);

/** A sea under the ice. A moon keeps it from freezing right through: its pull kneads the world, which warms it from inside. */
export const hasHiddenSea = (p: Planet, warmth: number) =>
  hasGround(p.type) && p.moons > 0 && p.water >= MIN_WATER_FOR_LIFE && surfaceTemperature(p, warmth) < LIFE_MIN_C;
/** Whether a kind can be up and about here. If not, they are curled up in their eggs, asleep. */
export const thrives = (kind: Creature, p: Planet, warmth: number) => {
  if (!belongs(kind, p.type)) return false;
  if (kind === 'skywhale' || kind === 'beetle') return true;
  if (kind !== 'ray') return supportsLife(p, warmth);
  const t = surfaceTemperature(p, warmth);
  return hasHiddenSea(p, warmth) || (p.water >= MIN_WATER_FOR_LIFE && t >= LIFE_MIN_C && t <= LIFE_MAX_C);
};

/** An egg has to be at least this warm to hatch, unless it was laid somewhere colder. */
export const EGG_WARM_C = 10;
/** Those laid in the cold are made for it, and hatch as long as it gets no colder than they are used to. */
export const hatchesAt = (raised: Upbringing | undefined) => (raised ? clamp(raised.warm - 2, LIFE_MIN_C, EGG_WARM_C) : EGG_WARM_C);
/** Whether an egg would hatch here. */
export const isWarm = (p: Planet, warmth: number, { kind = 'grazer', raised }: Partial<Nest> = {}) =>
  thrives(kind, p, warmth) && (kind === 'ray' || kind === 'beetle' || kind === 'skywhale' || surfaceTemperature(p, warmth) >= hatchesAt(raised));
/** How near or far a world can be for its eggs to hatch, with a little to spare. */
export const hatchingRange = (atmosphere: number, warmth: number) =>
  [distanceForTemperature(32, atmosphere, warmth), distanceForTemperature(EGG_WARM_C + 1, atmosphere, warmth)] as const;

/** Swimmers keep out of coral gardens as thick as this. */
const THICKET = 0.3;
/** Whether this is a place where they can walk, swim or fly. Rays go under the ice as well as beside it. */
export const livesOn = (kind: Creature, { above, icy, coral = 0 }: Spot) => {
  if (kind === 'grazer' || kind === 'petal' || kind === 'firefly') return !icy && above > 0.01 && above < 0.2;
  if (kind === 'whale') return !icy && above < -0.02 && coral < THICKET;
  return kind !== 'ray' || (above < -0.018 && coral < THICKET);
};
/** Whether an egg can lie here. Those of whales float, and so do those of rays, under the ice if there is any. */
export const canLay = (kind: Creature, { above, icy, coral = 0 }: Spot) => {
  if (kind === 'beetle' || kind === 'skywhale') return true;
  if (kind === 'ray' || kind === 'whale') return above < -0.012 && coral < THICKET && (kind === 'ray' || !icy);
  return !icy && above > 0.004 && above < 0.2;
};

/** What some of them wait for before they show themselves. */
export interface Signs {
  /** Somebody has followed the song of The Deep Sky. */
  song: boolean;
  /** Somebody has rung enough of this crystal to be heard inside. */
  rung: boolean;
}
/** Whoever is about to lay their first eggs here. Life has to have settled everywhere, and its lights to have had their moment. */
export function expected(p: Planet, warmth: number, signs: Signs = { song: false, rung: false }): Creature[] {
  const isNew = (kind: Creature) => !p.nests?.some((n) => n.kind === kind);
  if (!hasGround(p.type)) return (p.type === 'crystal' ? signs.rung : signs.song) ? dwellers(p.type).filter(isNew) : [];
  if (isNew('ray') && hasHiddenSea(p, warmth)) return ['ray'];
  const settled = p.life >= 1 && (p.lights >= FIRST_LIGHT || p.water > MAX_WATER_FOR_LIGHTS) && supportsLife(p, warmth);
  // The first time, everybody comes at once.
  return settled ? dwellers(p.type).filter((kind) => !p.nests || (PARTICULAR.has(kind) && isNew(kind))) : [];
}

/** How much a world has to have changed from what every family is used to before one of them lays another egg. */
const CHANGED = 0.34;
/** Who would lay again, now that the world is different: a family whose next little one would be somebody new. */
export function layingAgain(p: Planet, warmth: number, now: Upbringing): Nest | undefined {
  const nests = p.nests ?? [];
  for (const kind of CREATURES) {
    const kin = nests.filter((n) => n.kind === kind);
    if (!kin.length || kin.length >= MAX_FAMILIES || kin.some((n) => n.stage !== 'home') || !thrives(kind, p, warmth)) continue;
    const next = natureOf(kind, now);
    const far = (n: Nest) => unlike(natureOf(kind, n.raised), next);
    const closest = kin.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (far(closest) >= CHANGED) return closest;
  }
}

export const placeOf = (n: Nest): Point => unit({ x: n.place[0], y: n.place[1], z: n.place[2] });
export const createNest = (kind: Creature, at: Point, stage: Nest['stage'] = 'egg', raised?: Upbringing): Nest =>
  ({ kind, place: [at.x, at.y, at.z].map((v) => Number(v.toFixed(4))) as [number, number, number], stage, ...(raised && { raised }) });
export const familiesOf = (nests: readonly Nest[], kind: Creature) => nests.filter((n) => n.kind === kind).length;

const LAPS = [0, 1, 2, 3, 4, 5, 6, 7];
/** How much of the ground around a place suits them, 0–1. */
const room = (ground: Ground, at: Point, kind: Creature, reach: number) => {
  const north = level({ x: 0, y: 1, z: 0 }, at);
  let good = 0;
  for (const far of [0.5, 1]) for (const i of LAPS) if (livesOn(kind, ground(walk(at, turn(north, at, (i * Math.PI) / 4), reach * far).at))) good++;
  return good / (LAPS.length * 2);
};

/** Whether swimmers can get out into open water from here, rather than being shut in by land or coral. */
const opensOut = (ground: Ground, at: Point, kind: Creature) =>
  (kind !== 'whale' && kind !== 'ray') || explore(ground, at, (spot) => livesOn(kind, spot)).some(({ far }) => far > 0.45);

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
 * `others` are there already, and `raised` is what the world is like today.
 */
export function layEggs(ground: Ground, view: Point, kinds: readonly Creature[] = dwellers('rocky'), others: readonly Nest[] = [], raised?: Upbringing): Nest[] {
  const all: (Point & Spot)[] = [];
  for (const p of places()) all.push({ ...p, ...ground(p) });
  const shore = all.filter((s) => !s.icy && s.above > 0.006 && s.above < 0.045);
  const suited = (kind: Creature) => {
    if (kind === 'beetle' || kind === 'skywhale') return all;
    if (kind === 'ray') return all.filter((s) => s.above < -0.022 && s.above > -0.1 && canLay(kind, s));
    if (kind === 'whale') return all.filter((s) => s.above < -0.016 && s.above > -0.075 && canLay(kind, s));
    return shore.length ? shore : all.filter((s) => !s.icy && s.above >= 0.045);
  };
  const laid: Nest[] = [];
  for (const kind of kinds) {
    const near = suited(kind).filter((p) => [...others, ...laid].every((n) => apart(placeOf(n), p) > SPREAD))
      .sort((a, b) => dot(b, view) - b.cloud * 0.3 - (dot(a, view) - a.cloud * 0.3));
    // Looking round every last place would take too long, and the nearest are the ones that matter.
    const likely = near.slice(0, 900).filter((_, n) => n % 7 === 0)
      .map((p) => { const space = room(ground, p, kind, 0.2); return { p, space, score: space * 1.4 + dot(p, view) }; })
      .filter(({ space }) => space > 0.3).sort((a, b) => b.score - a.score);
    // Following somebody home is only a journey if home is some way off.
    const good = kind === 'grazer' ? (p: Point) => apart(p, findHome(ground, p, kind)) > JOURNEY : (p: Point) => opensOut(ground, p, kind);
    const best = likely.filter((_, n) => n % 3 === 0).slice(0, 10).find(({ p }) => good(p))?.p ?? likely[0]?.p;
    if (best) laid.push(createNest(kind, best, 'egg', raised));
  }
  return laid;
}

/** Somewhere close to its family for another egg, but not so close to anybody else's that they could be mixed up. */
export function layNear(ground: Ground, home: Point, kind: Creature, others: readonly Nest[]): Point | null {
  const north = level({ x: 0, y: 1, z: 0 }, home);
  for (const space of [0.4, 0])
    for (let far = 0.1; far < 0.5; far += 0.03)
      for (let i = 0; i < 16; i++) {
        const p = walk(home, turn(north, home, (i * Math.PI) / 8 + far * 30), far).at;
        if (canLay(kind, ground(p)) && others.every((n) => apart(placeOf(n), p) > 0.09) && room(ground, p, kind, 0.1) >= space && (!space || opensOut(ground, p, kind))) return p;
      }
  return null;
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
  // The first look is at how far it is, and only then at how much room there is. Birds could live over the sea, but would rather come home to land.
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
