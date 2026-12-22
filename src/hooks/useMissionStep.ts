import { useMemo } from 'react';
import { MISSIONS } from '../missions/catalog';
import { currentStepIndex } from '../missions/missionEngine';
import { useMissions } from '../store/missionStore';
import { useUniverse } from '../store/universeStore';

/** The active mission, seen from the interface. */
export function useMissionStep() {
  const progress = useMissions((s) => s.progress);
  const planets = useUniverse((s) => s.planets);
  const selectedId = useUniverse((s) => s.selectedId);
  const mode = useUniverse((s) => s.mode);
  return useMemo(() => {
    const def = MISSIONS[progress.missionId]!;
    const ctx = { planets, selectedId, progress };
    const index = currentStepIndex(def, ctx);
    const step = def.steps[index];
    const active = mode === 'discovery' && progress.status === 'active';
    return {
      def, index, step, status: progress.status, planetId: progress.planetId,
      hint: step?.hint(ctx) ?? '',
      fraction: step?.progress?.(ctx),
      highlight: active ? (step?.highlight ?? null) : null,
      target: active ? step?.target : undefined,
      world: planets.find((p) => p.id === progress.planetId) ?? null,
    };
  }, [progress, planets, selectedId, mode]);
}
