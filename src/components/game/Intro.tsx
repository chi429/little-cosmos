import { useInsets } from '../../hooks/useInsets';
import { useFullScreen } from '../../hooks/useFullScreen';
import { sound } from '../../audio/engine';
import { markSeen, unseen } from '../../releases';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { Button } from '../ui/Button';
import { FullScreenButton, SoundButton } from './TopBar';

export function Intro({ returning }: { returning: boolean }) {
  const close = useUi((s) => s.close);
  const full = useFullScreen();
  useInsets(0, 0, innerWidth < innerHeight ? 260 : 170, 0);
  const name = useUniverse((s) => s.name);
  const mode = useUniverse((s) => s.mode);
  const enter = (then?: () => void) => {
    sound.unlock();
    close();
    then?.();
    // Somebody new has nothing to catch up on.
    if (!returning) markSeen();
    else if (unseen()) useUi.getState().open('news');
  };
  return (
    <main className="absolute inset-0 z-20 flex flex-col justify-end bg-gradient-to-t from-void via-void/45 via-35% to-transparent to-70% px-6 pt-6 pb-[max(28px,env(safe-area-inset-bottom))] sm:px-14 sm:pb-14">
      <div className="absolute top-[max(16px,env(safe-area-inset-top))] right-4 flex">
        {/* Where it takes explaining, that waits in the menu: a dialog here would take the title's place. */}
        {full.offered && full.possible && <FullScreenButton />}
        <SoundButton />
      </div>
      <h1 className="fade-up font-display text-[clamp(46px,10.5vw,124px)] leading-[0.95] tracking-[-0.015em]" style={{ animationDelay: '.5s' }}>
        Little Cosmos
      </h1>
      <div className="mt-5 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <p className="fade-up max-w-md text-[17px] text-paper/85" style={{ animationDelay: '.8s' }}>
          A small star, a few worlds, and all the time you need. Shape their orbits, fill their seas, and see what grows.
        </p>
        <div className="fade-up flex shrink-0 flex-col gap-2.5 whitespace-nowrap min-[480px]:flex-row" style={{ animationDelay: '1.05s' }}>
          {returning ? (
            <Button tone="primary" className="min-h-12 min-w-0 px-6" onClick={() => enter()}><span className="max-w-72 truncate">Return to {name}</span></Button>
          ) : (
            <Button tone="primary" className="min-h-12 px-6" onClick={() => enter(() => useUniverse.getState().setMode('discovery'))}>Bring a world to life</Button>
          )}
          {/* Going back carries on in the mode it was left in, so the second way in is always the other one. */}
          {returning && mode === 'free' ? (
            <Button className="min-h-12 px-6" onClick={() => enter(() => useUniverse.getState().setMode('discovery'))}>Discovery</Button>
          ) : (
            <Button className="min-h-12 px-6" onClick={() => enter(() => useUniverse.getState().setMode('free'))}>Free Play</Button>
          )}
        </div>
      </div>
    </main>
  );
}
