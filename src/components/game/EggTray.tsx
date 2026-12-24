import { chooseEgg, eggsFor } from '../../app/wildlife';
import { eggLook } from '../../creatures/looks';
import { KINDS } from '../../simulation/creatures';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useWarmth } from '../../store/universeStore';
import type { Creature, Planet } from '../../types/planet';
import { Button } from '../ui/Button';

const FRECKLES = [[11, 13, 1.6], [19, 10, 1.1], [16, 18, 2], [22, 19, 1.4], [10, 22, 1.2], [18, 25, 1.5]] as const;

export function EggGlyph({ kind, type, color, className }: { kind: Creature; type: Planet['type']; color?: string; className?: string }) {
  const { shell, freckle, glow } = eggLook(kind, type, color);
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path d="M16 3c5.2 0 10 8 10 15a10 10 0 0 1-20 0C6 11 10.8 3 16 3Z" fill={shell} />
      <path d="M16 3c5.2 0 10 8 10 15a10 10 0 0 1-10 10c5-2 6.5-7 6-12.5C21.5 10 19 5 16 3Z" fill="#04060c" opacity="0.22" />
      {FRECKLES.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} fill={freckle} opacity="0.85" />)}
      <ellipse cx="12.5" cy="10.5" rx="1.8" ry="3" fill={glow} opacity="0.55" transform="rotate(24 12.5 10.5)" />
    </svg>
  );
}

/** The egg basket: pick one out, then tap the world where it should go. */
export function EggTray({ planet, className = '', onHere }: { planet: Planet; className?: string; onHere?: () => void }) {
  const held = useUi((s) => s.basket);
  const warmth = useWarmth();
  const discoveries = useMissions((s) => s.discoveries);
  const kinds = eggsFor(planet, warmth, discoveries);
  return (
    <div className={className}>
      <div role="group" aria-label="Egg basket" className={kinds.length > 4 ? 'grid grid-cols-3 gap-1' : 'flex gap-1'}>
        {kinds.map((kind) => (
          <button key={kind} type="button" aria-pressed={held === kind} onClick={() => chooseEgg(kind)}
            className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-2 py-1.5 text-[13px] leading-tight transition-colors ${held === kind ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <EggGlyph kind={kind} type={planet.type} color={planet.color} className={`size-10 transition-transform ${held === kind ? '-rotate-12 scale-110' : ''}`} />
            {KINDS[kind].egg}
          </button>
        ))}
      </div>
      {held && onHere && <Button className="mt-1.5 w-full" onClick={onHere}>Put it here</Button>}
      <p className="mt-1 text-center text-sm text-soft" aria-live="polite">{held ? (onHere ? `Or tap ${KINDS[held].where}.` : `Now tap ${planet.name} ${KINDS[held].where}.`) : 'Pick an egg to put down.'}</p>
    </div>
  );
}
