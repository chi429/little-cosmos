import { Undo2 } from 'lucide-react';
import { VISITOR_INFO, followVisitor, sendComet } from '../../app/actions';
import { glint } from '../../scene/sighting';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { Banner } from '../ui/Banner';
import { Button } from '../ui/Button';

const FOLLOW = { comet: 'Follow the comet', meteors: 'Watch the shooting stars', 'lost-world': 'Follow the lost world' } as const;

/** A twinkle beside whatever is passing through, or at the edge of the screen nearest to it. Tap it to go and see. */
export function VisitorGlint() {
  const visitor = useUi((s) => s.visitor);
  const busy = useUi((s) => s.view === 'visitor' || s.view === 'sizes' || s.spectacle || s.photo || s.sculpting || s.down || s.throwing || s.dialog !== null);
  const watching = useUi((s) => s.view === 'planet' && s.night);
  const selectedId = useUniverse((s) => s.selectedId);
  if (!visitor || busy || (visitor.kind === 'meteors' && watching && selectedId === visitor.planetId)) return null;
  return (
    <button
      type="button"
      key={visitor.id}
      ref={(el) => { glint.element = el; return () => { if (glint.element === el) glint.element = null; }; }}
      onClick={followVisitor}
      aria-label={FOLLOW[visitor.kind]}
      style={{ opacity: 0 }}
      className="glint group absolute top-0 left-0 z-20 flex w-27 flex-col items-center text-center transition-opacity duration-700"
    >
      <span className="relative grid size-12 place-items-center">
        <span aria-hidden="true" className="glint-arrow absolute inset-0"><svg viewBox="0 0 48 48" className="size-12"><path d="M41 17.5 47 24l-6 6.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg></span>
        <span aria-hidden="true" className="glint-ring absolute inset-1.5 rounded-full border border-star/70" />
        <svg aria-hidden="true" viewBox="0 0 24 24" className="glint-star size-6 fill-star"><path d="M12 0c.9 7.2 4.8 11.1 12 12-7.2.9-11.1 4.8-12 12-.9-7.2-4.8-11.1-12-12C7.2 11.1 11.1 7.2 12 0Z" /></svg>
      </span>
      <span className={`text-[13px] leading-tight text-paper ${visitor.kind === 'meteors' ? 'absolute inset-x-0 bottom-full' /* clear of the world's own name */ : '-mt-0.5'} [text-shadow:0_1px_6px_#04060c,0_0_2px_#04060c]`}>{VISITOR_INFO[visitor.kind].name}</span>
    </button>
  );
}

export function VisitorBanner({ className }: { className?: string }) {
  const visitor = useUi((s) => s.visitor);
  const info = VISITOR_INFO[visitor?.kind ?? 'comet'];
  return (
    <Banner title={info.name} note={info.fact} className={className}>
      <Button className="shrink-0 px-3.5" icon={<Undo2 size={16} />} onClick={() => useUi.getState().setView('system')}>Back</Button>
    </Banner>
  );
}

export function CometBanner({ className }: { className?: string }) {
  return (
    <Banner title="Send a comet" note="Flick the sky." className={className}>
      <div className="flex shrink-0 gap-1.5">
        <Button className="px-2.5" onClick={sendComet}>Surprise me</Button>
        <Button tone="primary" className="px-3.5" onClick={() => useUi.getState().setThrowing(false)}>Done</Button>
      </div>
    </Banner>
  );
}
