import type { LandKind, Landscape, MoonLook, Planet, PlanetType } from '../types/planet';
import { FOREVER, alongLog, clamp, endless, logScale, seeded, uid, type Scale } from '../utils/math';
import { HOME, NEAREST, auToScene, orbitOrientation, pointOnOrbit, solveKepler } from './orbitalPhysics';

export const MAX_PLANETS = 30;
/** Missions may bring a few more than a player can add, so nobody has to delete a world to play one. */
export const MAX_WORLDS = 33;
export const MAX_MOONS = 10;

export const LIMITS = {
  radius: [0.18, 3.6],
  /** From as close in as any real world has been found, to no end at all. */
  distance: [NEAREST, FOREVER],
  eccentricity: [0, 0.6],
  orbitSpeed: [0.25, 3],
  rotationSpeed: [0, 1.2],
  tilt: [0, 180],
  flattening: [0, 0.6],
  landHeight: [0, 2],
  landDetail: [0.5, 2],
  atmosphere: [0, 1],
  water: [0, 1],
  moonSize: [0.03, 0.3],
} as const satisfies Record<string, readonly [number, number]>;

/** Where a star like ours can only just hold on to anything, in AU. Worlds can be sent past it all the same. */
export const EDGE = 100_000;
const DISTANCE_KNOTS = [[NEAREST, 0], [HOME, 0.145], [5, 0.602], [250, 0.846], [EDGE, 1]] as const;
/** The inner worlds, where a small move matters most, get nearly half of a distance slider. */
export const DISTANCE_SCALE = logScale(DISTANCE_KNOTS, 550);
/** The same, growing longer for worlds at the end of it. */
export const distanceScale = endless(DISTANCE_KNOTS, 550, FOREVER);
/** Belts keep clear of the star, where nothing is left of a rock but dust. */
export const BELT_DISTANCE = [HOME, FOREVER] as const;
export const beltScale = endless([[HOME, 0], [5, 0.535], [250, 0.82], [EDGE, 1]], 470, FOREVER);

/** The part of it that A Stable Solar System takes place in, with room for a finger to be exact. */
export const NEAR_SCALE = logScale([[0.5, 0], [3.2, 1]], 150);

/**
 * The part a mission takes place in when a hot star has pushed it a long way out.
 * There, the usual scale would leave a goal too narrow for a finger. Null when the usual one will do.
 */
export function missionScale(warmth: number): Scale | null {
  if (warmth < 3.4) return null;
  const [nearest, furthest] = [warmth * 0.4, Math.min(warmth * 6, LIMITS.distance[1])];
  // Each step has to look different once it is rounded, or the arrow keys would stick.
  return logScale([[nearest, 0], [furthest, 1]], Math.min(150, Math.floor(Math.log(furthest / nearest) / 0.0102)));
}

export const SIZE_SCALE = logScale([[LIMITS.radius[0], 0], [LIMITS.radius[1], 1]], 300);
export const MOON_SCALE = logScale([[LIMITS.moonSize[0], 0], [LIMITS.moonSize[1], 1]], 150);

/**
 * Real radii, in km, for scene radii. Giants are drawn smaller than life, or
 * Jupiter would be eleven times as wide as Earth and hide its neighbours.
 */
const REAL_KM = [
  [0.18, 200], [0.3, 473], [0.42, 1188], [0.62, 2440], [0.72, 3390],
  [1, 6371], [1.35, 24600], [1.8, 58200], [1.95, 69900], [3.6, 140000],
] as const;
export const radiusKm = (radius: number) => alongLog(radius, REAL_KM);
export const sceneRadius = (km: number) => alongLog(km, REAL_KM.map(([r, k]) => [k, r] as const));

