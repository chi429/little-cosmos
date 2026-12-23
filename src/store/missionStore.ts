import { create } from 'zustand';
import { ACHIEVEMENTS, MISSIONS } from '../missions/catalog';
import { firstLife } from '../missions/firstLife';
import {
  createProgress, evaluateMission, type MissionProgress,
} from '../missions/missionEngine';
import { DEFAULT_STAR, type Star } from '../simulation/stars';
import type { Planet, PlanetType } from '../types/planet';

export const STARTER_TYPES: PlanetType[] = [
  'rocky', 'ocean', 'gas', 'ice', 'dwarf', 'hot-jupiter', 'super-saturn', 'ice-giant',
];

export interface MissionSnapshot {
  progress: MissionProgress;
  /** Missions set aside half-way, so switching never loses a player's place. */
  shelved: Record<string, MissionProgress>;
  completed: string[];
  unlocked: PlanetType[];
  discoveries: string[];
}

interface MissionState extends MissionSnapshot {
  /** Begin a mission, pick it up again, or replay it. */
  start: (missionId: string) => void;
  assignPlanet: (id: string) => void;
  /** Remember something the player did that leaves no trace on the universe. */
  mark: (flag: string) => void;
  /** Something the player has seen happen, for the list of discoveries. */
  discover: (id: string) => void;
  /** Re-check conditions. Returns what was newly earned. */
  evaluate: (planets: readonly Planet[], selectedId: string | null, inMission: boolean, warmth?: number, star?: Star) => {
    completedMission: string | null;
    achievements: string[];
  };
  replace: (next: MissionSnapshot) => void;
}

export const initialMissions = (): MissionSnapshot => ({
  progress: createProgress(firstLife.id),
  shelved: {},
  completed: [],
  unlocked: [...STARTER_TYPES],
  discoveries: [],
});

export const useMissions = create<MissionState>()((set, get) => ({
  ...initialMissions(),
  start: (id) =>
    set((s) => {
      const active = s.progress.status === 'active';
      if (active && s.progress.missionId === id) return s;
      const { [id]: resumed, ...shelved } = s.shelved;
      if (active) shelved[s.progress.missionId] = s.progress;
      return { shelved, progress: resumed ?? { ...createProgress(id), status: 'active' } };
    }),
  assignPlanet: (planetId) => set((s) => ({ progress: { ...s.progress, planetId } })),
  mark: (flag) =>
    set((s) => (s.progress.flags.includes(flag) ? s : { progress: { ...s.progress, flags: [...s.progress.flags, flag] } })),
  discover: (id) => set((s) => (s.discoveries.includes(id) ? s : { discoveries: [...s.discoveries, id] })),
  evaluate: (planets, selectedId, inMission, warmth = 1, star = DEFAULT_STAR) => {
    const s = get();
    const def = MISSIONS[s.progress.missionId];
    let completedMission: string | null = null;
    const patch: Partial<MissionSnapshot> = {};

    if (def && inMission) {
      const progress = evaluateMission(def, { planets, selectedId, progress: s.progress, warmth, star });
      if (progress !== s.progress) {
        patch.progress = progress;
        if (progress.status === 'complete') {
          completedMission = def.id;
          patch.completed = [...new Set([...s.completed, def.id])];
          patch.unlocked = [...new Set([...s.unlocked, ...def.rewards.unlocks])];
          patch.discoveries = [...new Set([...s.discoveries, def.rewards.discovery])];
        }
      }
    }
    const achievements = ACHIEVEMENTS.filter(
      (a) => !s.discoveries.includes(a.id) && a.test?.(planets),
    ).map((a) => a.id);
    if (achievements.length)
      patch.discoveries = [...(patch.discoveries ?? s.discoveries), ...achievements];
    if (Object.keys(patch).length) set(patch);
    return { completedMission, achievements };
  },
  replace: (next) => set({ ...next }),
}));
