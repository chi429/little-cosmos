import { X } from 'lucide-react';
import { compareSizes, toggleSizes } from '../../app/actions';
import { STAR_ID, orbitFact, sizeFact, skyFact } from '../../simulation/sizes';
import { useUi } from '../../store/uiStore';
import { STAR_INFO, isAlone, isDarkSun } from '../../simulation/stars';
import { chosenSun, useUniverse } from '../../store/universeStore';
import { Banner } from '../ui/Banner';
import { IconButton } from '../ui/Button';

const WAYS = [['side-by-side', 'Side by side'], ['orbiting', 'In orbit']] as const;

/** Real sizes, with the worlds lined up or still going round the star. */
export function SizesBanner({ className }: { className?: string }) {
  const planets = useUniverse((s) => s.planets);
  const star = useUniverse(chosenSun);
  const alone = useUniverse((s) => isAlone(s.star));
  const chosen = useUniverse((s) => (s.starSelected ? STAR_ID : s.selectedId));
  const orbiting = useUi((s) => s.view !== 'sizes');
  const visited = useUi((s) => s.view === 'planet');
  const world = visited ? planets.find((p) => p.id === chosen) : undefined;
  const called = alone ? undefined : `the ${STAR_INFO[star.type].label.toLowerCase()}`;
  const dark = isDarkSun(star);
  const note = world && !dark ? skyFact(world.name, star, world.distance, called) : (orbiting ? orbitFact : sizeFact)(planets, star, chosen, called);
  return (
    <Banner title="Real sizes" note={note} testId="size-fact" wrap className={className}>
      <div className="flex grow items-center gap-1">
        <div role="radiogroup" aria-label="Show real sizes" className="flex grow rounded-xl bg-ink p-0.5 ring-1 ring-line">
          {WAYS.map(([how, label]) => {
            const on = (how === 'orbiting') === orbiting;
            return (
              <button key={how} type="button" role="radio" aria-checked={on} onClick={() => { if (!on) compareSizes(how); }}
                className={`min-h-11 grow rounded-[10px] px-3 text-sm whitespace-nowrap transition-colors ${on ? 'bg-paper font-medium text-void' : 'text-soft hover:text-paper'}`}>
                {label}
              </button>
            );
          })}
        </div>
        <IconButton label="Back to usual sizes" onClick={toggleSizes}><X size={18} /></IconButton>
      </div>
    </Banner>
  );
}
