import { ArrowLeft, ArrowRight, Volume2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { homesOf, hearVoice, visitHome } from '../../app/wildlife';
import { lookFor } from '../../creatures/looks';
import { outlineOf } from '../../creatures/outlines';
import { likenesses, painted, sittingOf, type Likeness } from '../../scene/creatures/likenesses';
import { PAGES, countMet, hasMet, oneOf, type Page } from '../../simulation/fieldGuide';
import type { Sort } from '../../simulation/nature';
import { useMissions } from '../../store/missionStore';
import { useUniverse } from '../../store/universeStore';
import type { Creature } from '../../types/planet';
import { Button, IconButton } from '../ui/Button';
import { TypeGlyph } from './TypeGlyph';

/** Who it could be. Nothing but their edge is known until somebody has met one. */
function Outline({ id, className = '' }: { id: Sort; className?: string }) {
  return (
    <svg viewBox="0 0 400 400" className={className} aria-hidden="true">
      <path d={outlineOf(id)} fillRule="evenodd" fill="currentColor" fillOpacity="0.13" stroke="currentColor" strokeOpacity="0.75" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

type Place = 'land' | 'sea' | 'air' | 'clouds' | 'gem';
const PLACES: Record<Creature, Place> = { grazer: 'land', whale: 'sea', ray: 'sea', flyer: 'air', petal: 'land', firefly: 'land', beetle: 'gem', skywhale: 'clouds' };
const HEAPS = [[20, 178, 34], [66, 186, 42], [118, 180, 36], [160, 190, 46], [214, 182, 40], [262, 188, 44], [298, 178, 34]] as const;

/** Where they live, painted plainly enough that they stand out in front of it. */
function Scenery({ page: { kind, type, id } }: { page: Page }) {
  const key = useId();
  const { ground, sky } = lookFor(kind, type);
  const place = PLACES[kind];
  const { dusk } = sittingOf({ kind, id } as Page);
  const url = (name: string) => `url(#${key}${name})`;
  return (
    <svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${key}sky`} x2="0" y2="1"><stop stopColor="#16294f" /><stop offset="0.72" stopColor={sky} /></linearGradient>
        <linearGradient id={`${key}sea`} x2="0" y2="1"><stop stopColor={sky} /><stop offset="0.35" stopColor={ground} /><stop offset="1" stopColor="#06223f" /></linearGradient>
        <linearGradient id={`${key}land`} x2="0" y2="1"><stop stopColor={ground} /><stop offset="1" stopColor={ground} /><stop offset="1" stopColor="#04060c" /></linearGradient>
        <radialGradient id={`${key}shade`}><stop stopColor="#04060c" stopOpacity="0.55" /><stop offset="1" stopColor="#04060c" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${key}edge`} r="0.75"><stop offset="0.55" stopColor="#04060c" stopOpacity="0" /><stop offset="1" stopColor="#04060c" stopOpacity="0.4" /></radialGradient>
      </defs>
      <rect width="300" height="200" fill={url(place === 'sea' ? 'sea' : 'sky')} />
      {place === 'sea' && [[40, 26], [118, 40], [196, 30], [250, 22]].map(([x, w]) => <path key={x} d={`M${x} 0h${w}l-46 200h${-w! * 2}z`} fill="#fff" opacity="0.07" />)}
      {place === 'land' && (<><ellipse cx="70" cy="214" rx="210" ry="70" fill={ground} opacity="0.6" /><ellipse cx="170" cy="262" rx="300" ry="108" fill={url('land')} /></>)}
      {place === 'air' && (<><ellipse cx="150" cy="352" rx="330" ry="180" fill={ground} opacity="0.75" />{[[52, 62, 20], [74, 56, 26], [98, 64, 18], [214, 108, 16], [232, 102, 21], [252, 110, 14]].map(([x, y, r]) => <ellipse key={x} cx={x} cy={y} rx={r} ry={r! * 0.5} fill="#fff" opacity="0.28" />)}</>)}
      {place === 'clouds' && HEAPS.map(([x, y, r]) => <circle key={x} cx={x} cy={y - 14} r={r} fill={sky} opacity="0.55" />)}
      {place === 'clouds' && HEAPS.map(([x, y, r]) => <circle key={x} cx={x - 16} cy={y + 14} r={r} fill={ground} />)}
      {place === 'gem' && (<><path d="M0 132 90 118 190 138 300 122V200H0z" fill={ground} /><path d="M0 132 90 118 120 200H0z" fill="#fff" opacity="0.16" /><path d="M190 138 300 122V200H226z" fill="#04060c" opacity="0.16" /></>)}
      {kind === 'grazer' || kind === 'beetle' ? <ellipse cx="150" cy="180" rx="64" ry="11" fill={url('shade')} /> : null}
      {dusk && <rect width="300" height="200" fill="#070a24" opacity="0.74" />}
      <rect width="300" height="200" fill={url('edge')} />
    </svg>
  );
}

/** Somebody who has been met, painted from life by the scene itself. Their outline waits there until it is done. */
function Portrait({ page, live = false, width, height, className = '' }: { page: Page; live?: boolean; width: number; height: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(() => !live && painted.has(page.id));
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const before = live ? undefined : painted.get(page.id);
    if (before) { canvas.getContext('2d')?.drawImage(before, 0, 0, width, height); return; }
    const l: Likeness = { canvas, page, live, drawn: false, onDrawn: () => setReady(true) };
    likenesses.add(l);
    return () => { likenesses.delete(l); };
  }, [page, live, width, height]);
  return (
    <span className={`block ${className}`}>
      <Outline id={page.id} className={`absolute inset-0 m-auto h-full text-paper transition-opacity duration-500 ${ready ? 'opacity-0' : 'opacity-70'}`} />
      <canvas ref={ref} width={width} height={height} className={`absolute inset-0 size-full transition-opacity duration-500 ${ready ? '' : 'opacity-0'}`} />
    </span>
  );
}

/** Everybody there is to meet: a picture of each one the player has said hello to, and an outline and a hint for the rest. */
export function FieldGuide({ onOpen }: { onOpen: (id: Sort) => void }) {
  const discoveries = useMissions((s) => s.discoveries);
  return (
    <section aria-label="Field guide" className="mt-7">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h3 className="text-lg">Field guide</h3>
        <p className="text-sm text-soft">{countMet(discoveries)} of {PAGES.length} met</p>
      </div>
      <ul className="grid grid-cols-3 gap-2.5 sm:grid-cols-6">
        {PAGES.map((page) => {
          const met = hasMet(page.id, discoveries);
          return (
            <li key={page.id}>
              <button type="button" onClick={() => onOpen(page.id)} aria-label={met ? page.name : `Not met yet. ${page.hint}`}
                className={`flex h-full w-full flex-col rounded-[6px] text-center transition-transform duration-200 hover:-translate-y-0.5 ${met ? 'bg-paper p-1 text-void' : 'border border-dashed border-paper/25 px-1.5 pt-1.5 pb-2'}`}>
                <span className={`relative block w-full overflow-hidden rounded-[4px] ${met ? 'aspect-square' : 'mx-auto aspect-square max-w-17'}`}>
                  {met ? <><Scenery page={page} /><Portrait page={page} width={220} height={220} /></> : <Outline id={page.id} className="size-full text-paper" />}
                </span>
                {met ? <span className="grid min-h-8 flex-1 place-items-center px-0.5 py-1 font-display text-[14px] leading-tight">{page.name}</span>
                  : <span className="mt-1 block text-[12.5px] leading-snug text-soft">{page.hint}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** One page of it, as large as it will go. */
export function GuidePage({ id, onTurn, onBack }: { id: Sort; onTurn: (id: Sort) => void; onBack: () => void }) {
  const i = PAGES.findIndex((p) => p.id === id);
  const page = PAGES[i]!;
  const met = useMissions((s) => hasMet(id, s.discoveries));
  const planets = useUniverse((s) => s.planets);
  const homes = met ? homesOf(id, planets) : [];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const turn = (by: number) => onTurn(PAGES[(i + by + PAGES.length) % PAGES.length]!.id);
  const turning = useRef(turn);
  turning.current = turn;
  useEffect(() => {
    const press = (e: KeyboardEvent) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); turning.current(e.key === 'ArrowLeft' ? -1 : 1); } };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, []);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <Button tone="quiet" className="-ml-3 px-3" icon={<ArrowLeft size={16} />} onClick={onBack}>Field guide</Button>
        <div className="flex items-center">
          <span className="mr-1 text-sm text-soft">{i + 1} of {PAGES.length}</span>
          <IconButton label="Page before" onClick={() => turn(-1)}><ArrowLeft size={18} /></IconButton>
          <IconButton label="Next page" onClick={() => turn(1)}><ArrowRight size={18} /></IconButton>
        </div>
      </div>
      <article aria-label={met ? page.name : 'Not met yet'} className="rounded-[8px] bg-paper p-2.5 pb-0 text-void">
        <div className="relative aspect-[3/2] max-h-[46dvh] w-full overflow-hidden rounded-[4px]">
          {met ? (
            <>
              <Scenery key={`${id} scenery`} page={page} />
              <Portrait key={id} page={page} live={!calm} width={840} height={560} />
              <button type="button" aria-label={`Hear ${oneOf(page)}`} title="Listen" onClick={() => hearVoice(page)}
                className="absolute right-2 bottom-2 grid size-11 place-items-center rounded-full bg-void/55 text-paper transition-colors hover:bg-void/75"><Volume2 size={20} /></button>
            </>
          ) : <Outline id={id} className="absolute inset-0 m-auto h-[92%] text-void" />}
        </div>
        <div className="px-2 py-4 sm:px-3">
          <h3 className="text-2xl leading-tight">{met ? page.name : page.hint}</h3>
          <p className="mt-1.5 text-void/75">{met ? page.why : 'Nobody has met one yet. Could you be the first?'}</p>
          {homes.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {homes.map(({ planet, nest }) => (
                <button key={planet.id} type="button" onClick={() => visitHome(planet.id, nest)}
                  className="flex min-h-11 items-center gap-2 rounded-xl bg-void/8 py-1 pr-3.5 pl-2 transition-colors hover:bg-void/15"><TypeGlyph type={planet.type} className="size-8" />Visit {planet.name}</button>
              ))}
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
