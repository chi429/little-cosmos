import { ArrowUp, Camera, Egg, Footprints, Hand, Moon, Search, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { canUseBasket, follow, goUp, hushed, isDay, meet, nearest, nextFamily, placeHere, turnSky } from '../../app/wildlife';
import { useInsets } from '../../hooks/useInsets';
import { useMissionStep } from '../../hooks/useMissionStep';
import { MISSIONS } from '../../missions/catalog';
import { DEEP_SKY } from '../../missions/deepSky';
import { KINDS } from '../../simulation/creatures';
import { herds } from '../../simulation/herds';
import { hasGround, isGiant } from '../../simulation/planetFactory';
import { stroll } from '../../simulation/stroll';
import { useMissions } from '../../store/missionStore';
import { useAnimalsOut } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useSelectedPlanet, useUniverse, useWarmth } from '../../store/universeStore';
import { EggTray } from './EggTray';
import { MissionStrip } from './MissionPanel';
import { Toasts } from './Toasts';

/** Who is close by and what they are doing, looked up a few times a second. */
function useCompany() {
  const read = () => {
    const a = nearest();
    return { near: a ? `${a.kind}${a.asleep > 0.5 ? ' asleep' : ''}` : '', following: !!stroll.following, day: isDay(), anyone: hushed(herds.planetId) ? 0 : herds.families.length };
  };
  const [now, setNow] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setNow((was) => { const is = read(); return (Object.keys(is) as (keyof typeof is)[]).every((k) => is[k] === was[k]) ? was : is; }), 200);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Tool({ label, icon, pressed, disabled, onClick }: { label: string; icon: ReactNode; pressed?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick}
      className={`flex h-14 w-[clamp(44px,13.2vw,68px)] flex-col items-center justify-center gap-1 rounded-xl text-[12.5px] leading-none whitespace-nowrap max-[359px]:text-[11px] transition-colors active:scale-95 disabled:opacity-35 disabled:active:scale-100 ${pressed ? 'bg-raised-2 text-star' : 'text-soft enabled:hover:bg-raised enabled:hover:text-paper'}`}>
      {icon}
      {label}
    </button>
  );
}

/** What there is on screen down on a world: hardly anything. */
export function GroundBar() {
  const planet = useSelectedPlanet();
  const out = useAnimalsOut(planet);
  const aside = useUi((s) => s.spectacle || s.photo);
  const basket = useUi((s) => s.basket);
  const { setDown, setPhoto, setBasket } = useUi.getState();
  const { near, following, day, anyone } = useCompany();
  const { status, planetId } = useMissionStep();
  const missionId = useMissions((s) => s.progress.missionId);
  const completed = useMissions((s) => s.completed);
  const discoveries = useMissions((s) => s.discoveries);
  const warmth = useWarmth();
  const mode = useUniverse((s) => s.mode);
  const [tray, setTray] = useState(false);
  const first = useRef<HTMLDivElement>(null);
  useInsets(56, 0, 84, 0, 'down');
  useEffect(() => { if (!planet || stroll.planetId !== planet.id) setDown(false); }, [planet, setDown]);
  useEffect(() => { if (!aside) first.current?.querySelector('button')?.focus({ preventScroll: true }); }, [aside]);
  // Once an egg is down, the basket is out of the way of it.
  const eggs = planet?.nests?.length ?? 0;
  const had = useRef(eggs);
  useEffect(() => { if (eggs > had.current) setTray(false); had.current = eggs; }, [eggs]);
  if (!planet) return null;

  const onMission = mode === 'discovery' && status === 'active' && planetId === planet.id && !!MISSIONS[missionId];
  const asleep = near.endsWith('asleep');
  const kind = near.split(' ')[0] as keyof typeof KINDS | '';
  const note = basket ? `Tap ${KINDS[basket].where} to put the egg down.`
    : asleep ? 'Tap the egg and see who is in.'
      : kind ? 'Tap anyone to say hello.'
        : isGiant(planet.type) && out && !anyone && !completed.includes(DEEP_SKY) ? 'Listen. Somebody is singing, a long way down.'
          : planet.type === 'crystal' && !anyone ? `Tap the faces and hear them ring.${out ? ' Somebody may be listening.' : ''}`
            : `Drag to ${hasGround(planet.type) ? 'walk' : 'float'} and look round. Tap somewhere to go there.`;
  const openTray = () => { if (tray) setBasket(null); setTray(!tray); };
  return (
    <section aria-label={`On ${planet.name}`} inert={aside} className={`pointer-events-none absolute inset-0 z-20 transition-opacity select-none ${aside ? 'opacity-0 duration-300' : 'duration-700'}`}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-void/60 to-transparent" />
      <div className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex justify-center">
        {onMission ? <div className="settle pointer-events-auto w-full max-w-lg"><MissionStrip /></div> : (
          <div className="settle text-center [text-shadow:0_1px_8px_#04060c,0_0_3px_#04060c]">
            <h2 className="truncate font-display text-xl leading-tight">{planet.name}</h2>
            <p className="text-sm text-paper/85" data-testid="ground-note">{note}</p>
          </div>
        )}
      </div>
      <Toasts className={`inset-x-4 ${onMission ? 'top-40' : 'top-24'}`} />
      <div className="absolute inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-2 max-[359px]:px-0.5">
        {tray && <div className="panel settle pointer-events-auto w-[min(100%,340px)] p-2"><EggTray planet={planet} onHere={() => placeHere(planet)} /></div>}
        <div ref={first} role="toolbar" aria-label="On the ground" className="panel settle pointer-events-auto flex max-w-full p-1.5 max-[359px]:p-1">
          <Tool label="Go up" icon={<ArrowUp size={21} />} onClick={goUp} />
          {/* Only where there is somebody to use them on. */}
          {anyone > 0 && (
            <>
              <Tool label="Find" icon={<Search size={21} />} onClick={() => nextFamily()} />
              <Tool label={asleep ? 'Tap egg' : 'Hello'} icon={asleep ? <Egg size={21} /> : <Hand size={21} />} disabled={!near} onClick={() => { const a = nearest(); if (a) meet(a); }} />
              <Tool label="Follow" icon={<Footprints size={21} />} pressed={following} disabled={!following && (!near || asleep)} onClick={() => follow(following ? null : nearest())} />
            </>
          )}
          <Tool label={day ? 'Night' : 'Day'} icon={day ? <Moon size={21} /> : <Sun size={21} />} onClick={() => turnSky(!day)} />
          {out && canUseBasket(planet, warmth, completed, discoveries) && <Tool label="Basket" icon={<Egg size={21} />} pressed={tray} onClick={openTray} />}
          <Tool label="Camera" icon={<Camera size={21} />} onClick={() => setPhoto(true)} />
        </div>
      </div>
    </section>
  );
}
