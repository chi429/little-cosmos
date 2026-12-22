import { useEffect, useRef } from 'react';
import { createWorld } from '../../app/actions';
import { useInsets } from '../../hooks/useInsets';
import { MISSIONS } from '../../missions/catalog';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { Button } from '../ui/Button';
import { TypeGlyph } from './TypeGlyph';

/** The world keeps turning behind the message; nothing covers it. */
export function MissionComplete() {
  const close = useUi((s) => s.close);
  const def = MISSIONS[useMissions((s) => s.progress.missionId)]!;
  useInsets(Math.round(innerHeight * 0.07), 0, 330, 0);
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus({ preventScroll: true }), []);
  const free = () => { useUniverse.getState().setMode('free'); close(); };
  return (
    <div role="dialog" aria-modal="true" aria-label={def.completion.title} className="absolute inset-0 z-30 flex flex-col justify-end"
      onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
      <div className="letterbox absolute inset-x-0 top-0 h-[7dvh] origin-top bg-void" />
      <div className="relative bg-gradient-to-t from-void via-void/85 to-transparent px-6 pt-28 pb-[max(28px,env(safe-area-inset-bottom))] text-center">
        <h2 className="fade-up text-[clamp(36px,7vw,80px)] leading-none" style={{ animationDelay: '1s' }}>{def.completion.title}</h2>
        <p className="fade-up mx-auto mt-4 max-w-md text-[17px] text-paper/85" style={{ animationDelay: '1.5s' }}>{def.completion.body}</p>
        <div className="fade-up mx-auto mt-5 flex w-fit items-center gap-3 text-left" style={{ animationDelay: '2s' }}>
          <TypeGlyph type="bloom" className="size-14" />
          <p>Bloom world unlocked<span className="block text-sm text-soft">Added to your discoveries.</span></p>
        </div>
        <div className="fade-up mt-6 flex flex-col justify-center gap-2.5 min-[420px]:flex-row" style={{ animationDelay: '2.3s' }}>
          <Button ref={primary} tone="primary" className="min-h-12 px-6" onClick={free}>Continue in Free Play</Button>
          <Button className="min-h-12 px-6" onClick={() => { free(); createWorld('bloom'); }}>Create a Bloom world</Button>
        </div>
      </div>
    </div>
  );
}
