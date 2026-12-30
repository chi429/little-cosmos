import { MISSIONS } from '../missions/catalog';
import { createProgress, type MissionProgress } from '../missions/missionEngine';
import { BELT_LIMITS, MAX_BELTS, createBelt } from '../simulation/belts';
import { CLOUD_LIMITS, NATURAL_CLOUDS, tidyClouds } from '../simulation/clouds';
import {
  BELT_DISTANCE, LAND_INFO, LIMITS, MAX_MOONS, MAX_NAME, MAX_SHUFFLES, MAX_WORLDS, NATURAL_LAND, TYPE_INFO, createPlanet,
} from '../simulation/planetFactory';
import { GIANTS_WE_KNOW } from '../simulation/giants';
import { tidySky } from '../simulation/skies';
import { REAL } from '../simulation/likeness';
import { MAX_DUST } from '../simulation/pull';
import { BRUSH_LIMITS, MAX_PATH, MAX_POINTS, TOOLS } from '../simulation/sculpt';
import { NOTES_PER_LAP, TUNE_RANGE, VOICES } from '../simulation/music';
import { KINDS, MAX_FAMILIES, createNest, familiesOf } from '../simulation/creatures';
import { MAX_BANDS } from '../simulation/rings';
import { PLAIN_SKY, SKY_TINTS, type NightSky, type SkyTint } from '../simulation/sky';
import { MAX_STARS, STAR_INFO, createStar, heatStar, isDarkSun, resizeStar, type Star, type StarType, type Sun } from '../simulation/stars';
import { STARTER_TYPES, type MissionSnapshot } from '../store/missionStore';
import { SPEEDS, type UniverseSnapshot } from '../store/universeStore';
import type { AsteroidBelt, Clouds, Creature, Dust, GiantLike, LandKind, Landscape, Likeness, MoonLook, Nest, Planet, PlanetType, RingBand, SculptTool, Skies, Stroke, Upbringing, Voice } from '../types/planet';
import { clamp } from '../utils/math';

export const SAVE_FORMAT = 'little-cosmos';
export const SAVE_VERSION = 1;

export interface SaveFile {
  format: typeof SAVE_FORMAT;
  version: typeof SAVE_VERSION;
  savedAt: string;
  /** Simulation seconds since this universe began. */
  clock: number;
  universe: UniverseSnapshot;
  missions: MissionSnapshot;
}

export class SaveError extends Error {}

type Obj = Record<string, unknown>;
const TYPES = Object.keys(TYPE_INFO) as PlanetType[];

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number, [lo, hi]: readonly [number, number]) =>
  typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
const text = (v: unknown, fallback: string, max: number) =>
  typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback;
const strings = (v: unknown) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string'))].slice(0, 100) : [];

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
/** A name to go with something, or nothing at all if it hasn't got one. */
const named = (v: unknown) => (typeof v === 'string' && v.trim() ? { name: v.trim().slice(0, MAX_NAME) } : {});
const moonLooks = (v: unknown): (MoonLook | null)[] =>
  (Array.isArray(v) ? v.slice(0, MAX_MOONS) : []).map((m) =>
    isObj(m) && isHex(m.color) ? { size: num(m.size, 0.16, LIMITS.moonSize), color: m.color, ...named(m.name) } : null);

const bandNames = (v: unknown) => {
  const names = (Array.isArray(v) ? v : []).flatMap((n) => named(n).name ?? []).slice(0, 100);
  return names.length ? { names } : {};
};
const ringBands = (v: unknown): RingBand[] =>
  (Array.isArray(v) ? v.slice(0, MAX_BANDS) : []).flatMap((b) =>
    isObj(b) && (b.color === null || isHex(b.color)) ? [{ color: b.color, size: num(b.size, 0.16, [0.01, 10]), ...bandNames(b.names) }] : []);

const INSTRUMENTS = new Set<unknown>(Object.values(VOICES));
/** All eight notes or none: half a tune would leave a world playing silence. */
const tune = (v: unknown): number[] | null =>
  Array.isArray(v) && v.length === NOTES_PER_LAP && v.every((n) => typeof n === 'number' && Number.isFinite(n))
    ? v.map((n: number) => Math.round(clamp(n, ...TUNE_RANGE))) : null;

