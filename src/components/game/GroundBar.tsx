import { ArrowUp, Backpack, Camera, Egg, Footprints, Hand, HandGrab, Moon, ScanEye, Search, Sun } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { canUseBasket, follow, goUp, hushed, isDay, meet, nearest, nextFamily, placeHere, turnSky } from '../../app/wildlife';
import { lookAbout, pickUp, stoneChosen } from '../../app/stones';
import { useInsets } from '../../hooks/useInsets';
import { useScreen } from '../../hooks/useLayout';
import { useMissionStep } from '../../hooks/useMissionStep';
import { MISSIONS } from '../../missions/catalog';
import { DEEP_SKY } from '../../missions/deepSky';
import { FALLEN_STAR } from '../../missions/fallenStar';
import { KINDS } from '../../simulation/creatures';
import { herds } from '../../simulation/herds';
import { hasGround, isGiant } from '../../simulation/planetFactory';
import { hasFinds } from '../../simulation/finds';
import { CARDS } from '../../simulation/materials';
import { stroll } from '../../simulation/stroll';
import { useMissions } from '../../store/missionStore';
import { useAnimalsOut } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useSelectedPlanet, useUniverse, useWarmth } from '../../store/universeStore';
import { EggTray } from './EggTray';
import { Pocket } from './Pocket';
import { MissionStrip } from './MissionPanel';
import { StoneInHand, cardRoom } from './StoneInHand';
import { Toasts } from './Toasts';

/** Who is close by and what they are doing, looked up a few times a second. */
function useCompany() {
  const read = () => {
    const a = nearest();
    return { near: a ? `${a.kind}${a.asleep > 0.5 ? ' asleep' : ''}` : '', following: !!stroll.following, day: isDay(), stone: stoneChosen()?.kind ?? '' as const, anyone: hushed(herds.planetId) ? 0 : herds.families.length };
  };
  const [now, setNow] = useState(read);
  useEffect(() => {
    const t = setInterval(() => setNow((was) => { const is = read(); return (Object.keys(is) as (keyof typeof is)[]).every((k) => is[k] === was[k]) ? was : is; }), 200);
    return () => clearInterval(t);
  }, []);
  return now;
}

