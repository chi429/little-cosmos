import type { Planet, PlanetType } from '../types/planet';
import { uid } from '../utils/math';
import { auToScene, orbitOrientation, pointOnOrbit, solveKepler } from './orbitalPhysics';

export const MAX_PLANETS = 12;
export const MAX_MOONS = 3;

export const LIMITS = {
  radius: [0.45, 2.4],
  distance: [0.4, 4.6],
  eccentricity: [0, 0.6],
  orbitSpeed: [0.25, 3],
  rotationSpeed: [0, 1.2],
  atmosphere: [0, 1],
  water: [0, 1],
} as const satisfies Record<string, readonly [number, number]>;

export const TYPE_INFO: Record<PlanetType, { label: string; blurb: string }> = {
  rocky: { label: 'Rocky world', blurb: 'Craters, ridges and room to grow.' },
  ocean: { label: 'Ocean world', blurb: 'Deep water under drifting cloud.' },
  gas: { label: 'Gas giant', blurb: 'Enormous, banded and ringed.' },
  ice: { label: 'Ice world', blurb: 'Pale, quiet and far from the light.' },
  bloom: { label: 'Bloom world', blurb: 'Lush continents of pink blossom.' },
  aurora: { label: 'Aurora world', blurb: 'Ice and open sea under dancing light.' },
};

const BASE: Planet = {
  id: '',
  name: '',
  type: 'rocky',
  radius: 0.8,
  distance: 0.8,
  eccentricity: 0.02,
  orbitSpeed: 1,
  rotationSpeed: 0.16,
  color: '#a8765a',
  atmosphere: 0.1,
  airTarget: 0,
  water: 0,
  waterTarget: 0,
  rings: false,
  moons: 0,
  life: 0,
  lifeSeeded: false,
  stability: 0,
  seed: 1,
  phase: 0,
};

const TYPE_DEFAULTS: Record<PlanetType, Partial<Planet>> = {
  rocky: { radius: 0.78, color: '#a8765a', atmosphere: 0.12 },
  ocean: { radius: 0.95, color: '#7f9a63', atmosphere: 0.45, water: 0.72, waterTarget: 0.72 },
  gas: { radius: 1.9, color: '#d9b27c', atmosphere: 0.8, rings: true, rotationSpeed: 0.3 },
  ice: { radius: 0.85, color: '#cfe4ea', atmosphere: 0.15, water: 0.3, waterTarget: 0.3 },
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
};

const TYPE_DISTANCE: Record<PlanetType, number> = {
  rocky: 0.85,
  ocean: 1.2,
  bloom: 1.2,
  aurora: 1.55,
  gas: 2.7,
  ice: 3.8,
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

const NAMES = [
  'Orrin', 'Vela', 'Tamsin', 'Pell', 'Isolde', 'Bracken', 'Juno', 'Calla', 'Wren', 'Osk',
  'Marlo', 'Sable', 'Fenn', 'Ilya', 'Thistle', 'Roe', 'Quill', 'Ansel', 'Dove', 'Hale',
];

export function suggestName(existing: readonly Planet[]): string {
  const used = new Set(existing.map((p) => p.name));
  const free = NAMES.filter((n) => !used.has(n));
  return free[Math.floor(Math.random() * free.length)] ?? `World ${existing.length + 1}`;
}

/** Pick an orbit near the type's usual home that isn't already crowded. */
export function findOpenDistance(type: PlanetType, existing: readonly Planet[]): number {
  const home = TYPE_DISTANCE[type];
  const gap = (d: number) => Math.min(9, ...existing.map((p) => Math.abs(p.distance - d)));
  let best = home;
  let bestScore = -Infinity;
  // Worlds that arrive with oceans or life must start somewhere mild.
  const [lo, hi] =
    type === 'ocean' || type === 'bloom' ? [1.02, 1.42] : type === 'aurora' ? [1.25, 1.65] : LIMITS.distance;
  for (let d = lo; d <= hi; d += 0.05) {
    const score = Math.min(gap(d), 0.35) * 3 - Math.abs(d - home) * 0.6;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return Math.round(best * 100) / 100;
}

export const createNova = (): Planet =>
  createPlanet('rocky', {
    name: 'Nova',
    radius: 0.92,
    distance: 0.66,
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
export const createEira = (): Planet =>
  createPlanet('ice', {
    name: 'Eira',
    radius: 0.92,
    distance: 4.1,
    eccentricity: 0.38,
    color: '#bcd8e4',
    atmosphere: 0.08,
    water: 0.58,
    waterTarget: 0.58,
    seed: 655,
    phase: 5.6,
  });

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
