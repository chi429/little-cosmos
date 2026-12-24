import { carryingStep } from '../../missions/redGiant';
import { fullReach, innerReach, isWide } from '../../simulation/reach';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';

const PARTS = [['near', 'Inner worlds'], ['all', 'Whole system']] as const;

/** Whether some worlds are so far out that seeing all of them leaves the rest too small. */
export function useWideSystem() {
  const real = useUi((s) => s.realSizes);
  const overview = useUi((s) => s.view === 'system' && !s.throwing);
  const carrying = useMissions((s) => s.progress);
  return useUniverse((s) => overview && !carryingStep(s, carrying) && isWide(fullReach(s.planets, s.belts, s.star, real), innerReach(s.planets, s.star, real)));
}

/** Goes between the worlds close to the star and all of them. */
export function ScopeSwitch({ className = '' }: { className?: string }) {
  const scope = useUi((s) => s.scope);
  return (
    <div role="group" aria-label="How much to see" className={`panel settle pointer-events-auto flex p-1 ${className}`}>
      {PARTS.map(([part, label]) => (
        <button key={part} type="button" aria-pressed={scope === part} onClick={() => useUi.getState().setView('system', part)}
          className={`min-h-11 rounded-xl px-3.5 text-sm whitespace-nowrap transition-colors ${scope === part ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