/** Strokes that make no sense are left out, and the rest of the land stays as it was shaped. */
const strokes = (v: unknown): { shaped?: Stroke[] } => {
  const shaped: Stroke[] = [];
  let room = MAX_POINTS;
  for (const s of Array.isArray(v) ? v.slice(0, MAX_POINTS) : []) {
    if (!isObj(s) || typeof s.tool !== 'string' || !Object.hasOwn(TOOLS, s.tool) || !Array.isArray(s.path)) continue;
    const path: number[] = [];
    for (let i = 0; i + 2 < Math.min(s.path.length, MAX_PATH * 3) && room > 0; i += 3) {
      const at = s.path.slice(i, i + 3) as unknown[];
      if (!at.every((n): n is number => typeof n === 'number' && Number.isFinite(n))) continue;
      const long = Math.hypot(...at);
      if (long < 0.5 || long > 2) continue; // a direction is always about 1 long
      path.push(...at);
      room--;
    }
    if (path.length) shaped.push({ tool: s.tool as SculptTool, size: num(s.size, 0.24, BRUSH_LIMITS), path });
  }
  return shaped.length ? { shaped } : {};
};

const landscape = (v: unknown): Landscape => {
  if (!isObj(v)) return NATURAL_LAND;
  return {
    kind: typeof v.kind === 'string' && Object.hasOwn(LAND_INFO, v.kind) ? (v.kind as LandKind) : NATURAL_LAND.kind,
    ...(typeof v.like === 'string' && Object.hasOwn(REAL, v.like) && { like: v.like as Likeness }),
    height: num(v.height, NATURAL_LAND.height, LIMITS.landHeight),
    detail: num(v.detail, NATURAL_LAND.detail, LIMITS.landDetail),
    shuffle: Math.round(num(v.shuffle, 0, [0, MAX_SHUFFLES])),
    ...strokes(v.shaped),
  };
};

/** Clouds that make no sense are as they formed, and so are those that nobody has touched. */
const clouds = (v: unknown): { clouds?: Clouds } => {
  if (!isObj(v)) return {};
  const found = tidyClouds({
    stripes: num(v.stripes, NATURAL_CLOUDS.stripes, CLOUD_LIMITS.stripes),
    contrast: num(v.contrast, NATURAL_CLOUDS.contrast, CLOUD_LIMITS.contrast),
    swirl: num(v.swirl, NATURAL_CLOUDS.swirl, CLOUD_LIMITS.swirl),
    storms: num(v.storms, NATURAL_CLOUDS.storms, CLOUD_LIMITS.storms),
    ...(isHex(v.belts) && { belts: v.belts }),
    ...(isHex(v.spots) && { spots: v.spots }),
    shuffle: Math.round(num(v.shuffle, 0, [0, MAX_SHUFFLES])),
    ...(typeof v.like === 'string' && Object.hasOwn(GIANTS_WE_KNOW, v.like) && { like: v.like as GiantLike }),
  });
  return found ? { clouds: found } : {};
};

/** What somebody did with its sky. Whatever makes no sense is left to itself. */
const sky = (v: unknown): { sky?: Skies } => {
  if (!isObj(v)) return {};
  const share = (k: 'clouds' | 'aurora' | 'field') => (typeof v[k] === 'number' && Number.isFinite(v[k]) ? { [k]: clamp(v[k], 0, 1) } : {});
  const found = tidySky({ ...share('clouds'), ...share('aurora'), ...share('field'), ...(v.lines === true && { lines: true }) });
  return found ? { sky: found } : {};
};

/** What a family grew up with. Without all of it, they are as plain as those from before anybody kept note. */
const raised = (v: unknown): Upbringing | undefined => {
  if (!isObj(v) || ![v.size, v.warm, v.air, v.water, v.light].every((x) => typeof x === 'number' && Number.isFinite(x))) return;
  return { size: num(v.size, 1, LIMITS.radius), warm: num(v.warm, 20, [-273, 2000]), air: num(v.air, 0, [0, 1]), water: num(v.water, 0, [0, 1]), light: num(v.light, 0, [-1, 1]) };
};

/** An empty list is kept, as it means that eggs have been laid here before. Nests that make no sense are left out. */
const nests = (v: unknown): { nests?: Nest[] } => {
  if (!Array.isArray(v)) return {};
  const found: Nest[] = [];
  for (const n of v.slice(0, 40)) {
    if (!isObj(n) || typeof n.kind !== 'string' || !Object.hasOwn(KINDS, n.kind) || !Array.isArray(n.place) || n.place.length !== 3) continue;
    if (!n.place.every((x) => typeof x === 'number' && Number.isFinite(x))) continue;
    const [x, y, z] = n.place as [number, number, number];
    const long = Math.hypot(x, y, z);
    const kind = n.kind as Creature;
    if (long < 0.5 || long > 2 || familiesOf(found, kind) >= MAX_FAMILIES) continue;
    found.push(createNest(kind, { x: x / long, y: y / long, z: z / long }, n.stage === 'out' || n.stage === 'home' ? n.stage : 'egg', raised(n.raised)));
  }
  return { nests: found };
};

