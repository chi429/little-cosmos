import { Plus, Sprout } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { choosePlanet, focusBelt, focusStar } from '../../hooks/useFocusPlanet';
import { MAX_BELTS } from '../../simulation/belts';
import { MAX_PLANETS, TYPE_INFO } from '../../simulation/planetFactory';
import { MAX_STARS, STAR_INFO, isAlone, sunsOf, type Sun } from '../../simulation/stars';
import { useMissionStep } from '../../hooks/useMissionStep';
import { stillHiding } from '../../missions/vanishingStar';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { PlanetPortrait } from '../ui/PlanetPortrait';
import { BeltGlyph } from './BeltInspector';
import { StarGlyph } from './StarInspector';

const starKey = (i: number) => (i ? `star-${i + 1}` : 'star');

export function PlanetNavigator({ compact }: { compact?: boolean }) {
  const planets = useUniverse((s) => s.planets);
  const belts = useUniverse((s) => s.belts);
  const star = useUniverse((s) => s.star);
  const selectedId = useUniverse((s) => (s.starSelected ? starKey(s.starIndex) : (s.selectedId ?? s.selectedBeltId)));
  const open = useUi((s) => s.open);
  const { step, planetId, status } = useMissionStep();
  const progress = useMissions((s) => s.progress);
  // Whatever is left of a giant that has just gone out is for them to find.
  const hiding = useUniverse((s) => stillHiding(s.mode, progress, s.star));
  const kindOf = (sun: Sun, i: number) => (hiding && !i ? 'Gone out' : STAR_INFO[sun.type].label);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    list.current?.querySelector(`[data-id="${selectedId}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [selectedId, planets.length, belts.length, star.others?.length]);
  const full = planets.length >= MAX_PLANETS && belts.length >= MAX_BELTS && sunsOf(star).length >= MAX_STARS;

  return (
    <nav aria-label="Planets" className="flex min-w-0 items-stretch">
      <ul ref={list} className="no-bar flex min-w-0 touch-pan-x gap-1.5 overflow-x-auto overscroll-x-contain p-1.5">
        {sunsOf(star).map((sun, i) => (
          <li key={i} data-id={starKey(i)}>
            <button
              type="button"
              aria-pressed={selectedId === starKey(i)}
              aria-label={`Select ${isAlone(star) ? 'the star' : `star ${i + 1}`}, ${kindOf(sun, i)}`}
              onClick={() => focusStar(i)}
              className={`flex items-center rounded-xl transition-colors ${compact ? 'w-[70px] flex-col px-1 py-1.5' : 'gap-2 py-1 pr-3.5 pl-1.5'} ${selectedId === starKey(i) ? 'bg-raised-2' : 'hover:bg-raised'}`}
            >
              {hiding && !i ? <span className={`grid place-items-center ${compact ? 'size-11' : 'size-13'}`}><span className="size-5 rounded-full border border-dashed border-soft/60" /></span>
                : <StarGlyph star={sun} className={compact ? 'size-11' : 'size-13'} />}
              <span className={compact ? 'text-[13px]' : 'text-left'}>
                <span className={compact ? '' : 'block leading-tight'}>Star{!isAlone(star) && ` ${i + 1}`}</span>
                {!compact && <span className="block text-[13px] leading-tight whitespace-nowrap text-soft">{kindOf(sun, i)}</span>}
              </span>
            </button>
          </li>
        ))}
        {planets.map((p) => {
          const selected = p.id === selectedId;
          const guided = status === 'active' && step?.id === 'select' && planetId === p.id;
          return (
            <li key={p.id} data-id={p.id}>
              <button
                type="button"
                aria-pressed={selected}
                aria-label={`Select ${p.name}, ${TYPE_INFO[p.type].label}${p.life > 0.01 ? ', life present' : ''}`}
                onClick={() => choosePlanet(p.id)}
                className={`relative flex items-center rounded-xl transition-colors ${compact ? 'w-[70px] flex-col px-1 py-1.5' : 'gap-2 py-1 pr-3.5 pl-1.5'} ${selected ? 'bg-raised-2' : 'hover:bg-raised'} ${guided ? 'guide' : ''}`}
              >
                <PlanetPortrait planetId={p.id} resolution={112} className={compact ? 'size-11' : 'size-13'} />
                <span className={`min-w-0 ${compact ? 'w-full text-center' : 'text-left'}`}>
                  <span className={`block truncate ${compact ? 'text-[13px]' : 'max-w-28 leading-tight'}`}>{p.name}</span>
                  {!compact && <span className="block text-[13px] leading-tight whitespace-nowrap text-soft">{TYPE_INFO[p.type].label}</span>}
                </span>
                {p.life > 0.01 && (
                  <span className={`absolute grid size-[18px] place-items-center rounded-full bg-leaf text-void ${compact ? 'top-1 right-2.5' : 'top-1 left-11'}`} title="Life present"><Sprout size={12} strokeWidth={2.5} /></span>
                )}
              </button>
            </li>
          );
        })}
        {belts.map((b) => (
          <li key={b.id} data-id={b.id}>
            <button
              type="button"
              aria-pressed={b.id === selectedId}
              aria-label={`Select ${b.name}, asteroid belt`}
              onClick={() => focusBelt(b.id)}
              className={`flex items-center rounded-xl transition-colors ${compact ? 'w-[70px] flex-col px-1 py-1.5' : 'gap-2 py-1 pr-3.5 pl-1.5'} ${b.id === selectedId ? 'bg-raised-2' : 'hover:bg-raised'}`}
            >
              <BeltGlyph color={b.color} className={compact ? 'size-11' : 'size-13'} />
              <span className={`min-w-0 ${compact ? 'w-full text-center' : 'text-left'}`}>
                <span className={`block truncate ${compact ? 'text-[13px]' : 'max-w-28 leading-tight'}`}>{b.name}</span>
                {!compact && <span className="block text-[13px] leading-tight whitespace-nowrap text-soft">Asteroid belt</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex shrink-0 items-center border-l border-line p-1.5">
        <button
          type="button"
          onClick={() => open('add-planet')}
          disabled={full}
          aria-label="Add a planet or belt"
          title={full ? 'The system is full' : 'Add a planet or belt'}
          className={`flex h-full min-h-13 items-center justify-center rounded-xl text-star hover:bg-raised disabled:text-soft/50 ${compact ? 'w-12' : 'gap-2 px-4'}`}
        >
          <Plus size={20} />{!compact && <span>Add</span>}
        </button>
      </div>
    </nav>
  );
}