interface Familiar { name: string; km: number }
const SMALL_WORLDS: Familiar[] = [
  { name: 'Ceres', km: 473 }, { name: 'Pluto', km: 1188 }, { name: 'our Moon', km: 1737 },
  { name: 'Mercury', km: 2440 }, { name: 'Mars', km: 3390 }, { name: 'Earth', km: 6371 },
];
const GIANT_WORLDS: Familiar[] = [{ name: 'Neptune', km: 24600 }, { name: 'Saturn', km: 58200 }, { name: 'Jupiter', km: 69900 }];
const FAMILIAR = [...SMALL_WORLDS, ...GIANT_WORLDS];
/** Real worlds of the same sort, by radius. */
export const familiarSizes = (type: PlanetType) => (isGiant(type) ? GIANT_WORLDS : SMALL_WORLDS);

/** Puts a radius in terms of worlds the player may know. */
export function compareSize(km: number): string {
  const off = (w: Familiar) => Math.abs(Math.log(w.km / km));
  const nearest = FAMILIAR.reduce((a, b) => (off(b) < off(a) ? b : a));
  if (off(nearest) < 0.09) return `About as big as ${nearest.name}.`;
  const smaller = FAMILIAR.findLast((w) => w.km < km);
  const larger = FAMILIAR.find((w) => w.km > km);
  if (!smaller) return `Smaller than ${larger!.name}.`;
  if (!larger) return `${(km / smaller.km).toFixed(1)} times as wide as ${smaller.name}.`;
  return `Bigger than ${smaller.name}, smaller than ${larger.name}.`;
}

export const TYPE_INFO: Record<PlanetType, { label: string; blurb: string }> = {
  rocky: { label: 'Rocky world', blurb: 'Craters, ridges and room to grow.' },
  ocean: { label: 'Ocean world', blurb: 'Deep water under drifting cloud.' },
  gas: { label: 'Gas giant', blurb: 'Enormous, banded and ringed.' },
  ice: { label: 'Ice world', blurb: 'Pale, quiet and far from the light.' },
  dwarf: { label: 'Dwarf planet', blurb: 'Tiny, with a heart of pale frost.' },
  'hot-jupiter': { label: 'Hot Jupiter', blurb: 'A giant so near its star that it glows.' },
  'super-saturn': { label: 'Super Saturn', blurb: 'Vast rings with lanes for moons.' },
  'ice-giant': { label: 'Ice giant', blurb: 'Blue, windy and tipped on its side.' },
  bloom: { label: 'Bloom world', blurb: 'Lush continents of pink blossom.' },
  aurora: { label: 'Aurora world', blurb: 'Ice and open sea under dancing light.' },
  pearl: { label: 'Pearl giant', blurb: 'A shimmering giant, ringed by lost moons.' },
  lantern: { label: 'Lantern world', blurb: 'Deep blue by day, traced in light by night.' },
  crystal: { label: 'Crystal world', blurb: 'One enormous gem. It rings when touched.' },
  reef: { label: 'Reef world', blurb: 'Warm, bright shallows, full of colour.' },
};

const GIANTS: ReadonlySet<PlanetType> = new Set(['gas', 'hot-jupiter', 'super-saturn', 'ice-giant', 'pearl']);
/** Giants are all weather: no ground to flood, plant or stand on. */
export const isGiant = (type: PlanetType) => GIANTS.has(type);
/** Whether there is land to shape, flood and plant. A crystal is the same all the way through. */
export const hasGround = (type: PlanetType) => !isGiant(type) && type !== 'crystal';

/** Inner edge of every world's rings, in planet radii. */
export const RING_INNER = 1.42;
/** Outer edge of a type's rings, in planet radii. */
export const ringOuter = (type: PlanetType) => (type === 'super-saturn' ? 4.4 : 2.42);
/** How much wider a world's rings are than ordinary ones, for framing it. */
export const ringScale = (p: Pick<Planet, 'type'>) => ringOuter(p.type) / ringOuter('gas');

