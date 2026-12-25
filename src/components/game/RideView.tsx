import { ArrowDown, ArrowUp, Info, LogOut, X } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent as Key, type ReactNode } from 'react';
import { arrive, goOut } from '../../app/ride';
import { sound } from '../../audio/engine';
import { RIDE_CARDS, insideCard, type InsideCard } from '../../simulation/insideCards';
import { NATURE, roughly, type Layer } from '../../simulation/insides';
import { radiusKm } from '../../simulation/planetFactory';
import { recordOf, recordShare, ride, useRide } from '../../simulation/ride';
import { useUniverse } from '../../store/universeStore';
import type { Planet } from '../../types/planet';
import { IconButton } from '../ui/Button';
import { StampMark } from './StoneCard';

/** Seconds that a finger may be down for and still only be a tap. */
const TAP = 0.25;
/** Milliseconds for everything to have lifted off, before anything is said about it. */
const FLOATING = 4500;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Sets off. Whoever would rather not see the world rush by goes from one layer to the next instead. */
function push(way: -1 | 1) {
  if (way < 0 && ride.at <= 0.05) goOut();
  else if (calm()) ride.hop(way);
  else ride.hold(way);
}
/** Stops, unless it was no more than a tap: that goes on by itself for a little. */
function letGo(way: -1 | 1, since: number) {
  if (calm()) return;
  if (performance.now() - since < TAP * 1000) ride.nudge(way);
  else ride.hold(0);
}

/** Goes for as long as it is held, with a finger or with a key. */
function Hold({ way, label, icon, off }: { way: -1 | 1; label: string; icon: ReactNode; off?: boolean }) {
  const since = useRef(0);
  const start = () => { if (!off) { since.current = performance.now(); push(way); } };
  const end = () => { if (since.current) { letGo(way, since.current); since.current = 0; } };
  const pressing = (e: Key) => e.key === ' ' || e.key === 'Enter';
  return (
    <button type="button" aria-disabled={off}
      onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); start(); }} onPointerUp={end} onPointerCancel={end}
      onKeyDown={(e) => { if (!pressing(e)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) start(); }}
      onKeyUp={(e) => { if (!pressing(e)) return; e.preventDefault(); e.stopPropagation(); end(); }}
      onBlur={end} onContextMenu={(e) => e.preventDefault()}
      // A screen reader presses without a finger, so it goes a whole layer at a time.
      onClick={(e) => { if (e.detail === 0 && !off) ride.hop(way); }}
      className={`flex h-16 w-28 touch-none flex-col items-center justify-center gap-1 rounded-xl text-base leading-none transition-[background-color,opacity,transform] [-webkit-touch-callout:none] active:scale-95 ${off ? 'opacity-35' : 'hover:bg-raised active:bg-raised-2'}`}>
      {icon}
      {label}
    </button>
  );
}

const WIDE = 60;
const TALL = 190;
/** One slice of the world, from the outside down to the middle, with the ship on its way through. All of it is to scale. */
function Slice({ planet, layers, ship }: { planet: Planet; layers: readonly Layer[]; ship: React.RefObject<SVGGElement | null> }) {
  const half = 0.158;
  const wedge = (r: number) => { const x = Math.sin(half) * r * TALL, y = TALL - Math.cos(half) * r * TALL; return `M0 ${TALL}L${-x} ${y}A${r * TALL} ${r * TALL} 0 0 1 ${x} ${y}Z`; };
  const flag = TALL * (1 - recordShare(planet));
  return (
    <svg aria-hidden="true" viewBox={`${-WIDE / 2} -14 ${WIDE} ${TALL + 22}`} className="h-[min(212px,34vh)] w-auto overflow-visible">
      {layers.map(({ id, top }) => <path key={id} d={wedge(top)} fill={NATURE[id].color} stroke="#04060c" strokeOpacity={0.45} strokeWidth={0.8} />)}
      {/* As far as anybody, or anything, has ever been. */}
      <g transform={`translate(0 ${flag})`}><path d="M12 0V-11" stroke="#f3ead7" strokeWidth={1.6} /><path d="M12 -11.5L21 -8.5L12 -5.5Z" fill="#f1936a" /></g>
      <g ref={ship}><circle r={5.4} fill="#04060c" /><circle r={4} fill="#f2c879" /></g>
    </svg>
  );
}

