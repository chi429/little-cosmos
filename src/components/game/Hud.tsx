import { riding, useRide } from '../../simulation/ride';
import { X } from 'lucide-react';
import { closeInspector } from '../../app/actions';
import { useInsets } from '../../hooks/useInsets';
import { useLayout, useNarrow } from '../../hooks/useLayout';
import { useViewportHeight } from '../../hooks/useViewportHeight';
import { ENVIRONMENT_COPY, environmentState, surfaceTemperature } from '../../simulation/habitability';
import { liningUp } from '../../missions/twoMoons';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { STAR_INFO } from '../../simulation/stars';
import { chosenSun, useSelectedBelt, useSelectedPlanet, useUniverse, useWarmth } from '../../store/universeStore';
import { BottomSheet, sheetHeight } from '../mobile/BottomSheet';
import { IconButton } from '../ui/Button';
import { BeltControls, BeltGlyph, BeltHeading, beltSpan } from './BeltInspector';
import { MissionPanel, MissionStrip } from './MissionPanel';
import { InspectorPortrait, PlanetControls, PlanetHeading } from './PlanetInspector';
import { PlanetNavigator } from './PlanetNavigator';
import { ScopeSwitch, useWideSystem } from './ScopeSwitch';
import { SimulationControls } from './SimulationControls';
import { SizesBanner } from './SizesBanner';
import { CometBanner, VisitorBanner } from './Visitors';
import { StarControls, StarGlyph, StarHeading } from './StarInspector';
import { Toasts } from './Toasts';
import { MobileTopBar, TopBar } from './TopBar';

/** What the inspector shows: a planet, a belt, the star or nothing. */
function useInspected() {
  const planet = useSelectedPlanet();
  const belt = useSelectedBelt();
  const star = useUniverse((s) => (s.starSelected ? chosenSun(s) : null));
  const warmth = useWarmth();
  // With moons to line up by hand, the sky needs all the room there is.
  const progress = useMissions((s) => s.progress);
  const lining = useUniverse((s) => liningUp(s, progress) !== null);
  const close = useUi((s) => s.view === 'planet');
  if (lining && close) return null;
  if (planet)
    return {
      label: 'Planet inspector',
      name: planet.name,
      summary: `${ENVIRONMENT_COPY[environmentState(planet, warmth)].label}, ${Math.round(surfaceTemperature(planet, warmth))}°C`,
      picture: (className: string) => <InspectorPortrait planetId={planet.id} className={className} />,
      heading: <PlanetHeading planet={planet} />,
      controls: <PlanetControls planet={planet} />,
    };
  if (belt)
    return {
      label: 'Belt inspector',
      name: belt.name,
      summary: `Asteroid belt, ${beltSpan(belt)}`,
      picture: (className: string) => <BeltGlyph color={belt.color} className={className} />,
      heading: <BeltHeading belt={belt} />,
      controls: <BeltControls belt={belt} />,
    };
  if (star)
    return {
      label: 'Star inspector',
      name: STAR_INFO[star.type].label,
      summary: STAR_INFO[star.type].blurb,
      picture: (className: string) => <StarGlyph star={star} className={className} />,
      heading: <StarHeading star={star} />,
      controls: <StarControls />,
    };
  return null;
}

/** What to say about an unusual view. It takes the mission's place while it lasts. */
function useBanner() {
  const view = useUi((s) => s.view);
  const throwing = useUi((s) => s.throwing);
  const realSizes = useUi((s) => s.realSizes);
  return view === 'sizes' ? SizesBanner : view === 'visitor' ? VisitorBanner : throwing ? CometBanner : realSizes ? SizesBanner : null;
}

function DesktopHud() {
  const inspected = useInspected();
  const Banner = useBanner();
  const mission = useUniverse((s) => s.mode === 'discovery') && !Banner;
  // On a tablet the panel leaves too little room for both bars at full size.
  const tight = useNarrow(960, inspected ? 412 : 40);
  const wide = useWideSystem();
  useInsets(Banner ? 154 : 70, inspected ? 372 : 0, wide ? 148 : 96, mission ? 200 : 0);
  return (
    <>
      <TopBar />
      {mission && <div className="pointer-events-auto absolute top-22 left-5 w-[300px]"><MissionPanel /></div>}
      {Banner && (
        <div className={`absolute top-22 flex justify-center left-5 ${inspected ? 'right-[392px]' : 'right-5'}`}>
          <Banner className="max-w-md" />
        </div>
      )}
      {inspected && (
        <aside aria-label={inspected.label} className="panel settle pointer-events-auto absolute top-22 right-5 bottom-5 flex w-[352px] flex-col overflow-hidden">
          <div className="flex items-start gap-1 pt-4 pr-3 pl-3">
            {inspected.picture('-my-2 size-[132px] shrink-0')}
            <div className="min-w-0 flex-1 pt-4">{inspected.heading}</div>
          </div>
          <IconButton label="Close inspector" className="absolute top-2 right-2" onClick={closeInspector}><X size={18} /></IconButton>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-5">{inspected.controls}</div>
        </aside>
      )}
      {wide && <ScopeSwitch className="absolute bottom-26 left-5" />}
      <div className={`absolute bottom-5 left-5 flex items-end gap-3 ${inspected ? 'right-[392px]' : 'right-5'}`}>
        <div className="panel pointer-events-auto shrink-0"><SimulationControls compact={tight} camera /></div>
        <div className="panel pointer-events-auto min-w-0 overflow-hidden"><PlanetNavigator compact={tight} /></div>
      </div>
      <Toasts className={`inset-x-0 ${Banner ? 'top-40' : 'top-22'}`} />
    </>
  );
}