export const LAND_INFO: Record<LandKind, { label: string; blurb: string }> = {
  natural: { label: 'Natural', blurb: 'The land as it first formed.' },
  mountains: { label: 'Mountains', blurb: 'Long ranges, white at the top where it is cool.' },
  canyons: { label: 'Canyons', blurb: 'High plains split by deep, layered valleys.' },
  craters: { label: 'Craters', blurb: 'Battered by impacts, large and small.' },
  volcanoes: { label: 'Volcanoes', blurb: 'Tall cones with glowing lava at the top.' },
  dunes: { label: 'Dunes', blurb: 'Sand blown into long, curving waves.' },
  islands: { label: 'Islands', blurb: 'Scattered high ground. Add water to see it best.' },
};
export const NATURAL_LAND: Landscape = { kind: 'natural', height: 1, detail: 1, shuffle: 0 };
export const MAX_SHUFFLES = 999;
/** What the land is generated from. Shuffling it leaves the world's tilt, orbit and moons alone. */
export const landSeed = (p: Pick<Planet, 'seed' | 'land'>) => p.seed + p.land.shuffle * 131;

const BASE: Planet = {
  id: '',
  name: '',
  type: 'rocky',
  radius: 0.8,
  distance: 0.8,
  eccentricity: 0.02,
  orbitSpeed: 1,
  rotationSpeed: 0.16,
  tilt: null,
  flattening: 0,
  color: '#a8765a',
  land: NATURAL_LAND,
  atmosphere: 0.1,
  airTarget: 0,
  water: 0,
  waterTarget: 0,
  rings: false,
  ringBands: [],
  moons: 0,
  moonLooks: [],
  voice: null,
  tune: null,
  life: 0,
  lifeSeeded: false,
  lights: 0,
  stability: 0,
  seed: 1,
  phase: 0,
};

const TYPE_DEFAULTS: Record<PlanetType, Partial<Planet>> = {
  crystal: { radius: 0.82, color: '#a98cf0', atmosphere: 0.1, rotationSpeed: 0.09 },
  rocky: { radius: 0.78, color: '#a8765a', atmosphere: 0.12 },
  ocean: { radius: 0.95, color: '#7f9a63', atmosphere: 0.45, water: 0.72, waterTarget: 0.72 },
  gas: { radius: 1.9, color: '#d9b27c', atmosphere: 0.8, rings: true, rotationSpeed: 0.3 },
  ice: { radius: 0.85, color: '#cfe4ea', atmosphere: 0.15, water: 0.3, waterTarget: 0.3 },
  dwarf: { radius: 0.42, color: '#c9a88a', atmosphere: 0.04, eccentricity: 0.16, rotationSpeed: 0.08 },
  'hot-jupiter': { radius: 2.05, color: '#b5523a', atmosphere: 0.85, rotationSpeed: 0.2 },
  'super-saturn': { radius: 1.5, color: '#cfa27a', atmosphere: 0.7, rings: true, moons: 2, rotationSpeed: 0.3 },
  'ice-giant': { radius: 1.35, color: '#4f8fd0', atmosphere: 0.75, rotationSpeed: 0.24 },
  bloom: {
    radius: 0.95,
    color: '#8fa06a',
    atmosphere: 0.5,
    water: 0.55,
    waterTarget: 0.55,
    life: 1,
    lifeSeeded: true,
    stability: 1,
  },
  aurora: {
    radius: 0.92,
    color: '#a9b8a8',
    atmosphere: 0.9,
    water: 0.58,
    waterTarget: 0.58,
    life: 1,
    lifeSeeded: true,
    stability: 1,
  },
  lantern: {
    radius: 0.96,
    color: '#6f7f9c',
    land: { ...NATURAL_LAND, kind: 'islands' },
    atmosphere: 0.5,
    water: 0.72,
    waterTarget: 0.72,
    life: 1,
    lifeSeeded: true,
    lights: 1,
    stability: 1,
  },
  reef: {
    radius: 0.94,
    color: '#e8cfa4',
    land: { ...NATURAL_LAND, kind: 'islands', height: 0.7 },
    atmosphere: 0.5,
    water: 0.8,
    waterTarget: 0.8,
    life: 1,
    lifeSeeded: true,
    lights: 0.25,
    stability: 1,
  },
  pearl: {
    radius: 1.6, color: '#e3d6dc', atmosphere: 0.7, rings: true, moons: 1, rotationSpeed: 0.22,
    ringBands: [{ color: '#e79a92', size: 0.16 }, { color: '#f0d692', size: 0.12 }, { color: '#8fc0e6', size: 0.18 }],
  },
};

