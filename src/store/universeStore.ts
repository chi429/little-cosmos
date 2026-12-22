import { create } from 'zustand';
import { addWater, seedLife, stepEnvironment, thickenAir } from '../simulation/terraforming';
import {
  MAX_PLANETS, convertPlanet, createPlanet, findOpenDistance, findOpenPhase, initialPlanets, suggestName,
} from '../simulation/planetFactory';
import { runtime } from '../simulation/runtime';
import { MAX_BELTS, createBelt } from '../simulation/belts';
import type { AsteroidBelt, GameMode, Planet, PlanetType } from '../types/planet';

export const SPEEDS = [0.25, 1, 3, 8] as const;
export const DEFAULT_NAME = 'The Daydream System';

export interface UniverseState {
  name: string;
  mode: GameMode;
  planets: Planet[];
  belts: AsteroidBelt[];
  selectedId: string | null;
  /** At most one of selectedId and selectedBeltId is set. */
  selectedBeltId: string | null;
  paused: boolean;
  speed: number;
  showOrbits: boolean;
  showHabitableZone: boolean;

  setName: (name: string) => void;
  setMode: (mode: GameMode) => void;
  select: (id: string | null) => void;
  updatePlanet: (id: string, patch: Partial<Omit<Planet, 'id'>>) => void;
  changeType: (id: string, type: PlanetType) => void;
  /** Returns the new world's id, or null when the system is full. */
  addPlanet: (type: PlanetType) => string | null;
  /** Adds a mission's own world, unselected: meeting it is the next step. */
  addWorld: (world: Planet) => string | null;
  removePlanet: (id: string) => void;
  selectBelt: (id: string) => void;
  /** Returns the new belt's id, or null when there is no room for another. */
  addBelt: () => string | null;
  updateBelt: (id: string, patch: Partial<Omit<AsteroidBelt, 'id'>>) => void;
  removeBelt: (id: string) => void;
  addWater: (id: string) => void;
  thickenAir: (id: string) => void;
  seedLife: (id: string) => void;
  tick: (dt: number) => void;
  togglePaused: () => void;
  setSpeed: (speed: number) => void;
  toggleOrbits: () => void;
  toggleHabitableZone: () => void;
  replace: (next: UniverseSnapshot) => void;
}

export type UniverseSnapshot = Pick<
  UniverseState,
  'name' | 'mode' | 'planets' | 'belts' | 'paused' | 'speed' | 'showOrbits' | 'showHabitableZone'
>;

export const initialUniverse = (): UniverseSnapshot => ({
  name: DEFAULT_NAME,
  mode: 'discovery',
  planets: initialPlanets(),
  belts: [],
  paused: false,
  speed: 1,
  showOrbits: true,
  showHabitableZone: false,
});

export const emptyUniverse = (): UniverseSnapshot => ({
  ...initialUniverse(),
  name: 'A Quiet Star',
  mode: 'free',
  planets: [],
});

const mapOne = (planets: Planet[], id: string, fn: (p: Planet) => Planet) =>
  planets.map((p) => (p.id === id ? fn(p) : p));

export const useUniverse = create<UniverseState>()((set, get) => ({
  ...initialUniverse(),
  selectedId: null,
  selectedBeltId: null,

  setName: (name) => set({ name: name.slice(0, 40) }),
  setMode: (mode) => set({ mode }),
  select: (selectedId) => set({ selectedId, selectedBeltId: null }),
  updatePlanet: (id, patch) =>
    set((s) => ({ planets: mapOne(s.planets, id, (p) => ({ ...p, ...patch })) })),
  changeType: (id, type) => set((s) => ({ planets: mapOne(s.planets, id, (p) => convertPlanet(p, type)) })),
  addPlanet: (type) => {
    const { planets } = get();
    if (planets.length >= MAX_PLANETS) return null;
    const planet = createPlanet(type, {
      name: suggestName(planets),
      distance: findOpenDistance(type, planets),
    });
    planet.phase = findOpenPhase(planet, runtime.withPhases(planets));
    set({ planets: [...planets, planet], selectedId: planet.id, selectedBeltId: null });
    return planet.id;
  },
  addWorld: (world) => {
    const { planets } = get();
    if (planets.length >= MAX_PLANETS) return null;
    set({ planets: [...planets, world], selectedId: null, selectedBeltId: null });
    return world.id;
  },
  removePlanet: (id) =>
    set((s) => ({
      planets: s.planets.filter((p) => p.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    })),
  selectBelt: (selectedBeltId) => set({ selectedBeltId, selectedId: null }),
  addBelt: () => {
    const { planets, belts } = get();
    if (belts.length >= MAX_BELTS) return null;
    const belt = createBelt(planets, belts);
    set({ belts: [...belts, belt], selectedBeltId: belt.id, selectedId: null });
    return belt.id;
  },
  updateBelt: (id, patch) => set((s) => ({ belts: s.belts.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
  removeBelt: (id) =>
    set((s) => ({
      belts: s.belts.filter((b) => b.id !== id),
      selectedBeltId: s.selectedBeltId === id ? null : s.selectedBeltId,
    })),
  addWater: (id) => set((s) => ({ planets: mapOne(s.planets, id, addWater) })),
  thickenAir: (id) => set((s) => ({ planets: mapOne(s.planets, id, thickenAir) })),
  seedLife: (id) => set((s) => ({ planets: mapOne(s.planets, id, seedLife) })),
  tick: (dt) => {
    const { planets } = get();
    let changed = false;
    const next = planets.map((p) => {
      const q = stepEnvironment(p, dt);
      if (q !== p) changed = true;
      return q;
    });
    if (changed) set({ planets: next });
  },
  togglePaused: () => set((s) => ({ paused: !s.paused })),
  setSpeed: (speed) => set({ speed, paused: false }),
  toggleOrbits: () => set((s) => ({ showOrbits: !s.showOrbits })),
  toggleHabitableZone: () => set((s) => ({ showHabitableZone: !s.showHabitableZone })),
  replace: (next) => {
    runtime.reset();
    set({ ...next, selectedId: null, selectedBeltId: null });
  },
}));

export const useSelectedPlanet = () =>
  useUniverse((s) => s.planets.find((p) => p.id === s.selectedId) ?? null);
export const useSelectedBelt = () =>
  useUniverse((s) => s.belts.find((b) => b.id === s.selectedBeltId) ?? null);
