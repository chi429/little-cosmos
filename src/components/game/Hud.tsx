import { X } from 'lucide-react';
import { closeInspector } from '../../app/actions';
import { useInsets } from '../../hooks/useInsets';
import { useLayout } from '../../hooks/useLayout';
import { useViewportHeight } from '../../hooks/useViewportHeight';
import { ENVIRONMENT_COPY, environmentState, surfaceTemperature } from '../../simulation/habitability';
import { useUi } from '../../store/uiStore';
import { useSelectedPlanet, useUniverse } from '../../store/universeStore';
import { BottomSheet, sheetHeight } from '../mobile/BottomSheet';
import { IconButton } from '../ui/Button';
import { MissionPanel, MissionStrip } from './MissionPanel';
import { InspectorPortrait, PlanetControls, PlanetHeading } from './PlanetInspector';
import { PlanetNavigator } from './PlanetNavigator';
import { SimulationControls } from './SimulationControls';
import { Toasts } from './Toasts';
import { MobileTopBar, TopBar } from './TopBar';

function DesktopHud() {
  const planet = useSelectedPlanet();
  const mission = useUniverse((s) => s.mode === 'discovery');
  useInsets(70, planet ? 372 : 0, 96, mission ? 200 : 0);
  return (
    <>
      <TopBar />
      {mission && <div className="pointer-events-auto absolute top-22 left-5 w-[300px]"><MissionPanel /></div>}
      {planet && (
        <aside aria-label="Planet inspector" className="panel settle pointer-events-auto absolute top-22 right-5 bottom-5 flex w-[352px] flex-col overflow-hidden">
          <div className="flex items-start gap-1 pt-4 pr-3 pl-3">
            <InspectorPortrait planetId={planet.id} className="-my-2 size-[132px] shrink-0" />
            <div className="min-w-0 flex-1 pt-4"><PlanetHeading planet={planet} /></div>
          </div>
          <IconButton label="Close inspector" className="absolute top-2 right-2" onClick={closeInspector}><X size={18} /></IconButton>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto px-5 pt-3 pb-5"><PlanetControls planet={planet} /></div>
        </aside>
      )}
      <div className={`absolute bottom-5 left-5 flex items-end gap-3 ${planet ? 'right-[392px]' : 'right-5'}`}>
        <div className="panel pointer-events-auto shrink-0"><SimulationControls /></div>
        <div className="panel pointer-events-auto min-w-0 overflow-hidden"><PlanetNavigator /></div>
      </div>
      <Toasts className="inset-x-0 top-22" />
    </>
  );
}

function SheetHeading() {
  const planet = useSelectedPlanet();
  const sheet = useUi((s) => s.sheet);
  if (!planet) return null;
  if (sheet === 'collapsed')
    return (
      <button type="button" onClick={() => useUi.getState().setSheet('half')} className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
        <InspectorPortrait planetId={planet.id} className="size-12 shrink-0" />
        <span className="min-w-0"><span className="block truncate font-display text-lg leading-tight">{planet.name}</span>
          <span className="block truncate text-sm text-soft">{ENVIRONMENT_COPY[environmentState(planet)].label}, {Math.round(surfaceTemperature(planet))}°C</span></span>
      </button>
    );
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <InspectorPortrait planetId={planet.id} className="size-20 shrink-0" />
      <PlanetHeading planet={planet} />
    </div>
  );
}

function PortraitHud() {
  const planet = useSelectedPlanet();
  const mission = useUniverse((s) => s.mode === 'discovery');
  const sheet = useUi((s) => s.sheet);
  const viewport = useViewportHeight();
  const sheetPx = planet ? sheetHeight(sheet, viewport) : 0;
  const docked = !planet || sheet === 'collapsed';
  // A fully open sheet frames the scene as if it were half open.
  useInsets(mission ? 140 : 60, 0, docked ? sheetPx + 150 : sheetHeight('half', viewport), 0);
  return (
    <>
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 mx-auto flex max-w-[560px] flex-col gap-2 pt-[max(10px,env(safe-area-inset-top))] pr-[max(12px,env(safe-area-inset-right))] pl-[max(12px,env(safe-area-inset-left))] [&>*]:pointer-events-auto">
        <MobileTopBar />
        {mission && <MissionStrip />}
      </div>
      <div
        className={`pointer-events-none absolute inset-x-0 mx-auto flex max-w-[560px] flex-col items-center gap-2 px-3 transition-opacity duration-200 ${docked ? '' : 'invisible opacity-0'}`}
        style={{ bottom: `calc(${sheetPx + 10}px + ${planet ? '0px' : 'env(safe-area-inset-bottom)'})` }}
      >
        <div className="panel pointer-events-auto"><SimulationControls compact /></div>
        <div className="panel pointer-events-auto max-w-full overflow-hidden"><PlanetNavigator compact /></div>
      </div>
      {planet && <BottomSheet viewport={viewport} onClose={closeInspector} header={<SheetHeading />}><PlanetControls planet={planet} /></BottomSheet>}
      <Toasts className="inset-x-4 top-36" />
    </>
  );
}

function LandscapeHud() {
  const planet = useSelectedPlanet();
  const mission = useUniverse((s) => s.mode === 'discovery');
  useInsets(50, planet ? 300 : 0, 70, 0);
  return (
    <>
      <div className={`pointer-events-none absolute top-0 left-0 z-20 flex items-start gap-3 pt-2 pl-[max(12px,env(safe-area-inset-left))] ${planet ? 'right-[312px]' : 'right-3'} [&>*]:pointer-events-auto`}>
        <div className={`shrink-0 ${planet ? '' : 'w-64'}`}><MobileTopBar menuSide="left" hideName={!!planet} /></div>
        {mission && <div className="ml-auto max-w-sm min-w-0 flex-1"><MissionStrip /></div>}
      </div>
      <div className={`absolute bottom-[max(8px,env(safe-area-inset-bottom))] left-[max(12px,env(safe-area-inset-left))] flex items-end gap-2 ${planet ? 'right-[312px]' : 'right-3'}`}>
        <div className="panel pointer-events-auto shrink-0"><SimulationControls compact /></div>
        <div className="panel pointer-events-auto min-w-0 overflow-hidden"><PlanetNavigator compact /></div>
      </div>
      {planet && (
        <aside aria-label="Planet inspector" className="settle pointer-events-auto absolute inset-y-0 right-0 z-20 flex w-[300px] flex-col border-l border-line bg-ink pr-[env(safe-area-inset-right)]">
          <div className="flex items-center gap-1 px-2 pt-2">
            <InspectorPortrait planetId={planet.id} className="size-16 shrink-0" />
            <PlanetHeading planet={planet} />
            <IconButton label="Close inspector" className="self-start" onClick={closeInspector}><X size={18} /></IconButton>
          </div>
          <div className="scroll-quiet min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-5"><PlanetControls planet={planet} /></div>
        </aside>
      )}
      <Toasts className="inset-x-4 top-24" />
    </>
  );
}

export function Hud() {
  const layout = useLayout();
  return (
    <div className="pointer-events-none absolute inset-0" data-layout={layout}>
      {layout === 'desktop' ? <DesktopHud /> : layout === 'portrait' ? <PortraitHud /> : <LandscapeHud />}
    </div>
  );
}