/** Where each type arrives. Giants and dwarfs start about as far out as the real ones they are like. */
const TYPE_DISTANCE: Record<PlanetType, number> = {
  // Close enough in to play often.
  crystal: 0.68,
  rocky: 0.85,
  ocean: 1.2,
  bloom: 1.2,
  lantern: 1.2,
  reef: 1.13, // as warm as the sea is where coral grows on Earth
  aurora: 1.55,
  gas: 5.2, // Jupiter
  ice: 3.8,
  'hot-jupiter': 0.45,
  'super-saturn': 9.6, // Saturn
  pearl: 13,
  'ice-giant': 19.2, // Uranus
  dwarf: 39.5, // Pluto
};

/** Types that only make sense in one part of the system. */
const TYPE_RANGE: Partial<Record<PlanetType, readonly [number, number]>> = {
  // Worlds that arrive with oceans or life must start somewhere mild.
  ocean: [1.02, 1.42],
  bloom: [1.02, 1.42],
  lantern: [1.02, 1.42],
  reef: [1.1, 1.3],
  aurora: [1.25, 1.65],
  'hot-jupiter': [0.4, 0.8],
};

export const createPlanet = (type: PlanetType, overrides: Partial<Planet> = {}): Planet => ({
  ...BASE,
  ...TYPE_DEFAULTS[type],
  distance: TYPE_DISTANCE[type],
  id: uid(),
  seed: Math.floor(Math.random() * 9000) + 10,
  phase: Math.random() * Math.PI * 2,
  type,
  ...overrides,
});

/** Turn a world into another type, keeping its orbit, name and moons. */
export function convertPlanet(p: Planet, type: PlanetType): Planet {
  const d = createPlanet(type);
  // Some types are defined by their size or their rings.
  const radius =
    type === 'dwarf' ? Math.min(p.radius, d.radius) : isGiant(type) ? Math.max(p.radius, d.radius) : p.radius;
  return {
    ...p, type, radius, sky: p.sky?.lines ? { lines: true } : undefined, rings: p.rings || type === 'super-saturn' || type === 'pearl',
    ringBands: p.ringBands.length ? p.ringBands : d.ringBands, color: d.color, atmosphere: d.atmosphere,
    airTarget: d.airTarget, water: d.water, waterTarget: d.waterTarget, life: d.life, lifeSeeded: d.lifeSeeded,
    // Lights already burning carry on, as long as there is still somebody to keep them.
    lights: d.life ? Math.max(p.lights, d.lights) : 0,
    land: d.land !== NATURAL_LAND && p.land.kind === 'natural' ? { ...d.land, ...(p.land.shaped && { shaped: p.land.shaped }) } : p.land,
  };
}

const MOON_COLORS = ['#c9c2b8', '#a99b8c', '#b9c4cf', '#cbb090'];

/** How a moon looks: the player's choice, or what its world's seed gave it. */
export const moonLook = (p: Planet, i: number): MoonLook =>
  p.moonLooks[i] ?? {
    size: Math.min(0.34 / p.radius, 0.13 + seeded(p.seed, 40 + i) * 0.09),
    color: MOON_COLORS[Math.floor(seeded(p.seed, 50 + i) * MOON_COLORS.length)]!,
  };