function SheetHeading({ inspected }: { inspected: NonNullable<ReturnType<typeof useInspected>> }) {
  const sheet = useUi((s) => s.sheet);
  if (sheet === 'collapsed')
    return (
      <button type="button" onClick={() => useUi.getState().setSheet('half')} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
        {inspected.picture('size-12 shrink-0')}
        <span className="min-w-0"><span className="block truncate font-display text-lg leading-tight">{inspected.name}</span>
          <span className="block truncate text-sm text-soft">{inspected.summary}</span></span>
      </button>
    );
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {inspected.picture('size-20 shrink-0')}
      {inspected.heading}
    </div>
  );
}

function PortraitHud() {
  const inspected = useInspected();
  const banner = useBanner();
  const sheet = useUi((s) => s.sheet);
  const viewport = useViewportHeight();
  const sheetPx = inspected ? sheetHeight(sheet, viewport) : 0;
  const docked = !inspected || sheet === 'collapsed';
  // Close up, the world needs the room more, and the ruler at the top is still a way back.
  const close = useUi((s) => s.view === 'planet' || s.view === 'star');
  const Banner = banner === SizesBanner && close && !docked ? null : banner;
  const mission = useUniverse((s) => s.mode === 'discovery') && !Banner;
  // A fully open sheet frames the scene as if it were half open.
  const wide = useWideSystem();
  useInsets((mission ? 140 : 60) + (Banner === SizesBanner ? 118 : Banner ? 76 : 0), 0, docked ? sheetPx + (wide ? 208 : 150) : sheetHeight('half', viewport), 0);
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex max-w-[560px] flex-col gap-2 pt-[max(10px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] pl-[max(12px,env(safe-area-inset-left))] [&>*]:pointer-events-auto">
        <MobileTopBar ruler={!docked} />
        {mission && <MissionStrip />}
        {Banner && <Banner />}
      </div>
      <div
        className={`pointer-events-none absolute inset-x-0 mx-auto flex max-w-[560px] flex-col items-center gap-2 px-3 transition-opacity duration-200 ${docked ? '' : 'invisible opacity-0'}`}
        style={{ bottom: `calc(${sheetPx + 10}px + ${inspected ? '0px' : 'env(safe-area-inset-bottom)'})` }}
      >
        {wide && <ScopeSwitch />}
        <div className="panel pointer-events-auto"><SimulationControls compact /></div>
        <div className="panel pointer-events-auto max-w-full overflow-hidden"><PlanetNavigator compact /></div>
      </div>
      {inspected && <BottomSheet label={inspected.label} viewport={viewport} onClose={closeInspector} header={<SheetHeading inspected={inspected} />}>{inspected.controls}</BottomSheet>}
      <Toasts className="inset-x-4 top-36" />
    </>
  );
}

function LandscapeHud() {
  const inspected = useInspected();
  const Banner = useBanner();
  const mission = useUniverse((s) => s.mode === 'discovery') && !Banner;
  const wide = useWideSystem();
  useInsets(Banner ? 70 : 50, inspected ? 300 : 0, Banner ? 104 : 70, 0);
  return (
    <>
      <div className={`pointer-events-none absolute top-0 left-0 z-20 flex items-start gap-3 pt-2 pl-[max(12px,env(safe-area-inset-left))] ${inspected ? 'right-[312px]' : 'right-3'} [&>*]:pointer-events-auto`}>
        <div className={`shrink-0 ${inspected ? '' : 'w-64'}`}><MobileTopBar menuSide="left" hideName={!!inspected} /></div>
        {Banner && <Banner className="ml-auto max-w-md flex-1" />}
        {mission && <div className="ml-auto max-w-sm min-w-0 flex-1"><MissionStrip /></div>}
      </div>
      {wide && <ScopeSwitch className="absolute bottom-[calc(max(8px,env(safe-area-inset-bottom))+84px)] left-[max(12px,env(safe-area-inset-left))]" />}
      <div className={`absolute bottom-[max(8px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))] flex items-end gap-2 ${inspected ? 'right-[312px]' : 'right-3'}`}>
        <div className="panel pointer-events-auto shrink-0"><SimulationControls compact /></div>
        <div className="panel pointer-events-auto min-w-0 overflow-hidden"><PlanetNavigator compact /></div>
      </div>
      {inspected && (
        <aside aria-label={inspected.label} className="settle pointer-events-auto absolute inset-y-0 right-0 z-20 flex w-[300px] flex-col border-l border-line bg-ink pr-[env(safe-area-inset-right)]">
          <div className="flex items-center gap-1 px-2 pt-2">
            {inspected.picture('size-16 shrink-0')}
            {inspected.heading}
            <IconButton label="Close inspector" className="self-start" onClick={closeInspector}><X size={18} /></IconButton>
          </div>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-5">{inspected.controls}</div>
        </aside>
      )}
      <Toasts className="inset-x-4 top-24" />
    </>
  );
}

export function Hud() {
  const layout = useLayout();
  const inside = useRide(riding);
  const aside = useUi((s) => s.spectacle || s.photo || s.sculpting || s.down) || inside;
  const comparing = useUi((s) => s.view === 'sizes');
  return (
    <div className={`pointer-events-none absolute inset-0 transition-opacity ${aside ? 'opacity-0 duration-300' : 'duration-700'}`} data-layout={layout} inert={aside}>
      {/* The star's edge can be behind the title, and it is very bright. */}
      {comparing && <div className={`settle absolute inset-x-0 top-0 bg-gradient-to-b from-void via-void/80 to-transparent ${layout === 'desktop' ? 'h-28' : 'h-18'}`} />}
      {layout === 'desktop' ? <DesktopHud /> : layout === 'portrait' ? <PortraitHud /> : <LandscapeHud />}
    </div>
  );
}
