import { create } from 'zustand';
import { ageing } from '../simulation/ageing';
import { carrier } from '../simulation/carrying';
import { habitableZone } from '../simulation/habitability';
import { addWater, remembering, seedLife, stepEnvironment, thickenAir } from '../simulation/terraforming';
import {
  LIMITS, MAX_PLANETS, MAX_WORLDS, convertPlanet, createPlanet, findOpenDistance, findOpenPhase, initialPlanets, suggestName,
} from '../simulation/planetFactory';
import { moonMotion } from '../simulation/moons';
import { shatterMoon } from '../simulation/rings';
import { runtime } from '../simulation/runtime';
import { MAX_BELTS, createBelt } from '../simulation/belts';
import { HOME } from '../simulation/orbitalPhysics';
import { PLAIN_SKY, type NightSky } from '../simulation/sky';
import { DEFAULT_STAR, orbitRoom, placingWarmth, starWarmth, sunsOf, type Star, type Sun } from '../simulation/stars';
import { thrown } from '../simulation/comets';
import { eclipses } from '../simulation/eclipse';
import { ringing } from '../simulation/crystal';
import { firstLights } from '../simulation/firstLights';
import { hatching } from '../simulation/hatching';
import { herds } from '../simulation/herds';
import { falling } from '../simulation/falling';
import { rising } from '../simulation/rising';
import { songs } from '../simulation/songs';
import { stones } from '../simulation/stones';
import { stroll } from '../simulation/stroll';
import { loom } from '../simulation/harmony';
import { hearts } from '../simulation/hearts';
import { kindling } from '../simulation/kindling';
import { orbitMusic } from '../simulation/music';
import { seaGlow } from '../simulation/seaGlow';
import { visitors } from '../simulation/visitors';
import { wrecks } from '../simulation/wreck';
import { dustOf, grips, madeWhole, pullLimit, pullWorlds, type Pulled } from '../simulation/pull';
import type { AsteroidBelt, Dust, GameMode, Nest, Planet, PlanetType } from '../types/planet';
import { clamp } from '../utils/math';

export const SPEEDS = [0.25, 1, 3, 8] as const;
export const DEFAULT_NAME = 'The Daydream System';

export interface UniverseState {
  name: string;
  mode: GameMode;
  star: Star;
  sky: NightSky;
  planets: Planet[];
  belts: AsteroidBelt[];
  /** What the star has pulled out of worlds that came too close, oldest first. It hangs round the star in a ring. */
  dust: Dust[];
  selectedId: string | null;
  /** At most one of a planet, a belt and the star is selected. */
  selectedBeltId: string | null;
  starSelected: boolean;
  /** Which of the stars that is, or that stands for them all when sizes are compared: 0 for the first. */
  starIndex: number;
  paused: boolean;
  speed: number;
  showOrbits: boolean;
  showHabitableZone: boolean;

  setName: (name: string) => void;
  setMode: (mode: GameMode) => void;
  select: (id: string | null) => void;
  selectStar: (index?: number) => void;
  setStar: (star: Star) => void;
  setSky: (sky: Partial<NightSky>) => void;
  /** Makes every orbit this many times as wide. */
  widenOrbits: (by: number) => void;
  updatePlanet: (id: string, patch: Partial<Omit<Planet, 'id'>>) => void;
  changeType: (id: string, type: PlanetType) => void;
  /** Returns the new world's id, or null when the system is full. */
  addPlanet: (type: PlanetType) => string | null;
  /** Adds a mission's own worlds, unselected: meeting them is the next step. Any that are here already go back to where they started. */
  addWorlds: (worlds: Planet[]) => boolean;
  removePlanet: (id: string) => void;
  selectBelt: (id: string) => void;
  /** Returns the new belt's id, or null when there is no room for another. */
  addBelt: () => string | null;
  updateBelt: (id: string, patch: Partial<Omit<AsteroidBelt, 'id'>>) => void;
  removeBelt: (id: string) => void;
  addWater: (id: string) => void;
  thickenAir: (id: string) => void;
  seedLife: (id: string) => void;
  /** Changes how far along one of a world's eggs is. */
  setNest: (id: string, nest: number, stage: Nest['stage']) => void;
  /** Turns one of a world's moons into rings. */
  shatterMoon: (id: string, moon: number) => void;
  tick: (dt: number) => void;
  /** Lets the star pull at whatever is too close to it. Says which worlds that caught or finished, if any. */
  pull: (dt: number) => Pick<Pulled, 'caught' | 'lost'> | null;
  /** Gives a world back what the star took. One that is gone comes back at a safe distance, if there is room. */
  gatherDust: (id: string) => boolean;
  /** Clears the ring of dust. Worlds that went into it can't be brought back after that. */
  sweepDust: () => void;
  togglePaused: () => void;
  setSpeed: (speed: number) => void;
  toggleOrbits: () => void;
  toggleHabitableZone: () => void;
  replace: (next: UniverseSnapshot) => void;
}