export const MAX_NAME = 24;
/** What a moon is called: the player's name for it, or its place in line. */
export const moonName = (p: Pick<Planet, 'moonLooks'>, i: number) => p.moonLooks[i]?.name?.trim() || `Moon ${i + 1}`;

export const restyleMoon = (p: Planet, i: number, patch: Partial<MoonLook>): Planet['moonLooks'] =>
  Array.from({ length: Math.max(p.moonLooks.length, i + 1) }, (_, k) =>
    k === i ? { ...moonLook(p, i), ...patch } : (p.moonLooks[k] ?? null),
  );

/** Moons share a few orbits, spread around each, so a crowd stays close to its world and never collides. */
export const MOON_LANES = 4;
export const moonLane = (i: number) => i % MOON_LANES;
/** Radius of a moon's orbit, in planet radii. The widest rings have a clear lane at each one. */
export const moonOrbit = (p: Pick<Planet, 'rings'>, i: number) => (p.rings ? 2.75 : 1.85) + moonLane(i) * 0.62;

/**
 * Where a moon belongs, around its world's equator: angle, then distance and height in planet radii.
 * `turn` is how far round it has been moved by hand.
 */
export function moonHome(p: Pick<Planet, 'rings' | 'seed'>, i: number, time: number, turn = 0) {
  const lane = moonLane(i);
  const lap = Math.floor(i / MOON_LANES);
  // Moons in one lane keep pace, a third of a lap apart give or take.
  const apart = lap === 0 ? 0 : (lap * Math.PI * 2) / 3 + (seeded(p.seed, 60 + i) - 0.5) * 0.9;
  const angle = turn + seeded(p.seed, 20 + lane) * 6.28 + apart + (time * 0.62) / Math.pow(1.5 + lane * 0.7, 1.5);
  const incline = (seeded(p.seed, 30 + lane) - 0.5) * 0.35;
  const reach = moonOrbit(p, i);
  return { angle, reach, height: Math.sin(angle) * reach * incline };
}

/** The same place, relative to its world's centre. */
export function moonPosition(p: Pick<Planet, 'rings' | 'seed'>, i: number, time: number) {
  const { angle, reach, height } = moonHome(p, i, time);
  return { x: Math.cos(angle) * reach, y: height, z: Math.sin(angle) * reach };
}

/** The lean and roll a world has until the player tilts it. Giants lean noticeably; ice giants roll on their side. */
const naturalLean = (p: Pick<Planet, 'type' | 'seed'>) => ({
  lean: p.type === 'ice-giant' ? 1.38 : isGiant(p.type) ? 0.42 : 0.12 + seeded(p.seed, 2) * 0.34,
  roll: (seeded(p.seed, 3) - 0.5) * 0.5,
});

/** Axial tilt in degrees, from upright (0) to upside down (180). */
export function tiltDegrees(p: Pick<Planet, 'type' | 'seed' | 'tilt'>): number {
  if (p.tilt !== null) return p.tilt;
  const { lean, roll } = naturalLean(p);
  return (Math.acos(Math.cos(roll) * Math.cos(lean)) * 180) / Math.PI;
}

/** Axial tilt as rotations about x, then z. A chosen tilt keeps the direction the world naturally leans in. */
export function axialTilt(p: Pick<Planet, 'type' | 'seed' | 'tilt'>): { lean: number; roll: number } {
  const natural = naturalLean(p);
  if (p.tilt === null) return natural;
  const x = -Math.sin(natural.roll);
  const z = Math.cos(natural.roll) * Math.sin(natural.lean);
  const flat = Math.hypot(x, z);
  const tilt = (p.tilt * Math.PI) / 180;
  return {
    lean: Math.atan2((Math.sin(tilt) * z) / flat, Math.cos(tilt)),
    roll: -Math.asin((Math.sin(tilt) * x) / flat),
  };
}

