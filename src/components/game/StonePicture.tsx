import { useEffect, useRef, useState } from 'react';
import { SMALL, paintedAs, paintedStones, stonePortraits, type StonePortrait } from '../../scene/stones/portraits';
import type { Find } from '../../simulation/finds';
import type { Element } from '../../simulation/materials';
import type { Look } from './StoneCard';

/** A stone, or one of the things stones are made of, painted by the scene itself. One nobody has found yet is only its shape. */
export function Picture({ what, found = true, live = false, look, width, height, className = '' }: { what: Find | Element; found?: boolean; live?: boolean; look?: Look; width: number; height: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const portrait = useRef<StonePortrait | null>(null);
  const [ready, setReady] = useState(() => !live && paintedStones.has(paintedAs(what, width)));
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const before = live ? undefined : paintedStones.get(paintedAs(what, width));
    if (before) canvas.getContext('2d')?.drawImage(before, 0, 0, width, height);
    const p: StonePortrait = { canvas, what, live, torch: false, sparked: Infinity, drawn: !!before, onDrawn: () => setReady(true) };
    portrait.current = p;
    stonePortraits.add(p);
    return () => { stonePortraits.delete(p); portrait.current = null; };
  }, [what, live, width, height]);
  useEffect(() => {
    if (!portrait.current) return;
    portrait.current.torch = look === 'torch';
    portrait.current.drawn &&= live; // painted once more, if it doesn't move
    if (look === 'spark') portrait.current.sparked = 0;
  }, [look, live]);
  return <canvas ref={ref} width={width} height={height} aria-hidden="true" className={`transition-opacity duration-500 ${ready ? (found ? '' : 'opacity-25 brightness-0 invert') : 'opacity-0'} ${className}`} />;
}

/** One ingredient by itself, in a little case, with the letters that scientists write for it. */
export function Sample({ element, size }: { element: Element; size: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className="relative block shrink-0 overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_40%,#2a3346,#0b101b_78%)] ring-1 ring-line">
      <Picture what={element} width={SMALL} height={SMALL} className="size-full p-[4%]" />
      <span className="absolute right-0 bottom-0 rounded-tl-lg bg-void/75 px-1 pt-0.5 font-display text-[13px] leading-none text-paper">{element}</span>
    </span>
  );
}
