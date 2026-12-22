import { create } from 'zustand';
import { ACHIEVEMENTS, MISSIONS } from '../missions/catalog';
import { firstLife } from '../missions/firstLife';
import {
  createProgress, evaluateMission, type MissionProgress,
} from '../missions/missionEngine';
import type { Planet, PlanetType } from '../types/planet';

export const STARTER_TYPES: PlanetType[] = ['rocky', 'ocean', 'gas', 'ice'];

export interface MissionSnapshot {
  progress: MissionProgress;
  completed: string[];
  unlocked: PlanetType[];
  discoveries: string[];
}

interface MissionState extends MissionSnapshot {
  begin: () => void;
  restart: () => void;
  assignPlanet: (id: string) => void;
  /** Re-check conditions. Returns what was newly earned. */
  evaluate: (planets: readonly Planet[], selectedId: string | null, inMission: boolean) => {
    completedMission: string | null;
    achievements: string[];
  };
  replace: (next: MissionSnapshot) => void;
}

export const initialMissions = (): MissionSnapshot => ({
  progress: createProgress(firstLife.id),
  completed: [],
  unlocked: [...STARTER_TYPES],
  discoveries: [],
});

export const useMissions = create<MissionState>()((set, get) => ({
  ...initialMissions(),
  begin: () => set((s) => ({ progress: { ...s.progress, status: 'active' } })),
  restart: () => set((s) => ({ progress: { ...createProgress(s.progress.missionId), status: 'active' } })),
  assignPlanet: (planetId) => set((s) => ({ progress: { ...s.progress, planetId } })),
  evaluate: (planets, selectedId, inMission) => {
    const s = get();
    const def = MISSIONS[s.progress.missionId];
    let completedMission: string | null = null;
    const patch: Partial<MissionSnapshot> = {};

    if (def && inMission) {
      const progress = evaluateMission(def, { planets, selectedId, progress: s.progress });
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
      (a) => !s.discoveries.includes(a.id) && a.test(planets),
    ).map((a) => a.id);
    if (achievements.length)
      patch.discoveries = [...(patch.discoveries ?? s.discoveries), ...achievements];
    if (Object.keys(patch).length) set(patch);
    return { completedMission, achievements };
  },
  replace: (next) => set({ ...next }),
}));
