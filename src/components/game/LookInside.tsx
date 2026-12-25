import { ArrowDownToDot, AudioWaveform, Layers, Shrink } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { closeUp, knock, lookInside, pickLayer } from '../../app/insides';
import { goIn } from '../../app/ride';
import { insideCard } from '../../simulation/insideCards';
import { NATURE, insideOf, roughly, type Layer } from '../../simulation/insides';
import { useOpening } from '../../simulation/opening';
import { radiusKm } from '../../simulation/planetFactory';
import { riding, useRide } from '../../simulation/ride';
import { useWarmth } from '../../store/universeStore';
import type { Planet } from '../../types/planet';
import { Button } from '../ui/Button';
import { StampMark } from './StoneCard';

function depthOf({ top }: Layer, radius: number) {
  const km = radiusKm(radius) * (1 - top);
  return km < 1 ? 'Starts right at the top' : `Starts about ${roughly(km)} km down`;
}

/** Opens a world, and says what there is in it. */
export function LookInside({ planet }: { planet: Planet }) {
  const open = useOpening((s) => s.id === planet.id);
  const picked = useOpening((s) => (s.id === planet.id ? s.picked : null));
  const warmth = useWarmth();
  const list = useRef<HTMLUListElement>(null);
  // What was tapped out there may be out of sight in here.
  useEffect(() => {
    if (picked) list.current?.querySelector('[aria-expanded=true]')?.parentElement?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [picked]);
  // Whoever has just come back out is where they went in.
  const into = useRef<HTMLButtonElement>(null);
  const inside = useRide(riding);
  const was = useRef(inside);
  useEffect(() => { if (was.current && !inside) into.current?.focus({ preventScroll: true }); was.current = inside; }, [inside]);
  if (!open) return <Button className="mt-2 w-full" icon={<Layers size={17} />} onClick={() => lookInside(planet.id)}>Look inside</Button>;
  const { layers } = insideOf(planet, warmth);
  return (
    <div className="mt-2 rounded-xl bg-raised/50 p-2">
      <div className="grid grid-cols-2 gap-2">
        <Button icon={<Shrink size={17} />} onClick={closeUp}>Close it</Button>
        <Button icon={<AudioWaveform size={17} />} onClick={knock}>Knock</Button>
      </div>
      <Button ref={into} className="mt-2 w-full" tone="primary" icon={<ArrowDownToDot size={17} />} onClick={() => goIn(planet.id)}>Go in</Button>
      <p className="px-1.5 pt-2 pb-1 text-sm text-soft">Tap a layer to hear it. Tap the outside, or Knock, to send a ripple through.</p>
      <ul ref={list} aria-label={`Inside ${planet.name}`}>
        {layers.map((layer) => {
          const { id } = layer;
          const { name, says, stamp, sources } = insideCard(id, planet.type);
          const here = picked === id;
          return (
            <li key={id} className={`rounded-lg transition-colors ${here ? 'bg-raised-2/70' : ''}`}>
              <button type="button" aria-expanded={here} onClick={() => pickLayer(id)} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-1.5 text-left hover:bg-raised-2/70">
                <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full ring-1 ring-white/15" style={{ background: NATURE[id].color }} />
                <span className={here ? 'font-semibold' : ''}>{name}</span>
              </button>
              {here && (
                <div className="px-1.5 pb-2.5 text-sm">
                  <p>{says}</p>
                  <p className="mt-1.5 text-soft">{depthOf(layer, planet.radius)}.</p>
                  <p className="mt-2"><StampMark stamp={stamp} /></p>
                  <p className="mt-1.5 text-[13px] text-soft/85">{sources.map((s) => s.name).join('. ')}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