const NAMES = [
  'Orrin', 'Vela', 'Tamsin', 'Pell', 'Isolde', 'Bracken', 'Juno', 'Calla', 'Wren', 'Osk',
  'Marlo', 'Sable', 'Fenn', 'Ilya', 'Thistle', 'Roe', 'Quill', 'Ansel', 'Dove', 'Hale',
  'Tarn', 'Isla', 'Rune', 'Clover', 'Umber', 'Sorrel', 'Fable', 'Linden', 'Zephyr', 'Opal',
  'Rook', 'Willa', 'Cobalt', 'Hazel', 'Echo',
];

export function suggestName(existing: readonly Planet[]): string {
  const used = new Set(existing.map((p) => p.name));
  const free = NAMES.filter((n) => !used.has(n));
  return free[Math.floor(Math.random() * free.length)] ?? `World ${existing.length + 1}`;
}

/** The closest in that a world settles by itself: well clear of the star's pull, and further in only for a star that is barely warm. */
export const nearestHome = (warmth: number) => Math.min(HOME, (HOME * warmth) / 0.35);
/** Moves a distance chosen for a yellow star to where another star gives the same warmth. */
const underStar = (au: number, warmth: number) => {
  const there = clamp(au * warmth, nearestHome(warmth), LIMITS.distance[1]);
  return Number(there.toFixed(there < 0.4 ? 3 : 2));
};