function Card({ card, onClose, children }: { card: InsideCard; onClose: () => void; children?: ReactNode }) {
  return (
    <div className="panel settle pointer-events-auto max-h-full w-full max-w-sm overflow-y-auto p-4 pr-2 text-sm [@media(max-height:480px)]:max-w-[17rem]" data-testid="ride-card">
      <div className="flex items-start justify-between gap-2">
        <h3 className="pt-1.5 font-display text-lg leading-snug">{card.name}</h3>
        <IconButton label="Close this card" className="-mt-1" onClick={onClose}><X size={18} /></IconButton>
      </div>
      <p className="mt-1 pr-2">{card.says}</p>
      {children}
      <p className="mt-2.5"><StampMark stamp={card.stamp} /></p>
      {card.sources.length > 0 && <p className="mt-1.5 pr-2 text-[13px] text-soft/85">{card.sources.map((s) => s.name).join('. ')}</p>}
    </div>
  );
}

/** What there is on screen on the way down through a world. The view itself is drawn by `Ride`. */
export function RideView() {
  const id = useRide((s) => s.id);
  const planet = useUniverse((s) => s.planets.find((p) => p.id === id));
  const layer = useRide((s) => s.layer);
  const middle = useRide((s) => s.middle);
  const past = useRide((s) => s.past);
  const [open, setOpen] = useState<'layer' | 'ship' | 'middle' | 'record' | null>(null);
  const depth = useRef<HTMLSpanElement>(null);
  const weight = useRef<HTMLSpanElement>(null);
  const ship = useRef<SVGGElement>(null);
  const out = useRef<HTMLButtonElement>(null);
  const hint = useRef<HTMLParagraphElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const radius = planet?.radius ?? 1;

  useEffect(() => { out.current?.focus({ preventScroll: true }); }, []);
  // What was said about somewhere else is put away, and each layer says its own name.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    arrive();
    setOpen((was) => (was === 'layer' ? was : null));
  }, [layer]);
  useEffect(() => { if (past) { setOpen('record'); sound.found(); } }, [past]);
  useEffect(() => {
    if (!middle) { setOpen((was) => (was === 'middle' ? null : was)); return; }
    // There is something to see first.
    setOpen(null);
    sound.middle();
    const t = setTimeout(() => setOpen('middle'), FLOATING);
    return () => clearTimeout(t);
  }, [middle]);

  // Whatever changes all the time is written straight into the page.
  useEffect(() => {
    let frame = 0;
    const said = { depth: '', weight: '' };
    const tell = () => {
      frame = requestAnimationFrame(tell);
      const { share, pull, speed } = ride;
      const km = radiusKm(radius) * (1 - share);
      const now = { depth: km < 1 ? 'Right at the top' : `${roughly(km)} km down`, weight: `${Math.round(pull * 100)}%` };
      if (now.depth !== said.depth && depth.current) depth.current.textContent = now.depth;
      if (now.weight !== said.weight && weight.current) weight.current.textContent = now.weight;
      Object.assign(said, now);
      ship.current?.setAttribute('transform', `translate(0 ${TALL * (1 - share)})`);
      sound.descent(Math.abs(speed), 1 - share);
      if (hint.current && ride.at > 1) hint.current.style.opacity = '0';
    };
    tell();
    return () => { cancelAnimationFrame(frame); sound.descent(0, 0); };
  }, [radius]);

  useEffect(() => {
    const WAYS: Record<string, -1 | 1> = { ' ': 1, ArrowDown: 1, ArrowUp: -1 };
    const held = { key: '', since: 0 };
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') { e.preventDefault(); goOut(); return; }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); ride.look(e.key === 'ArrowLeft' ? 0.12 : -0.12, 0); return; }
      const way = WAYS[e.key];
      // Space still presses whatever button somebody has moved to.
      if (!way || (e.key === ' ' && (e.target as HTMLElement).closest('button') && (e.target as HTMLElement) !== out.current)) return;
      e.preventDefault();
      if (e.repeat) return;
      Object.assign(held, { key: e.key, since: performance.now() });
      push(way);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key !== held.key) return;
      e.preventDefault();
      held.key = '';
      letGo(WAYS[e.key]!, held.since);
    };
    // Nobody is holding anything once they have gone to look at something else.
    const away = () => { held.key = ''; ride.hold(0); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', away);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', away); };
  }, []);

  if (!planet || !layer) return null;
  const card = open === 'layer' ? insideCard(layer, planet.type) : open ? RIDE_CARDS[open === 'record' ? recordOf(planet.type) : open] : null;
  const name = middle ? 'The middle' : insideCard(layer, planet.type).name;
  const shadow = '[text-shadow:0_1px_8px_#04060c,0_0_3px_#04060c]';
  return (
    <section aria-label={`Inside ${planet.name}`} className="absolute inset-0 z-20 select-none">
      <div data-testid="ride-window" className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          const turn = 2.2 / Math.min(window.innerWidth, window.innerHeight);
          ride.look((e.clientX - drag.current.x) * turn, (e.clientY - drag.current.y) * turn);
          drag.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onWheel={(e) => { const way = e.deltaY > 0 ? 1 : -1; if (Math.abs(e.deltaY) < 4) return; if (calm()) ride.hop(way); else ride.nudge(way); }} />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-void/75 min-[440px]:h-28 to-transparent" />

      <div className="pointer-events-none absolute inset-0 flex flex-col px-3 pt-[max(12px,env(safe-area-inset-top))] pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="grid grid-cols-[auto_auto] items-start justify-between gap-2 min-[440px]:grid-cols-[1fr_auto_1fr]">
          <button ref={out} type="button" onClick={goOut} className="panel pointer-events-auto flex min-h-11 items-center gap-2 justify-self-start px-3.5 whitespace-nowrap hover:bg-raised"><LogOut size={17} className="-scale-x-100" />Go out</button>
          <div className={`order-last col-span-2 min-w-0 pt-0.5 text-center min-[440px]:order-none min-[440px]:col-span-1 ${shadow}`}>
            <h2 className="font-display text-xl leading-tight" role="status">{name}</h2>
            <p className="text-sm text-paper/90"><span ref={depth} data-testid="ride-depth" /></p>
          </div>
          <button type="button" aria-pressed={open === 'layer'} onClick={() => setOpen(open === 'layer' ? null : 'layer')} className="panel pointer-events-auto flex min-h-11 items-center gap-2 justify-self-end px-3.5 whitespace-nowrap hover:bg-raised aria-pressed:text-star"><Info size={17} />Tell me</button>
        </div>
        <div className="mt-3 flex min-h-0 flex-1 items-end justify-between gap-3 landscape:items-center">
          <div className="flex h-full min-w-0 flex-1 flex-col justify-end">
            {card && (
              <Card key={open} card={card} onClose={() => setOpen(null)}>
                {open === 'middle' && <button type="button" onClick={() => setOpen('ship')} className="mt-1 min-h-11 text-sm text-soft underline decoration-line underline-offset-4 hover:text-paper">About the ship</button>}
              </Card>
            )}
          </div>
          <div className={`flex shrink-0 flex-col items-center gap-1 text-center text-[13px] leading-tight ${shadow}`}>
            <Slice planet={planet} layers={ride.inside.layers} ship={ship} />
            <p className="mt-1 rounded-lg bg-void/60 px-2 py-1">You’d weigh<br /><span ref={weight} data-testid="ride-weight" className="text-base font-semibold" /><br />of usual</p>
          </div>
        </div>
        <div className="mt-3 flex flex-col items-center gap-2">
          <p ref={hint} className={`text-sm transition-opacity duration-700 ${shadow}`}>{calm() ? 'Press' : 'Hold'} Down to set off. Drag to look about.</p>
          <div role="toolbar" aria-label="The ship" className="panel pointer-events-auto flex gap-1 p-1.5">
            <Hold way={-1} label="Up" icon={<ArrowUp size={22} />} />
            <Hold way={1} label="Down" icon={<ArrowDown size={22} />} off={middle} />
          </div>
        </div>
      </div>
    </section>
  );
}
