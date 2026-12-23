import { Undo2 } from 'lucide-react';
import { toggleSizes } from '../../app/actions';
import { STAR_ID, sizeFact } from '../../simulation/sizes';
import { useUniverse } from '../../store/universeStore';
import { Button } from '../ui/Button';

/** Says what the line-up shows, with a way back that is always in reach. */
export function SizesBanner({ className = '' }: { className?: string }) {
  const planets = useUniverse((s) => s.planets);
  const star = useUniverse((s) => s.star);
  const chosen = useUniverse((s) => (s.starSelected ? STAR_ID : s.selectedId));
  return (
    <section aria-label="Real sizes" className={`panel settle pointer-events-auto flex min-w-0 items-center gap-3 py-1.5 pr-1.5 pl-4 ${className}`}>
      <div className="min-w-0 flex-1">
        <h2 className="truncate text-lg leading-tight">Real sizes</h2>
        <p className="line-clamp-2 text-sm leading-tight text-soft" data-testid="size-fact">{sizeFact(planets, star, chosen)}</p>
      </div>
      <Button className="shrink-0 px-3.5" icon={<Undo2 size={16} />} onClick={toggleSizes}>Orbits</Button>
    </section>
  );
}