export type UniverseSnapshot = Pick<
  UniverseState,
  'name' | 'mode' | 'star' | 'sky' | 'planets' | 'belts' | 'dust' | 'paused' | 'speed' | 'showOrbits' | 'showHabitableZone'
>;

export const initialUniverse = (): UniverseSnapshot => ({
  name: DEFAULT_NAME,
  mode: 'discovery',
  star: DEFAULT_STAR,
  sky: PLAIN_SKY,
  planets: initialPlanets(),
  belts: [],
  dust: [],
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

const NOTHING = { selectedId: null, selectedBeltId: null, starSelected: false, starIndex: 0 };
const warmthOf = (s: Pick<UniverseState, 'star'>) => starWarmth(s.star);
/** Where to put a world that has just arrived, or come back. */
const placingOf = (s: Pick<UniverseState, 'star'>) => placingWarmth(s.star);

const mapOne = (planets: Planet[], id: string, fn: (p: Planet) => Planet) =>
  planets.map((p) => (p.id === id ? fn(p) : p));

export const useUniverse = create<UniverseState>()((set, get) => ({
  ...initialUniverse(),
  ...NOTHING,

  setName: (name) => set({ name: name.slice(0, 40) }),
  setMode: (mode) => set({ mode }),
  select: (selectedId) => set({ ...NOTHING, selectedId }),
  selectStar: (starIndex = 0) => set({ ...NOTHING, starSelected: true, starIndex }),
  setStar: (star) => set((s) => ({ star, starIndex: Math.min(s.starIndex, sunsOf(star).length - 1) })),
  setSky: (sky) => set((s) => ({ sky: { ...s.sky, ...sky } })),
  widenOrbits: (by) => {
    // Nothing is ever carried in to where the star would pull it apart.
    const wider = <T extends { distance: number }>(o: T): T => ({ ...o, distance: Number(clamp(o.distance * by, Math.min(o.distance, HOME), LIMITS.distance[1]).toPrecision(4)) });
    set((s) => ({ planets: s.planets.map(wider), belts: s.belts.map(wider) }));
  },
  updatePlanet: (id, patch) =>
    set((s) => ({ planets: mapOne(s.planets, id, (p) => remembering(p, { ...p, ...patch })) })),
  changeType: (id, type) => set((s) => ({ planets: mapOne(s.planets, id, (p) => remembering(p, convertPlanet(p, type))) })),
  addPlanet: (type) => {
    const { planets } = get();
    if (planets.length >= MAX_PLANETS) return null;
    const planet = createPlanet(type, {
      name: suggestName(planets),
      distance: findOpenDistance(type, planets, placingOf(get())),
    });
    planet.phase = findOpenPhase(planet, runtime.withPhases(planets));
    set({ ...NOTHING, planets: [...planets, planet], selectedId: planet.id });
    return planet.id;
  },
  addWorlds: (worlds) => {
    const { planets } = get();
    const next = [...planets.map((p) => worlds.find((w) => w.id === p.id) ?? p), ...worlds.filter((w) => !planets.some((p) => p.id === w.id))];
    if (next.length > MAX_WORLDS) return false;
    // They arrive whole, so there is nothing of theirs left to give back.
    set((s) => ({ ...NOTHING, planets: next, dust: s.dust.filter((d) => !worlds.some((w) => w.id === d.world.id)) }));
    return true;
  },
  removePlanet: (id) => {
    firstLights.forget(id);
    set((s) => ({
      planets: s.planets.filter((p) => p.id !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    }));
  },
  selectBelt: (selectedBeltId) => set({ ...NOTHING, selectedBeltId }),
  addBelt: () => {
    const { planets, belts, star } = get();
    if (belts.length >= MAX_BELTS) return null;
    const belt = createBelt(planets, belts, orbitRoom(star));
    set({ ...NOTHING, belts: [...belts, belt], selectedBeltId: belt.id });
    return belt.id;
  },
  updateBelt: (id, patch) => set((s) => ({ belts: s.belts.map((b) => (b.id === id ? { ...b, ...patch } : b)) })),
  removeBelt: (id) =>
    set((s) => ({
      belts: s.belts.filter((b) => b.id !== id),
      selectedBeltId: s.selectedBeltId === id ? null : s.selectedBeltId,
    })),
  addWater: (id) => set((s) => ({ planets: mapOne(s.planets, id, (p) => addWater(p, warmthOf(s))) })),
  thickenAir: (id) => set((s) => ({ planets: mapOne(s.planets, id, (p) => thickenAir(p, warmthOf(s))) })),
  seedLife: (id) => set((s) => ({ planets: mapOne(s.planets, id, (p) => seedLife(p, warmthOf(s))) })),
  setNest: (id, nest, stage) =>
    set((s) => ({ planets: mapOne(s.planets, id, (p) => ({ ...p, nests: p.nests?.map((n, i) => (i === nest ? { ...n, stage } : n)) })) })),
  shatterMoon: (id, moon) => set((s) => ({ planets: mapOne(s.planets, id, (p) => shatterMoon(p, moon)) })),
  tick: (dt) => {
    const { planets } = get();
    const warmth = warmthOf(get());
    let changed = false;
    const next = planets.map((p) => {
      const q = stepEnvironment(p, dt, warmth);
      if (q !== p) changed = true;
      return q;
    });
    if (changed) set({ planets: next });
  },
  pull: (dt) => {
    const { planets, dust, selectedId } = get();
    const pulled = pullWorlds(planets, dust, dt);
    if (!pulled) return null;
    const { caught, lost } = pulled;
    for (const p of lost) firstLights.forget(p.id);
    set({ planets: pulled.planets, dust: pulled.dust, selectedId: lost.some((p) => p.id === selectedId) ? null : selectedId });
    return { caught, lost };
  },
  gatherDust: (id) => {
    const { planets, dust } = get();
    const had = dustOf(dust, id);
    if (!had) return false;
    const rest = dust.filter((d) => d !== had);
    const now = planets.find((p) => p.id === id);
    if (now) {
      const whole = madeWhole(had, now);
      if (whole.distance < pullLimit(whole)) whole.distance = findOpenDistance(whole.type, planets, placingOf(get()));
      set({ dust: rest, planets: mapOne(planets, id, () => whole) });
      return true;
    }
    if (planets.length >= MAX_PLANETS) return false;
    const back = { ...had.world, distance: findOpenDistance(had.world.type, planets, placingOf(get())) };
    back.phase = findOpenPhase(back, runtime.withPhases(planets));
    set({ ...NOTHING, dust: rest, planets: [...planets, back], selectedId: id });
    return true;
  },
  sweepDust: () => set({ dust: [] }),
  togglePaused: () => set((s) => ({ paused: !s.paused })),
  setSpeed: (speed) => set({ speed, paused: false }),
  toggleOrbits: () => set((s) => ({ showOrbits: !s.showOrbits })),
  toggleHabitableZone: () => set((s) => ({ showHabitableZone: !s.showHabitableZone })),
  replace: (next) => {
    runtime.reset();
    moonMotion.reset();
    wrecks.reset();
    firstLights.reset();
    hatching.reset();
    rising.reset();
    falling.reset();
    songs.reset();
    herds.leave();
    stroll.leave();
    stones.reset();
    seaGlow.reset();
    eclipses.reset();
    visitors.reset();
    thrown.reset();
    hearts.reset();
    ageing.reset();
    kindling.reset();
    carrier.reset();
    loom.clear();
    orbitMusic.reset();
    ringing.reset();
    grips.reset();
    set({ ...next, ...NOTHING });
  },
}));

export const useSelectedPlanet = () =>
  useUniverse((s) => s.planets.find((p) => p.id === s.selectedId) ?? null);
export const useSelectedBelt = () =>
  useUniverse((s) => s.belts.find((b) => b.id === s.selectedBeltId) ?? null);
/** The star being looked at, or the first of them. */
export const chosenSun = (s: Pick<UniverseState, 'star' | 'starIndex'>): Sun => sunsOf(s.star)[s.starIndex] ?? s.star;
/** How far the star's heat reaches compared with a yellow star's; climate rules need it. */
export const useWarmth = () => useUniverse(warmthOf);
export const currentWarmth = () => warmthOf(useUniverse.getState());
/** The same, but as if round a star like our Sun where nothing shines at all. For putting worlds somewhere sensible. */
export const currentPlacing = () => placingOf(useUniverse.getState());
/** The warm zone as the scene shows it. It depends on a world's air, so it is the zone for the one being looked at. */
export const zoneOf = (s: Pick<UniverseState, 'star' | 'planets' | 'selectedId'>) =>
  habitableZone(s.planets.find((p) => p.id === s.selectedId)?.atmosphere, warmthOf(s));
