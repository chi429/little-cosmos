import { create } from 'zustand';
import { addWater, seedLife, stepEnvironment } from '../simulation/terraforming';
import {
  MAX_PLANETS, createNova, createPlanet, findOpenDistance, initialPlanets, suggestName,
} from '../simulation/planetFactory';
import { runtime } from '../simulation/runtime';
import type { GameMode, Planet, PlanetType } from '../types/planet';

export const SPEEDS = [0.25, 1, 3, 8] as const;
export const DEFAULT_NAME = 'The Daydream System';

export interface UniverseState {
  name: string;
  mode: GameMode;
  planets: Planet[];
  selectedId: string | null;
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
  addNova: () => string | null;
  removePlanet: (id: string) => void;
  addWater: (id: string) => void;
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
  'name' | 'mode' | 'planets' | 'paused' | 'speed' | 'showOrbits' | 'showHabitableZone'
>;

export const initialUniverse = (): UniverseSnapshot => ({
  name: DEFAULT_NAME,
  mode: 'discovery',
  planets: initialPlanets(),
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

  setName: (name) => set({ name: name.slice(0, 40) }),
  setMode: (mode) => set({ mode }),
  select: (selectedId) => set({ selectedId }),
  updatePlanet: (id, patch) =>
    set((s) => ({ planets: mapOne(s.planets, id, (p) => ({ ...p, ...patch })) })),
  changeType: (id, type) =>
    set((s) => ({
      planets: mapOne(s.planets, id, (p) => {
        const d = createPlanet(type);
        return {
          ...p, type, color: d.color, atmosphere: d.atmosphere, water: d.water,
          waterTarget: d.waterTarget, life: d.life, lifeSeeded: d.lifeSeeded,
        };
      }),
    })),
  addPlanet: (type) => {
    const { planets } = get();
    if (planets.length >= MAX_PLANETS) return null;
    const planet = createPlanet(type, {
      name: suggestName(planets),
      distance: findOpenDistance(type, planets),
    });
    set({ planets: [...planets, planet], selectedId: planet.id });
    return planet.id;
  },
  addNova: () => {
    const { planets } = get();
    if (planets.length >= MAX_PLANETS) return null;
    const nova = createNova();
    // Left unselected: meeting Nova is the next step of the mission.
    set({ planets: [...planets, nova], selectedId: null });
    return nova.id;
  },
  removePlanet: (id) =>
    set((s) => ({
      planets: s.planets.filter((p) => p.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    })),
  addWater: (id) => set((s) => ({ planets: mapOne(s.planets, id, addWater) })),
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
    set({ ...next, selectedId: null });
  },
}));

export const useSelectedPlanet = () =>
  useUniverse((s) => s.planets.find((p) => p.id === s.selectedId) ?? null);
