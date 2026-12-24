import { ArrowDown, Backpack } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { canKeep, putBack, readElements, shineTorch, spark } from '../../app/stones';
import { sound } from '../../audio/engine';
import { CARDS } from '../../simulation/materials';
import { isFallen } from '../../simulation/falling';
import { stroll } from '../../simulation/stroll';
import { starStory } from '../../missions/fallenStar';
import { useMissions } from '../../store/missionStore';
import { useScreen } from '../../hooks/useLayout';
import { paintAhead } from '../../scene/stones/portraits';
import type { Held } from '../../store/uiStore';
import { Button } from '../ui/Button';
import { LookBar, StoneLook, type Look } from './StoneCard';

/** How much of the screen it takes: along the bottom of a tall one, and down the right of a wide one. */
export const cardRoom = (width: number, height: number) => (width >= 700 && width > height
  ? { beside: true, right: Math.min(400, width * 0.46) + 24, bottom: 12, high: Math.min(height - 24, 430) }
  : { beside: false, right: 0, bottom: Math.min(372, height * 0.54) + 12, high: Math.min(372, height * 0.54) });

/** The stone somebody has picked up: closer and closer looks at it, and the tools that rovers carry. */
export function StoneInHand({ held }: { held: Held }) {
  const card = CARDS[held.kind];
  const [look, setLook] = useState<Look>('stone');
  const bar = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const { width, height } = useScreen();
  const { beside, high } = cardRoom(width, height);
  useEffect(() => { bar.current?.querySelector('button')?.focus({ preventScroll: true }); }, []);
  // Once it has settled in the hand, whatever is in it gets its picture taken.
  useEffect(() => { const t = setTimeout(() => paintAhead(card.elements), 900); return () => clearTimeout(t); }, [card]);
  // What fell out of the sky is for keeping, once somebody knows what it is.
  const keep = useMissions(canKeep);
  const fell = useMissions((s) => isFallen(held) && !!starStory(s.progress, stroll.planetId));
  const show = (id: Look) => {
    setLook(id);
    box.current?.scrollTo({ top: 0 });
    shineTorch(id === 'torch');
    if (id === 'spark') return spark(held.kind);
    if (id === 'atoms') readElements(held.kind);
    if (id !== 'torch') sound.select();
  };
  return (
    <section aria-label={`In your hand: ${card.name}`} style={{ height: high }}
      className={`panel settle pointer-events-auto absolute flex flex-col overflow-hidden ${beside ? 'right-3 bottom-[max(12px,env(safe-area-inset-bottom))] w-[min(400px,46vw)]' : 'inset-x-2 bottom-[max(8px,env(safe-area-inset-bottom))] mx-auto max-w-lg'}`}>
      <header className="flex items-start justify-between gap-3 pt-3 pr-3 pl-4.5">
        <div className="min-w-0">
          <h3 className="font-display text-xl leading-tight">{card.name}</h3>
          <p className="text-sm text-soft">{card.real}{held.fresh && <span className="ml-2 inline-block text-star">New on your shelf</span>}</p>
        </div>
        {keep
          ? <Button tone="primary" className="shrink-0 px-3.5 text-sm" icon={<Backpack size={16} />} onClick={putBack}>Keep it</Button>
          : <Button className="shrink-0 px-3.5 text-sm" icon={<ArrowDown size={16} />} onClick={putBack}>{held.from === 'pocket' ? 'Put away' : 'Put back'}</Button>}
      </header>
      <div ref={box} className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-4.5 pt-2.5 pb-2"><StoneLook find={held.kind} own={held.own} look={look} /></div>
      <LookBar ref={bar} look={look} onLook={show} nudge={fell && !keep ? 'atoms' : undefined} />
    </section>
  );
}