function Tool({ ref, label, icon, pressed, ready, disabled, onClick }: { ref?: Ref<HTMLButtonElement>; label: string; icon: ReactNode; pressed?: boolean; ready?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button ref={ref} type="button" aria-pressed={pressed} disabled={disabled} onClick={onClick}
      className={`flex h-14 w-[clamp(44px,13.2vw,68px)] flex-col items-center justify-center gap-1 rounded-xl text-[12.5px] leading-none whitespace-nowrap max-[359px]:text-[11px] transition-colors active:scale-95 disabled:opacity-35 disabled:active:scale-100 ${pressed ? 'bg-raised-2 text-star' : ready ? 'text-star enabled:hover:bg-raised' : 'text-soft enabled:hover:bg-raised enabled:hover:text-paper'}`}>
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
  const held = useUi((s) => s.held);
  const { near, following, day, stone, anyone } = useCompany();
  const { width, height } = useScreen();
  const { status, planetId } = useMissionStep();
  const missionId = useMissions((s) => s.progress.missionId);
  const completed = useMissions((s) => s.completed);
  const discoveries = useMissions((s) => s.discoveries);
  const warmth = useWarmth();
  const mode = useUniverse((s) => s.mode);
  const [tray, setTray] = useState<'eggs' | 'pocket' | null>(null);
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!planet || stroll.planetId !== planet.id) setDown(false); }, [planet, setDown]);
  const lifted = useRef<HTMLButtonElement>(null);
  const holding = !!held;
  const wasHolding = useRef(false);
  useEffect(() => {
    if (aside || holding) { wasHolding.current = holding; return; }
    // Whoever has just put a stone back may want the next one.
    (wasHolding.current ? lifted.current : first.current?.querySelector('button'))?.focus({ preventScroll: true });
    wasHolding.current = false;
  }, [aside, holding]);
  // Once an egg is down, the basket is out of the way of it.
  const eggs = planet?.nests?.length ?? 0;
  const had = useRef(eggs);
  useEffect(() => { if (eggs > had.current) setTray(null); had.current = eggs; }, [eggs]);
  const basketOut = !!planet && out && canUseBasket(planet, warmth, completed, discoveries);
  const underfoot = hasFinds(planet ?? undefined);
  const pocket = underfoot && completed.includes(FALLEN_STAR);
  // On a phone, both sets of tools only fit one above the other.
  const stacked = underfoot && width < 640 && (anyone ? 3 : 0) + (basketOut ? 1 : 0) + (pocket ? 1 : 0) + 5 > 7;
  const room = cardRoom(width, height);
  useInsets(56, held ? room.right : 0, held ? room.bottom : stacked ? 140 : 84, 0, 'down');
  if (!planet) return null;

  const onMission = mode === 'discovery' && status === 'active' && planetId === planet.id && !!MISSIONS[missionId];
  const asleep = near.endsWith('asleep');
  const kind = near.split(' ')[0] as keyof typeof KINDS | '';
  const note = basket ? `Tap ${KINDS[basket].where} to put the egg down.`
    : asleep ? 'Tap the egg and see who is in.'
      : stone ? `${CARDS[stone].name}. Tap it again, or pick it up.`
      : kind ? 'Tap anyone to say hello.'
        : isGiant(planet.type) && out && !anyone && !completed.includes(DEEP_SKY) ? 'Listen. Somebody is singing, a long way down.'
          : planet.type === 'crystal' && !anyone ? `Tap the faces and hear them ring.${out ? ' Somebody may be listening.' : ''}`
            : `Drag to ${hasGround(planet.type) ? 'walk' : 'float'} and look round. ${underfoot ? 'Tap a stone and hear it ring.' : 'Tap somewhere to go there.'}`;
  const openTray = (which: 'eggs' | 'pocket') => { setBasket(null); setTray(tray === which ? null : which); };
  return (
    <section aria-label={`On ${planet.name}`} inert={aside} className={`pointer-events-none absolute inset-0 z-20 transition-opacity select-none ${aside ? 'opacity-0 duration-300' : 'duration-700'}`}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-void/60 to-transparent" />
      <div className="absolute inset-x-3 top-[max(12px,env(safe-area-inset-top))] flex justify-center">
        {onMission ? <div className={`settle pointer-events-auto w-full max-w-lg ${held && room.beside ? 'mr-auto' : ''}`} style={held && room.beside ? { maxWidth: width - room.right - 24 } : undefined}><MissionStrip /></div> : (
          <div className={`settle text-center transition-opacity duration-300 ${held ? 'opacity-0' : ''} [text-shadow:0_1px_8px_#04060c,0_0_3px_#04060c]`}>
            <h2 className="truncate font-display text-xl leading-tight">{planet.name}</h2>
            <p className="text-sm text-paper/85" data-testid="ground-note">{note}</p>
          </div>
        )}
      </div>
      <Toasts className={`inset-x-4 ${onMission ? 'top-40' : 'top-24'}`} />
      {held ? <StoneInHand key={`${held.kind} ${held.own}`} held={held} /> : (
        <div className="absolute inset-x-0 bottom-[max(12px,env(safe-area-inset-bottom))] flex flex-col items-center gap-2 px-2 max-[359px]:px-0.5">
          {tray && <div className="panel settle pointer-events-auto w-[min(100%,360px)] p-2">{tray === 'eggs' ? <EggTray planet={planet} onHere={() => placeHere(planet)} /> : <Pocket />}</div>}
          <div ref={first} role="toolbar" aria-label="On the ground" className={`panel settle pointer-events-auto flex max-w-full p-1.5 max-[359px]:p-1 ${stacked ? 'flex-wrap justify-center' : ''}`}>
            <Tool label="Go up" icon={<ArrowUp size={21} />} onClick={goUp} />
            {/* Only where there is somebody to use them on. */}
            {anyone > 0 && (
              <>
                <Tool label="Find" icon={<Search size={21} />} onClick={() => nextFamily()} />
                <Tool label={asleep ? 'Tap egg' : 'Hello'} icon={asleep ? <Egg size={21} /> : <Hand size={21} />} disabled={!near} onClick={() => { const a = nearest(); if (a) meet(a); }} />
                <Tool label="Follow" icon={<Footprints size={21} />} pressed={following} disabled={!following && (!near || asleep)} onClick={() => follow(following ? null : nearest())} />
              </>
            )}
            {underfoot && (
              <span className={`flex ${stacked ? 'order-first w-full justify-center' : ''}`}>
                <Tool label="Look" icon={<ScanEye size={21} />} onClick={lookAbout} />
                <Tool ref={lifted} label="Pick up" icon={<HandGrab size={21} />} ready={!!stone} onClick={() => pickUp()} />
                {pocket && <Tool label="Pocket" icon={<Backpack size={21} />} pressed={tray === 'pocket'} onClick={() => openTray('pocket')} />}
              </span>
            )}
            <Tool label={day ? 'Night' : 'Day'} icon={day ? <Moon size={21} /> : <Sun size={21} />} onClick={() => turnSky(!day)} />
            {basketOut && <Tool label="Basket" icon={<Egg size={21} />} pressed={tray === 'eggs'} onClick={() => openTray('eggs')} />}
            <Tool label="Camera" icon={<Camera size={21} />} onClick={() => setPhoto(true)} />
          </div>
        </div>
      )}
    </section>
  );
}
