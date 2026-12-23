import { useEffect, useRef } from 'react';
import { carryWorld } from '../../app/actions';
import { carryingStep } from '../../missions/redGiant';
import { carryGrips } from '../../scene/orbits/Carrying';
import { isMild, isSnug, nearZone, stranded } from '../../simulation/carrying';
import { LIFE_MAX_C, habitableZone, surfaceTemperature } from '../../simulation/habitability';
import { runtime } from '../../simulation/runtime';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { currentWarmth, useUniverse, useWarmth } from '../../store/universeStore';
import type { Planet } from '../../types/planet';

/** How far a finger can stray and still have only tapped. */
const TAP = 6;
/** A world let go this close to the warm zone, in pixels, drifts the rest of the way by itself. */
const CLOSE = 30;

/** The worlds that can be carried just now, and the one that is being. */
export function useCarried(): Planet[] {
  const mode = useUniverse((s) => s.mode);
  const planets = useUniverse((s) => s.planets);
  const warmth = useWarmth();
  const held = useUi((s) => s.carrying);
  const free = useUi((s) => s.view === 'system' && !s.spectacle && !s.photo && !s.throwing && !s.dialog);
  const wanted = useMissions((s) => carryingStep({ mode }, s.progress) !== null) && free;
  if (!wanted) return [];
  const waiting = stranded(planets, warmth);
  return planets.filter((p) => p.id === held || waiting.includes(p));
}

const feels = (p: Planet, warmth: number) =>
  isMild(p, warmth) ? (['Just right', 'text-leaf'] as const)
    : surfaceTemperature(p, warmth) > LIFE_MAX_C ? (['Too hot', 'text-hot'] as const) : (['Too cold', 'text-cold'] as const);

/** A ring round each living world that the warm zone has left behind, with an arrow for which way to go. Drag one to carry its world, or tap it to send it. The mission panel's button does the same. */
export function CarryHandles() {
  const carried = useCarried();
  const warmth = useWarmth();
  const held = useUi((s) => s.carrying);
  const start = useRef({ finger: -1, id: '', x: 0, y: 0, dx: 0, dy: 0, moved: false });
  const letGo = () => {
    start.current.finger = -1;
    carryGrips.held = null;
    if (useUi.getState().carrying) useUi.getState().setCarrying(null);
  };
  const any = carried.length > 0;
  useEffect(() => letGo, [any]);
  if (!any) return null;

  const drop = () => {
    const { id, moved } = start.current;
    const p = useUniverse.getState().planets.find((o) => o.id === id);
    letGo();
    if (!p) return;
    if (!moved) return carryWorld(id);
    const { star } = useUniverse.getState();
    // Carried right across a wide ring and out the other side, it only has to come back a little.
    const beyond = !isSnug(currentWarmth()) && p.distance > habitableZone(p.atmosphere, currentWarmth()).inner;
    if (beyond || nearZone(p, currentWarmth(), runtime.room(star), CLOSE * carryGrips.perPixel)) carryWorld(id, p.distance);
  };
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {carried.map((p) => {
        const [word, color] = feels(p, warmth);
        const holding = held === p.id;
        return (
          <div
            key={p.id}
            ref={(el) => { if (el) carryGrips.els.set(p.id, el); else { carryGrips.els.delete(p.id); carryGrips.at.delete(p.id); } }}
            data-carry={p.name}
            className={`pointer-events-auto absolute top-0 left-0 grid touch-none place-items-center select-none ${holding ? 'z-10 cursor-grabbing' : 'cursor-grab'} ${color}`}
            style={{ width: 'var(--reach, 46px)', height: 'var(--reach, 46px)', opacity: 0 }}
            onPointerDown={(e) => {
              if (e.button !== 0 || start.current.finger >= 0) return;
              e.currentTarget.setPointerCapture(e.pointerId);
              // Rings can overlap, so it is whichever world the finger is nearest to.
              const gap = (o: Planet) => { const a = carryGrips.at.get(o.id); return a ? Math.hypot(a.x - e.clientX, a.y - e.clientY) : Infinity; };
              const { id } = carried.reduce((a, b) => (gap(b) < gap(a) ? b : a), p);
              const at = carryGrips.at.get(id) ?? { x: e.clientX, y: e.clientY };
              // Held wherever it was touched, so it doesn't jump to the finger.
              start.current = { finger: e.pointerId, id, x: e.clientX, y: e.clientY, dx: at.x - e.clientX, dy: at.y - e.clientY, moved: false };
            }}
            onPointerMove={(e) => {
              const s = start.current;
              if (e.pointerId !== s.finger) return;
              if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < TAP) return;
              if (!s.moved) {
                s.moved = true;
                // A long, thin orbit would swing it away from the finger.
                const { planets, updatePlanet } = useUniverse.getState();
                updatePlanet(s.id, { eccentricity: Math.min(planets.find((o) => o.id === s.id)?.eccentricity ?? 0, 0.04) });
                useUi.getState().setCarrying(s.id);
              }
              carryGrips.held = { id: s.id, x: e.clientX + s.dx, y: e.clientY + s.dy };
            }}
            onPointerUp={(e) => { if (e.pointerId === start.current.finger) drop(); }}
            onPointerCancel={(e) => { if (e.pointerId === start.current.finger) letGo(); }}
          >
            <span className={`absolute inset-0 rounded-full border-2 border-current transition-transform duration-200 ${holding ? 'scale-115' : 'carry-ring'}`} />
            {word !== 'Just right' && (
              <span className="absolute inset-0" style={{ transform: `rotate(var(--starward, 0deg)) rotate(${word === 'Too hot' ? 180 : 0}deg)` }}>
                <svg viewBox="0 0 24 24" className="absolute top-1/2 left-full ml-1 size-4 -translate-y-1/2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m7 4 9 8-9 8" />
                </svg>
              </span>
            )}
            <span className="carry-name absolute top-full mt-1 text-center text-[13px] leading-tight whitespace-nowrap [text-shadow:0_1px_6px_#04060c,0_0_3px_#04060c]">
              <span className="block text-paper">{p.name}</span>{word}
            </span>
          </div>
        );
      })}
    </div>
  );
}