const isStarType = (v: unknown): v is StarType => typeof v === 'string' && Object.hasOwn(STAR_INFO, v);
function parseSun(s: Obj): Sun {
  const { type, size } = createStar(isStarType(s.type) ? s.type : 'yellow');
  const sun = resizeStar({ type, size }, num(s.size, size, [0, Infinity]));
  // One saved in the dark stays dark.
  return isDarkSun(sun) && s.gas === true ? { ...sun, gas: true } : sun;
}
function parseStar(v: unknown): Star {
  const s = isObj(v) ? v : {};
  // A star nobody can make out keeps nobody company.
  const others = (Array.isArray(s.others) ? s.others : []).filter((o): o is Obj => isObj(o) && isStarType(o.type)).slice(0, MAX_STARS - 1).map(parseSun);
  const sized: Star = { ...parseSun(s), ...(others.length && { others }), ...(others.length && s.vanishing === true && { vanishing: true }) };
  return typeof s.warmth === 'number' && Number.isFinite(s.warmth) ? heatStar(sized, s.warmth) : sized;
}

function parseSky(v: unknown): NightSky {
  const s = isObj(v) ? v : {};
  return { tint: typeof s.tint === 'string' && Object.hasOwn(SKY_TINTS, s.tint) ? (s.tint as SkyTint) : PLAIN_SKY.tint, cloud: bool(s.cloud, false) };
}

function parsePlanet(raw: unknown, index: number): Planet {
  if (!isObj(raw)) throw new SaveError(`World ${index + 1} in this file is unreadable.`);
  if (!TYPES.includes(raw.type as PlanetType))
    throw new SaveError(`World ${index + 1} has a type this version doesn't know.`);
  const d = createPlanet(raw.type as PlanetType);
  const unit = [0, 1] as const;
  const water = num(raw.water, d.water, unit);
  return {
    id: text(raw.id, d.id, 40),
    name: text(raw.name, `World ${index + 1}`, MAX_NAME),
    type: d.type,
    radius: num(raw.radius, d.radius, LIMITS.radius),
    distance: num(raw.distance, d.distance, LIMITS.distance),
    eccentricity: num(raw.eccentricity, d.eccentricity, LIMITS.eccentricity),
    orbitSpeed: num(raw.orbitSpeed, d.orbitSpeed, LIMITS.orbitSpeed),
    rotationSpeed: num(raw.rotationSpeed, d.rotationSpeed, LIMITS.rotationSpeed),
    tilt: typeof raw.tilt === 'number' && Number.isFinite(raw.tilt) ? clamp(raw.tilt, ...LIMITS.tilt) : null,
    flattening: num(raw.flattening, 0, LIMITS.flattening),
    color: isHex(raw.color) ? raw.color : d.color,
    land: landscape(raw.land),
    ...clouds(raw.clouds),
    ...sky(raw.sky),
    atmosphere: num(raw.atmosphere, d.atmosphere, unit),
    airTarget: num(raw.airTarget, 0, unit),
    water,
    waterTarget: num(raw.waterTarget, water, unit),
    ...(isHex(raw.sea) && { sea: raw.sea }),
    rings: bool(raw.rings, d.rings),
    ringBands: ringBands(raw.ringBands),
    moons: Math.round(num(raw.moons, 0, [0, MAX_MOONS])),
    moonLooks: moonLooks(raw.moonLooks),
    voice: INSTRUMENTS.has(raw.voice) ? (raw.voice as Voice) : null,
    tune: tune(raw.tune),
    life: num(raw.life, 0, unit),
    lifeSeeded: bool(raw.lifeSeeded, false),
    lights: num(raw.lights, 0, unit),
    ...nests(raw.nests),
    ...(raw.quiet === true && { quiet: true }),
    ...(raw.flooded === true && { flooded: true }),
    stability: num(raw.stability, 0, unit),
    seed: num(raw.seed, d.seed, [0, 1e6]),
    phase: num(raw.phase, d.phase, [-1e3, 1e3]),
  };
}

/** Belts are scenery, so a damaged one is repaired or dropped rather than refusing the whole save. */
function parseBelts(raw: unknown, taken: Set<string>): AsteroidBelt[] {
  const belts: AsteroidBelt[] = [];
  for (const b of Array.isArray(raw) ? raw : []) {
    if (!isObj(b) || belts.length >= MAX_BELTS) continue;
    const d = createBelt([], belts);
    const id = text(b.id, d.id, 40);
    belts.push({
      id: taken.has(id) ? d.id : id,
      name: text(b.name, d.name, MAX_NAME),
      distance: num(b.distance, d.distance, BELT_DISTANCE),
      width: num(b.width, d.width, BELT_LIMITS.width),
      density: num(b.density, d.density, BELT_LIMITS.density),
      color: isHex(b.color) ? b.color : d.color,
      seed: num(b.seed, d.seed, [0, 1e6]),
    });
    taken.add(belts.at(-1)!.id);
  }
  return belts;
}

