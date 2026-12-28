import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createWorld, startMission, startThrowing } from '../../app/actions';
import { goHome } from '../../app/vanishingStar';
import { useInsets } from '../../hooks/useInsets';
import { MISSIONS, nextMission } from '../../missions/catalog';
import { VANISHING_STAR } from '../../missions/vanishingStar';
import { awaitsAtHome } from '../../persistence/saveManager';
import { TYPE_INFO } from '../../simulation/planetFactory';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { useAlbum } from '../../store/albumStore';
import type { Dust } from '../../types/planet';
import { Button } from '../ui/Button';
import { Postcard } from '../ui/Postcard';
import { SkyColors } from './SkyColors';
import { TypeGlyph } from './TypeGlyph';
import { EggGlyph } from './EggTray';
import { Picture } from './StonePicture';
import { SMALL } from '../../scene/stones/portraits';

/** The world keeps turning behind the message; nothing covers it. */
export function MissionComplete() {
  const close = useUi((s) => s.close);
  const def = MISSIONS[useMissions((s) => s.progress.missionId)]!;
  const next = nextMission(useMissions((s) => s.completed));
  const type = def.rewards.unlocks[0];
  const comets = def.rewards.gift === 'comets';
  const label = type ? TYPE_INFO[type].label : '';
  // This one was played in a system of its own, and theirs is waiting for them.
  const away = def.id === VANISHING_STAR;
  const picture = useAlbum((s) => (away ? s.pictures.find((p) => p.subject === 'bent-light') : undefined) ?? s.pictures[0]);
  // Usually Crumb, unless they gave it another name, or gave another world.
  const given = useUniverse((s) => s.dust.reduce<Dust | null>((most, d) => (d.taken > (most?.taken ?? 0) ? d : most), null)?.world.name ?? 'Crumb');
  const [home, setHome] = useState<string | null>(null);
  useEffect(() => { if (away) void awaitsAtHome().then(setHome); }, [away]);
  // Frame the world in whatever height the message leaves free.
  const message = useRef<HTMLDivElement>(null);
  const [covered, setCovered] = useState(330);
  useLayoutEffect(() => setCovered((message.current?.offsetHeight ?? 330) - 96), []);
  const down = useUi((s) => s.down);
  useInsets(Math.round(innerHeight * 0.07), 0, covered, 0, down ? 'down' : 'usual');
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => primary.current?.focus({ preventScroll: true }), [home]);
  const free = () => { useUniverse.getState().setMode('free'); close(); };
  return (
    <div role="dialog" aria-modal="true" aria-label={def.completion.title} className="absolute inset-0 z-30 flex flex-col justify-end"
      onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
      <div className="letterbox absolute inset-x-0 top-0 h-[7dvh] origin-top bg-void" />
      <div ref={message} className="relative bg-gradient-to-t from-void via-void/85 to-transparent px-6 pt-28 pb-[max(28px,env(safe-area-inset-bottom))] text-center [@media(max-height:480px)]:pb-[max(14px,env(safe-area-inset-bottom))]">
        <h2 className="fade-up text-[clamp(36px,7vw,80px)] leading-none [@media(max-height:480px)]:text-[36px]" style={{ animationDelay: '1s' }}>{def.completion.title}</h2>
        <p className="fade-up mx-auto mt-4 max-w-md text-[17px] text-paper/85 [@media(max-height:480px)]:mt-2 [@media(max-height:480px)]:max-w-3xl [@media(max-height:480px)]:text-[15px]" style={{ animationDelay: '1.5s' }}>{def.completion.body}</p>
        {/* On a phone held sideways these share a row, to leave some height for the picture. */}
        <div className="[@media(max-height:480px)]:mt-3 [@media(max-height:480px)]:flex [@media(max-height:480px)]:flex-wrap [@media(max-height:480px)]:items-center [@media(max-height:480px)]:justify-center [@media(max-height:480px)]:gap-x-8 [@media(max-height:480px)]:gap-y-2">
          <div className="fade-up mx-auto mt-5 flex w-fit items-center gap-3 text-left [@media(max-height:480px)]:m-0" style={{ animationDelay: '2s' }}>
            {type ? (
              <>
                <TypeGlyph type={type} className="size-14" />
                <p>{label} unlocked<span className="block text-sm text-soft">Added to your discoveries.</span></p>
              </>
            ) : def.rewards.gift === 'eggs' ? (
              <>
                <div className="flex -space-x-3">{(['grazer', 'whale', 'flyer'] as const).map((k, i) => <EggGlyph key={k} kind={k} type="ocean" className={`size-14 ${['-rotate-12', '', 'rotate-12'][i]}`} />)}</div>
                <p className="max-w-56">The egg basket<span className="block text-sm text-soft [@media(max-height:360px)]:hidden">Put an egg down on any living world: on land, or in the sea.</span></p>
              </>
            ) : def.rewards.gift === 'pocket' ? (
              <>
                <div className="flex -space-x-2">{(['iron-stone', 'glass-bead', 'sharp-stone'] as const).map((f) => <Picture key={f} what={f} width={SMALL} height={SMALL} className="size-16" />)}</div>
                <p className="max-w-56">A pocket for stones<span className="block text-sm text-soft [@media(max-height:360px)]:hidden">Take out any stone you’ve found, on any world you can walk on.</span></p>
              </>
            ) : def.rewards.gift === 'sky' ? (
              <div className="text-center">
                <p>Choose the colours of your night sky</p>
                <SkyColors className="mt-1.5 justify-center" />
                <p className="mt-1.5 text-sm text-soft [@media(max-height:640px)]:hidden">They are in the star’s panel whenever you want a change.</p>
              </div>
            ) : away ? (
              <>
                {picture?.subject === 'bent-light' && <Postcard url={picture.url} title={picture.title} className="w-32 shrink-0 -rotate-3 [@media(max-height:700px)]:w-24" />}
                <p className="max-w-56">All that light is {given}<span className="block text-sm text-soft [@media(max-height:360px)]:hidden">You can have a black hole in any system. Choose it in the star’s panel.</span></p>
              </>
            ) : (
              <>
                {picture && <Postcard url={picture.url} title={picture.title} className="w-32 shrink-0 -rotate-3" />}
                <p className="max-w-52">Comets of your own<span className="block text-sm text-soft">Flick one across the sky whenever you like.</span></p>
              </>
            )}
          </div>
          <div className="fade-up mt-6 flex flex-col justify-center gap-2.5 sm:flex-row [@media(max-height:480px)]:m-0" style={{ animationDelay: '2.3s' }}>
            {home && <Button ref={primary} tone="primary" className="min-h-12 px-6" onClick={() => { close(); void goHome(); }}>Back to {home}</Button>}
            {next && !home && <Button ref={primary} tone="primary" className="min-h-12 px-6" onClick={() => startMission(next.id)}>Next: {next.title}</Button>}
            {comets && <Button ref={next ? undefined : primary} tone={next ? 'plain' : 'primary'} className="min-h-12 px-6" onClick={() => { free(); startThrowing(); }}>Send a comet</Button>}
            <Button ref={next || comets || home ? undefined : primary} tone={next || comets || home ? 'plain' : 'primary'} className="min-h-12 px-6" onClick={free}>{home ? 'Stay here' : 'Continue in Free Play'}</Button>
            {type && <Button className="min-h-12 px-6" onClick={() => { free(); createWorld(type); }}>Create {/^[aeiou]/i.test(label) ? 'an' : 'a'} {label}</Button>}
          </div>
        </div>
      </div>
    </div>
  );
}
