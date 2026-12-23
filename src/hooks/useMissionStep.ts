import { useMemo } from 'react';
import { MISSIONS } from '../missions/catalog';
import { asOf, currentStepIndex } from '../missions/missionEngine';
import { useMissions } from '../store/missionStore';
import { useUniverse, useWarmth } from '../store/universeStore';

/** The active mission, seen from the interface. */
export function useMissionStep() {
  const progress = useMissions((s) => s.progress);
  const planets = useUniverse((s) => s.planets);
  const selectedId = useUniverse((s) => s.selectedId);
  const mode = useUniverse((s) => s.mode);
  const warmth = useWarmth();
  const star = useUniverse((s) => s.star);
  return useMemo(() => {
    const def = MISSIONS[progress.missionId]!;
    const ctx = { planets, selectedId, progress, warmth, star };
    const index = currentStepIndex(def, ctx);
    const step = def.steps[index];
    const worldId = step?.about ?? progress.planetId;
    const active = mode === 'discovery' && progress.status === 'active';
    return {
      def, index, step, status: progress.status, planetId: worldId,
      objective: step && asOf(step.objective, ctx),
      action: step && asOf(step.action, ctx),
      hint: step?.hint(ctx) ?? '',
      fraction: step?.progress?.(ctx),
      highlight: active ? (step?.highlight ?? null) : null,
      target: active ? step?.target?.(ctx) : undefined,
      partner: active ? step?.partner : undefined,
      world: planets.find((p) => p.id === worldId) ?? null,
    };
  }, [progress, planets, selectedId, mode, warmth, star]);
}