/** Pick an orbit near the type's usual home that isn't already crowded. */
export function findOpenDistance(type: PlanetType, existing: readonly Planet[], warmth = 1): number {
  // Worked out as if the star were yellow, so every type lands in the climate that suits it.
  const home = TYPE_DISTANCE[type];
  // Real orbits are spread out in proportion: a gap that is roomy near the star is nothing further out.
  const apart = (a: number, b: number) => Math.abs(Math.log(a / b));
  const gap = (d: number) => Math.min(9, ...existing.map((p) => apart(p.distance / warmth, d)));
  let best = home;
  let bestScore = -Infinity;
  const nearest = nearestHome(warmth) / warmth;
  const furthest = LIMITS.distance[1] / warmth;
  const range = TYPE_RANGE[type] ?? [nearest, home * 4];
  // The dimmest stars leave little room close in and the hottest little far out; always keep a sliver to choose from.
  const lo = Math.max(Math.min(range[0], furthest - 0.25), nearest);
  const hi = Math.min(Math.max(range[1], lo + 0.25), furthest);
  const steps = Math.max(8, Math.ceil(apart(hi, lo) / 0.02));
  for (let i = 0; i <= steps; i++) {
    const d = lo * (hi / lo) ** (i / steps);
    const score = Math.min(gap(d), 0.24) * 4 - apart(d, home) * 0.7;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return underStar(best, warmth);
}

export const createNova = (warmth = 1): Planet =>
  createPlanet('rocky', {
    name: 'Nova',
    radius: 0.92,
    distance: underStar(0.66, warmth),
    color: '#a9684c',
    atmosphere: 0.2,
    seed: 412,
    phase: 0.9,
  });

/** Where on its orbit a new world should appear to be furthest from the others. */
export function findOpenPhase(world: Planet, existing: readonly Planet[]): number {
  const place = (p: Planet, phase: number) =>
    pointOnOrbit(auToScene(p.distance), p.eccentricity, orbitOrientation(p.seed), solveKepler(phase, p.eccentricity));
  const others = existing.map((p) => place(p, p.phase));
  let best = world.phase;
  let bestGap = -1;
  for (let i = 0; i < 24; i++) {
    const phase = (world.phase + (i / 24) * Math.PI * 2) % (Math.PI * 2);
    const at = place(world, phase);
    const gap = Math.min(...others.map((o) => Math.hypot(o.x - at.x, o.z - at.z)));
    if (gap > bestGap) {
      bestGap = gap;
      best = phase;
    }
  }
  return best;
}

/** The ice world of The Frozen Frontier: far out, on a badly stretched orbit. */
export const createEira = (warmth = 1): Planet =>
  createPlanet('ice', {
    name: 'Eira',
    radius: 0.92,
    distance: underStar(4.1, warmth),
    eccentricity: 0.38,
    color: '#bcd8e4',
    atmosphere: 0.08,
    water: 0.58,
    waterTarget: 0.58,
    seed: 655,
    phase: 5.6,
  });

/** The ringless giant of The Ring Maker, and three moons it could do without. */
export const createOona = (warmth = 1): Planet =>
  createPlanet('gas', {
    name: 'Oona',
    radius: 1.6,
    distance: underStar(5.6, warmth),
    color: '#b7a6d8',
    rings: false,
    moons: 3,
    moonLooks: [{ size: 0.17, color: '#e79a86' }, { size: 0.2, color: '#ecd08a' }, { size: 0.18, color: '#7fb8e4' }],
    seed: 303,
    phase: 1.9,
  });

/** The water world of Ocean of Life: mild and shallow, with land enough to become islands. */
export const createNaia = (warmth = 1): Planet =>
  createPlanet('ocean', {
    name: 'Naia',
    radius: 0.96,
    distance: underStar(1.12, warmth),
    color: '#93a06c',
    water: 0.42,
    waterTarget: 0.42,
    stability: 1,
    seed: 471,
    phase: 4.2,
  });

/** The desert world of A World with Two Moons. Its sand is pale and its tilt slight, so moon shadows fall on it clearly. */
export const createMira = (warmth = 1): Planet =>
  createPlanet('rocky', {
    name: 'Mira',
    radius: 1,
    distance: underStar(1.9, warmth),
    color: '#dcbf95',
    atmosphere: 0.24,
    land: { ...NATURAL_LAND, kind: 'dunes', height: 0.24 },
    tilt: 9,
    moons: 1,
    moonLooks: [{ size: 0.2, color: '#e6a48c' }, { size: 0.16, color: '#b9cfe0' }],
    seed: 862,
    phase: 2.6,
  });

/** A small sea world with its lamps lit, for The Red Giant when nobody else is alive to be looked after. */
export const createKiri = (warmth = 1): Planet =>
  createPlanet('ocean', {
    name: 'Kiri',
    radius: 0.94,
    distance: underStar(1.2, warmth),
    color: '#8f9f63',
    water: 0.55,
    waterTarget: 0.55,
    life: 1,
    lifeSeeded: true,
    lights: 0.6,
    stability: 1,
    seed: 529,
    phase: 1.1,
  });

/** A green world a little too cold for its one egg to hatch, and for the herd that is waiting for it. */
export const createTansy = (warmth = 1): Planet =>
  createPlanet('ocean', {
    name: 'Tansy',
    radius: 1.02,
    distance: underStar(1.42, warmth),
    color: '#8a9a5e',
    water: 0.5,
    waterTarget: 0.5,
    life: 1,
    lifeSeeded: true,
    lights: 0.3,
    stability: 1,
    seed: 733,
    phase: 2.3,
  });

/** A golden giant that nobody has ever had a reason to visit. Its rings go right across the sky for anybody who is down there. */
export const createAria = (warmth = 1): Planet =>
  createPlanet('gas', {
    name: 'Aria',
    radius: 2.1,
    distance: underStar(4.6, warmth),
    color: '#dfae78',
    rings: true,
    moons: 2,
    seed: 418,
    phase: 0.7,
  });

/** Bare rock under hardly any air, where nobody ever goes. Whatever falls on it gets all the way down. */
export const createCinder = (warmth = 1, planets: readonly Planet[] = []): Planet =>
  createPlanet('rocky', {
    name: 'Cinder',
    radius: 0.8,
    distance: findOpenDistance('rocky', planets, warmth),
    color: '#82766e',
    atmosphere: 0.05,
    airTarget: 0.05,
    land: { kind: 'natural', height: 1.45, detail: 1, shuffle: 0 },
    seed: 571,
    phase: 3.4,
  });

/** A small, still sea world of The Vanishing Star, where nobody lives. Its giant keeps it mild from further off than Saturn is from our Sun. */
export const createVesper = (): Planet =>
  createPlanet('ocean', {
    id: 'vesper', name: 'Vesper', radius: 0.92, distance: 11, eccentricity: 0, orbitSpeed: 2, color: '#9a9484', atmosphere: 0.45,
    land: { kind: 'islands', height: 0.8, detail: 1, shuffle: 0 }, water: 0.78, waterTarget: 0.78, seed: 316, phase: 0.6,
  });
/** A bare rock no bigger than a moon, for The Vanishing Star to be given. */
export const createCrumb = (): Planet =>
  createPlanet('rocky', {
    id: 'crumb', name: 'Crumb', radius: 0.32, distance: 6.4, eccentricity: 0, orbitSpeed: 2, color: '#9b8672', atmosphere: 0, moons: 0,
    land: { kind: 'craters', height: 1.2, detail: 1, shuffle: 0 }, seed: 733, phase: 2.9,
  });

/** The three worlds of A Stable Solar System, from the star outwards. */
export const TRIO = ['pip', 'lyra', 'bo'] as const;
/** What two laps to one means for distance. */
const STEP_OUT = 2 ** (2 / 3);
/**
 * Close to the star whatever its warmth, so that laps are short enough to hear.
 * Each starts well away from where it belongs. They go where the three orbits
 * they will end up on have the most room.
 */
export function createTrio(planets: readonly Planet[]): Planet[] {
  const others = planets.filter((p) => !TRIO.includes(p.id as never)).map((p) => p.distance);
  const room = (base: number) =>
    Math.min(0.3, ...[base, base * STEP_OUT, base * STEP_OUT ** 2].flatMap((d) => others.map((o) => Math.abs(o - d))));
  const bases = Array.from({ length: 13 }, (_, i) => 0.56 + i * 0.02);
  const base = bases.reduce((a, b) => (room(b) > room(a) + 1e-6 ? b : a));
  const au = (d: number) => Math.round(d * 100) / 100;
  return [
    createPlanet('rocky', { id: 'pip', name: 'Pip', radius: 0.5, distance: au(base), eccentricity: 0, color: '#e2745a', atmosphere: 0.1, seed: 144, phase: 0.4 }),
    createPlanet('ocean', { id: 'lyra', name: 'Lyra', radius: 0.7, distance: au(base * STEP_OUT * 0.84), eccentricity: 0, color: '#7fae9c', seed: 367, phase: 2.7 }),
    createPlanet('gas', { id: 'bo', name: 'Bo', radius: 1.2, distance: au(base * STEP_OUT ** 2 * 1.2), eccentricity: 0, color: '#e6b566', rings: false, seed: 58, phase: 4.6 }),
  ];
}

export const initialPlanets = (): Planet[] => [
  createPlanet('rocky', {
    id: 'ember', name: 'Ember', radius: 0.62, distance: 0.46, eccentricity: 0.06,
    color: '#c2602f', atmosphere: 0.08, rotationSpeed: 0.12, seed: 77, phase: 2.2,
  }),
  createPlanet('ocean', {
    id: 'maris', name: 'Maris', radius: 0.98, distance: 1.22, eccentricity: 0.03,
    color: '#8a9a5e', moons: 1, stability: 1, seed: 238, phase: 0.75,
  }),
  createPlanet('gas', {
    id: 'solace', name: 'Solace', radius: 1.95, distance: 2.45, eccentricity: 0.05,
    color: '#dcb57e', moons: 2, seed: 19, phase: 5.35,
  }),
  createPlanet('ice', {
    id: 'lumi', name: 'Lumi', radius: 0.84, distance: 3.75, eccentricity: 0.09,
    color: '#cfe6ee', seed: 91, phase: 3.4,
  }),
];
