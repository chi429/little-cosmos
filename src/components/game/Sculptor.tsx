import { Undo2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { finishSculpting } from '../../app/actions';
import { sound } from '../../audio/engine';
import { BRUSHES, TOOLS, isFull, sculpting } from '../../simulation/sculpt';
import { useInsets } from '../../hooks/useInsets';
import { useUi } from '../../store/uiStore';
import { useSelectedPlanet, useUniverse } from '../../store/universeStore';
import type { Planet, SculptTool } from '../../types/planet';
import { Button, IconButton } from '../ui/Button';

const ICONS: Record<SculptTool, ReactNode> = {
  mountain: <path d="M3 26 12 8l5.5 10L21 12l8 14zM9 14l3 2.5 3-2.5" />,
  volcano: <path d="M4 26l8-13h8l8 13zM12 13c2 2.6 6 2.6 8 0M16 8.5V4M11.5 8.5 9.5 5.5M20.5 8.5l2-3" />,
  crater: <><ellipse cx="16" cy="18" rx="12.5" ry="6.5" /><path d="M7.5 18.5c2-3 5-4 8.5-4s6.5 1 8.5 4" /></>,
  dig: <path d="M3 12h5c1.5 9 4 12 8 12s6.5-3 8-12h5M10.5 18c2 1.5 3.5-1.5 5.5 0s3.5-1.5 5.5 0" />,
  smooth: <path d="M3 21c7-3 19-3 26 0M9 13h14M12 8.5h8M6 26h20" />,
};

const undo = (planet: Planet) => {
  const { land } = planet;
  if (!land.shaped?.length) return;
  useUniverse.getState().updatePlanet(planet.id, { land: { ...land, shaped: land.shaped.slice(0, -1) } });
  sound.remove();
};

/** The tools for shaping a world by hand. They take the place of the rest of the interface. */
export function Sculptor() {
  const planet = useSelectedPlanet();
  const tool = useUi((s) => s.tool);
  const brush = useUi((s) => s.brush);
  const { setTool, setBrush, setSculpting } = useUi.getState();
  const panel = useRef<HTMLDivElement>(null);
  const [covers, setCovers] = useState(120);
  useInsets(68, 0, covers + 8, 0, 'sculpting');
  const strokes = planet?.land.shaped ?? [];
  const full = isFull(strokes);
  const last = strokes.at(-1);

  useEffect(() => { if (!planet) setSculpting(false); }, [planet, setSculpting]);
  useEffect(() => {
    const el = panel.current;
    if (!el) return;
    const measure = () => setCovers(el.offsetHeight + 12);
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    el.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true });
    return () => watch.disconnect();
  }, []);
  const current = useRef(planet);
  current.current = planet;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finishSculpting();
      else if (e.key.toLowerCase() === 'z' && (e.metaKey || e.ctrlKey) && current.current) { e.preventDefault(); undo(current.current); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!planet) return null;
  const note = full ? 'There’s no room for more on this world. Undo a few to go on.'
    : strokes.length ? TOOLS[tool].blurb : 'Tap or draw on the world. Drag the sky to turn it.';
  return (
    <section aria-label="Sculpting" className="pointer-events-none absolute inset-0 z-30 select-none">
      {/* Another world can drift by behind the title. */}
      <div aria-hidden="true" className="settle absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-void via-void/70 to-transparent" />
      <div className="settle absolute inset-x-6 top-[max(14px,env(safe-area-inset-top))] text-center [text-shadow:0_1px_8px_#04060c,0_0_3px_#04060c]">
        <h2 className="truncate font-display text-xl leading-tight">Shaping {planet.name}</h2>
        <p className={`text-sm ${full ? 'text-star' : 'text-paper/85'}`} data-testid="sculpt-note">{note}</p>
      </div>
      <p role="status" className="sr-only">{last ? `${TOOLS[last.tool].made}. ${strokes.length} so far.` : 'The land is as it formed.'}</p>

      <div className="absolute inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] flex justify-center px-2">
        <div ref={panel} className="panel settle pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 p-2">
          <div role="group" aria-label="Tools" className="flex gap-0.5">
            {(Object.keys(TOOLS) as SculptTool[]).map((t) => (
              <button key={t} type="button" aria-pressed={t === tool} onClick={() => { setTool(t); sound.select(); }}
                className={`flex h-16 w-[clamp(56px,17vw,72px)] flex-col items-center justify-center gap-0.5 rounded-xl text-[13px] leading-tight transition-colors ${t === tool ? 'bg-raised-2 text-star' : 'text-soft hover:bg-raised hover:text-paper'}`}>
                <svg viewBox="0 0 32 32" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[t]}</svg>
                {TOOLS[t].label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <div role="group" aria-label="Size" className="flex">
              {BRUSHES.map(({ label }, i) => (
                <IconButton key={label} label={label} pressed={i === brush} onClick={() => setBrush(i)}>
                  <span className="rounded-full bg-current" style={{ width: 8 + i * 7, height: 8 + i * 7 }} />
                </IconButton>
              ))}
            </div>
            <span aria-hidden="true" className="mx-1 h-7 w-px bg-line" />
            <IconButton label="Undo" disabled={!strokes.length} className="disabled:opacity-35" onClick={() => undo(planet)}><Undo2 size={20} /></IconButton>
            <Button tone="primary" className="ml-1" onClick={finishSculpting}>Done</Button>
          </div>
          {/* For anyone working without a pointer; it shows itself when it is reached with the keyboard. */}
          <Button className="pointer-events-none absolute -top-14 opacity-0 focus-visible:opacity-100" onClick={() => { sculpting.wanted = true; }}>Place in the middle</Button>
        </div>
      </div>
    </section>
  );
}