/** So is dust: a world in it that can't be read is left out, and the rest of the ring stays. */
function parseDust(raw: unknown): Dust[] {
  const dust: Dust[] = [];
  for (const [i, d] of (Array.isArray(raw) ? raw.slice(-MAX_DUST) : []).entries()) {
    const taken = isObj(d) ? num(d.taken, 0, [0, 1]) : 0;
    if (!isObj(d) || !taken) continue;
    try {
      const world = parsePlanet(d.world, i);
      if (!dust.some((o) => o.world.id === world.id)) dust.push({ world, taken });
    } catch (e) {
      if (!(e instanceof SaveError)) throw e;
    }
  }
  return dust;
}

function parseProgress(raw: unknown, ids: Set<string>): MissionProgress {
  const p = isObj(raw) ? raw : {};
  const missionId = typeof p.missionId === 'string' && Object.hasOwn(MISSIONS, p.missionId) ? p.missionId : 'first-life';
  return {
    ...createProgress(missionId),
    status: (['idle', 'active', 'complete'] as const).find((s) => s === p.status) ?? 'idle',
    planetId: typeof p.planetId === 'string' && ids.has(p.planetId) ? p.planetId : null,
    flags: strings(p.flags),
  };
}

function parseMissions(raw: unknown, ids: Set<string>): MissionSnapshot {
  const m = isObj(raw) ? raw : {};
  const progress = parseProgress(m.progress, ids);
  const shelved = Object.values(isObj(m.shelved) ? m.shelved : {})
    .map((p) => parseProgress(p, ids))
    .filter((p) => p.status === 'active' && p.missionId !== progress.missionId);
  const unlocked = strings(m.unlocked).filter((t): t is PlanetType => TYPES.includes(t as PlanetType));
  return {
    progress,
    shelved: Object.fromEntries(shelved.map((p) => [p.missionId, p])),
    completed: strings(m.completed).filter((id) => Object.hasOwn(MISSIONS, id)),
    unlocked: [...new Set([...STARTER_TYPES, ...unlocked])],
    discoveries: strings(m.discoveries),
  };
}

/** Upgrades from older versions, keyed by the version they upgrade from. */
const MIGRATIONS: Record<number, (raw: Obj) => Obj> = {};

/** Validate untrusted data. Throws SaveError with a player-friendly message. */
export function parseSave(input: unknown): SaveFile {
  if (!isObj(input) || input.format !== SAVE_FORMAT)
    throw new SaveError("This doesn't look like a Little Cosmos save.");
  let raw = input;
  if (typeof raw.version !== 'number') throw new SaveError('This save has no version number.');
  if (raw.version > SAVE_VERSION)
    throw new SaveError('This save was made with a newer version of Little Cosmos.');
  while ((raw.version as number) < SAVE_VERSION) {
    const up = MIGRATIONS[raw.version as number];
    if (!up) throw new SaveError('This save is too old to open.');
    raw = up(raw);
  }
  const u = raw.universe;
  if (!isObj(u) || !Array.isArray(u.planets)) throw new SaveError('This save has no worlds in it.');
  if (u.planets.length > MAX_WORLDS)
    throw new SaveError(`This save has more than ${MAX_WORLDS} worlds.`);
  const planets = u.planets.map(parsePlanet);
  const ids = new Set(planets.map((p) => p.id));
  if (ids.size !== planets.length) throw new SaveError('Two worlds in this save share an id.');

  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    savedAt: text(raw.savedAt, new Date(0).toISOString(), 40),
    clock: num(raw.clock, 0, [0, 1e9]),
    universe: {
      name: text(u.name, 'Unnamed system', 40),
      mode: u.mode === 'free' ? 'free' : 'discovery',
      star: parseStar(u.star),
      sky: parseSky(u.sky),
      planets,
      belts: parseBelts(u.belts, new Set(ids)),
      dust: parseDust(u.dust),
      paused: bool(u.paused, false),
      speed: SPEEDS.find((s) => s === u.speed) ?? 1,
      showOrbits: bool(u.showOrbits, true),
      showHabitableZone: bool(u.showHabitableZone, false),
    },
    missions: parseMissions(raw.missions, ids),
  };
}
