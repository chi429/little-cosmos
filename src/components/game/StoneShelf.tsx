import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { readElements } from '../../app/stones';
import { sound } from '../../audio/engine';
import { ITS_NUMBER, SMALL } from '../../scene/stones/portraits';
import { FINDS, type Find } from '../../simulation/finds';
import { CARDS, ELEMENTS, ELEMENT_CARDS, hasFound, hasMetElement, type Element } from '../../simulation/materials';
import { useMissions } from '../../store/missionStore';
import { Button, IconButton } from '../ui/Button';
import { LookBar, StoneLook, type Look } from './StoneCard';
import { Picture, Sample } from './StonePicture';

/** Everything there is to pick up, and everything it is made of. Both fill in as the player goes about. */
export function StoneShelf({ onOpen }: { onOpen: (find: Find) => void }) {
  const discoveries = useMissions((s) => s.discoveries);
  const [chosen, setChosen] = useState<Element | null>(null);
  const found = FINDS.filter((f) => hasFound(f, discoveries));
  const met = ELEMENTS.filter((e) => hasMetElement(e, discoveries));
  const within = chosen && found.filter((f) => CARDS[f].elements.includes(chosen)).map((f) => CARDS[f].name.toLowerCase());
  return (
    <>
      <section aria-label="Stones" className="mt-7">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="text-lg">Stones</h3>
          <p className="text-sm text-soft">{found.length} of {FINDS.length} found</p>
        </div>
        <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-5">
          {FINDS.map((f) => {
            const { name, hint } = CARDS[f];
            const has = found.includes(f);
            const picture = <Picture what={f} found={has} width={SMALL} height={SMALL} className={has ? 'size-full' : 'mx-auto size-17'} />;
            return (
              <li key={f}>
                {has ? (
                  <button type="button" onClick={() => onOpen(f)} className="flex h-full w-full flex-col rounded-[6px] bg-paper p-1 text-center text-void transition-transform duration-200 hover:-translate-y-0.5">
                    <span className="block aspect-square w-full rounded-[4px] bg-[radial-gradient(circle_at_50%_40%,#2a3346,#0b101b_78%)] p-1.5">{picture}</span>
                    <span className="grid min-h-8 flex-1 place-items-center px-0.5 py-1 font-display text-[14px] leading-tight">{name}</span>
                  </button>
                ) : (
                  <div className="flex h-full flex-col rounded-[6px] border border-dashed border-paper/25 px-1.5 pt-1.5 pb-2 text-center">
                    {picture}
                    <span className="mt-1 block text-[12.5px] leading-snug text-soft"><span className="sr-only">Not found yet. </span>{hint}</span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      <section aria-label="Ingredients" className="mt-7">
        <div className="mb-3 flex items-baseline justify-between gap-3">
          <h3 className="text-lg">Ingredients</h3>
          <p className="text-sm text-soft">{met.length} of {ELEMENTS.length} found</p>
        </div>
        <ul className="flex flex-wrap gap-x-1 gap-y-2">
          {ELEMENTS.map((e) => (met.includes(e) ? (
            <li key={e}>
              <button type="button" aria-pressed={chosen === e} onClick={() => setChosen(chosen === e ? null : e)}
                className={`flex w-19 flex-col items-center gap-1 rounded-xl py-1.5 text-[13px] leading-tight transition-colors ${chosen === e ? 'bg-raised-2' : 'text-soft hover:bg-raised hover:text-paper'}`}>
                <Sample element={e} size={56} />{ELEMENT_CARDS[e].name}
              </button>
            </li>
          ) : (
            <li key={e} className="flex w-19 flex-col items-center gap-1 py-1.5 text-[13px] leading-tight text-soft/70"><span aria-hidden="true" className="size-14 rounded-xl border border-dashed border-paper/25" />Not yet</li>
          )))}
        </ul>
        <p aria-live="polite" className="mt-2 text-soft">
          {chosen ? <><strong className="font-semibold text-paper">{ELEMENT_CARDS[chosen].name}.</strong> {ELEMENT_CARDS[chosen].alone} {ELEMENT_CARDS[chosen].known}{within?.length ? ` You found it in ${new Intl.ListFormat('en-GB').format(within)}.` : ''}</>
            : met.length ? 'Tap one to see where else it is.' : 'Pick up a stone and look at what it’s made of.'}
        </p>
      </section>
    </>
  );
}

/** One stone off the shelf. */
export function StonePage({ find, onTurn, onBack }: { find: Find; onTurn: (find: Find) => void; onBack: () => void }) {
  const discoveries = useMissions((s) => s.discoveries);
  const found = FINDS.filter((f) => hasFound(f, discoveries));
  const [look, setLook] = useState<Look>('stone');
  const { name, real } = CARDS[find];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const turn = (by: number) => { setLook('stone'); onTurn(found[(found.indexOf(find) + by + found.length) % found.length]!); };
  const turning = useRef(turn);
  turning.current = turn;
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turning.current(e.key === 'ArrowLeft' ? -1 : 1); } };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  const show = (id: Look) => {
    setLook(id);
    if (id === 'spark') sound.spark(); else sound.select();
    if (id === 'spark' || id === 'atoms') readElements(find);
  };
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Button tone="quiet" className="-ml-3 px-3" icon={<ArrowLeft size={16} />} onClick={onBack}>Stones</Button>
        {found.length > 1 && (
          <div className="flex items-center">
            <span className="mr-1 text-sm text-soft">{found.indexOf(find) + 1} of {found.length}</span>
            <IconButton label="Stone before" onClick={() => turn(-1)}><ArrowLeft size={18} /></IconButton>
            <IconButton label="Next stone" onClick={() => turn(1)}><ArrowRight size={18} /></IconButton>
          </div>
        )}
      </div>
      <article aria-label={name}>
        <div className="grid h-[min(34dvh,300px)] place-items-center overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_40%,#222b3c,#070a12_76%)]">
          <Picture key={find} what={find} found live={!calm} look={look} width={560} height={560} className="aspect-square h-[min(34dvh,300px)] p-2" />
        </div>
        <h3 className="mt-3 font-display text-2xl leading-tight">{name}</h3>
        <p className="mb-2 text-sm text-soft">{real}</p>
        <div className="min-h-44"><StoneLook find={find} own={ITS_NUMBER} look={look} linked /></div>
        <LookBar look={look} onLook={show} />
      </article>
    </div>
  );
}
