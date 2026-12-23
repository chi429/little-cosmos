import { Undo2 } from 'lucide-react';
import { toggleSizes } from '../../app/actions';
import { STAR_ID, sizeFact } from '../../simulation/sizes';
import { useUniverse } from '../../store/universeStore';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

export function SizesBanner({ className }: { className?: string }) {
  const planets = useUniverse((s) => s.planets);
  const star = useUniverse((s) => s.star);
  const chosen = useUniverse((s) => (s.starSelected ? STAR_ID : s.selectedId));
  return (
    <Banner title="Real sizes" note={sizeFact(planets, star, chosen)} testId="size-fact" className={className}>
      <Button className="shrink-0 px-3.5" icon={<Undo2 size={16} />} onClick={toggleSizes}>Orbits</Button>
    </Banner>
  );
}
