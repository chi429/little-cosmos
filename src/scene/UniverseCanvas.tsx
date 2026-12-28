import { Canvas, addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useState } from 'react';
import * as THREE from 'three';
import { endHearts, followAgeing, letStarPull } from '../app/actions';
import { endKindling } from '../app/vanishingStar';
import { usePageVisible } from '../hooks/usePageVisible';
import { carryingStep } from '../missions/redGiant';
import { ageing } from '../simulation/ageing';
import { carrier } from '../simulation/carrying';
import { eclipses } from '../simulation/eclipse';
import { firstLights } from '../simulation/firstLights';
import { hearts } from '../simulation/hearts';
import { kindling } from '../simulation/kindling';
import { grips } from '../simulation/pull';
import { ride } from '../simulation/ride';
import { runtime } from '../simulation/runtime';
import { useMissions } from '../store/missionStore';
import { useIsLowQuality } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { useUniverse } from '../store/universeStore';
import { CameraRig, FOV } from './CameraRig';
import { Curtain } from './Curtain';
import { expose } from './exposure';
import { LabelProjector } from './Labels';
import { print } from './print';
import { Belts } from './belts/Belts';
import { Bursts } from './effects/Bursts';
import { CometHandling } from './effects/CometHandling';
import { FallingStar } from './effects/FallingStar';
import { LastBreath } from './effects/LastBreath';
import { Music } from './effects/Music';
import { PostEffects } from './effects/PostEffects';
import { StarDust } from './effects/StarDust';
import { SelectionMarker } from './effects/SelectionMarker';
import { Visitors } from './effects/Visitors';
import { Wreck } from './effects/Wreck';
import { HabitableZone, MissionGoal } from './orbits/HabitableZone';
import { ZoneGrip } from './orbits/ZoneGrip';
import { Carrying } from './orbits/Carrying';
import { Orbit } from './orbits/Orbit';
import { EclipseHandling } from './planets/EclipseHandling';
import { MoonHandling } from './planets/MoonHandling';
import { Moons } from './planets/Moons';
import { CloudSea } from './planets/CloudSea';
import { CrystalHandling } from './planets/CrystalHandling';
import { InsideHandling } from './planets/InsideHandling';
import { NightHandling } from './planets/NightHandling';
import { PlanetBody } from './planets/PlanetBody';
import { SculptHandling } from './planets/SculptHandling';
import { Ride } from './ride/Ride';
import { PortraitRenderer } from './planets/PortraitRenderer';
import { CreatureHandling } from './creatures/CreatureHandling';
import { Meadow } from './creatures/Meadow';
import { Creatures } from './creatures/Creatures';
import { LikenessPainter } from './creatures/LikenessPainter';
import { SongHandling } from './creatures/SongHandling';
import { StrollHandling } from './creatures/StrollHandling';
import { sharedUniforms } from './shared';
import { Finest, Steady } from './Steady';
import { Sky } from './stars/Sky';
import { Star } from './stars/Star';
import { HeldStone } from './stones/HeldStone';
import { StonePainter } from './stones/StonePainter';
import { Stones } from './stones/Stones';

/** Climate runs at 10 Hz, however fast time goes; that is plenty and keeps React quiet. */
const CLIMATE_STEP = 0.1;

/** Time all but stands still while a picture is being framed, land is being shaped, or somebody is out for a walk. */
const CAREFUL_PACE = 0.15;

function Clock() {
  const dpr = useThree((s) => s.viewport.dpr);
  const low = useIsLowQuality();
  useEffect(() => { sharedUniforms.uPixel.value = sharedUniforms.uClose.value = dpr; }, [dpr]);
  useEffect(() => { sharedUniforms.uDirect.value = low ? 1 : 0; }, [low]);
  const [climate] = useState({ due: 0, since: 0 });
  useFrame((_, raw) => {
    const real = Math.min(raw, 0.1);
    if (ageing.current) followAgeing(ageing.advance(real));
    else ageing.share = ageing.colour = null;
    if (kindling.advance(real)) endKindling();
    const { planets, paused, speed, star, mode, tick } = useUniverse.getState();
    const lighting = firstLights.current?.planetId;
    const { photo, sculpting, down, view, realSizes } = useUi.getState();
    // Nobody has to hurry while their star grows old: time all but stops, and the climate holds its breath.
    // A giant has nobody to hurry, and there it matters that everything else goes on.
    const waiting = (!!ageing.current && !ageing.ofGiant) || carryingStep({ mode }, useMissions.getState().progress) !== null;
    ageing.sheltering = waiting;
    const pace = lighting ? firstLights.slow(planets.find((p) => p.id === lighting), speed) : eclipses.slow(photo || sculpting || down || ride.id || waiting ? Math.min(speed, CAREFUL_PACE) : (ageing.pace ?? speed), real);
    const dt = paused ? 0 : real * pace;
    sharedUniforms.uTime.value += real * (paused ? 0.15 : 1);
    if (hearts.advance(real)) endHearts();
    carrier.advance(planets, runtime.bodies, dt, real);
    runtime.advance(planets, dt, real, star, view === 'sizes', hearts.current ? hearts.led : carrier.led, realSizes);
    grips.advance(planets, real);
    climate.due += waiting ? 0 : dt;
    climate.since += real;
    if (climate.due >= CLIMATE_STEP && climate.since >= CLIMATE_STEP) {
      tick(climate.due);
      letStarPull(climate.due);
      climate.due = 0;
      climate.since = 0;
    }
  }, -3);
  return null;
}

/** Hands over the finished picture. It has to be copied in the frame it was drawn, or it comes out blank. */
function Exposure() {
  const get = useThree((s) => s.get);
  useEffect(() => addAfterEffect(() => { expose(get().gl.domElement, (paper, copy) => print(get(), paper, copy)); }), [get]);
  return null;
}

function Worlds() {
  const planets = useUniverse((s) => s.planets);
  return (
    <>
      {planets.map((p, i) => (
        <PlanetBody key={p.id} planet={p} order={runtime.time < 1 ? i : 0} />
      ))}
      {planets.map((p) => <Orbit key={p.id} id={p.id} color={p.color} />)}
    </>
  );
}

export function UniverseCanvas({ onLost }: { onLost: () => void }) {
  const low = useIsLowQuality();
  const visible = usePageVisible();
  const ceiling = Math.min(window.devicePixelRatio || 1, low ? 1.5 : 2);
  // High and Light each start out as sharp as they go.
  const [sharp, setSharp] = useState({ low, sharpness: 1 });
  const sharpness = sharp.low === low ? sharp.sharpness : 1;
  const onSharpness = useCallback((value: number) => setSharp({ low, sharpness: value }), [low]);
  const [open, setOpen] = useState(false);
  // This can't be changed later. The glow smooths edges by itself, but a computer may have to give it up,
  // and on a screen with large pixels it would show.
  const [antialias] = useState(low || window.devicePixelRatio < 1.5);
  const onOpen = useCallback(() => setOpen(true), []);

  return (
    <Canvas
      className="touch-none"
      style={{ position: 'absolute', inset: 0, opacity: open ? 1 : 0, transition: 'opacity .7s ease-out' }}
      dpr={Math.max(0.85, ceiling * (0.6 + 0.4 * sharpness))}
      frameloop={visible && open ? 'always' : 'never'}
      camera={{ fov: FOV, near: 0.1, far: 7600, position: [-38, 58, 92] }}
      gl={{ antialias, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping }}
      onCreated={({ gl }) => {
        gl.setClearColor('#04060c');
        gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost(); });
      }}
      aria-label="Interactive planetary system. Drag to look around, scroll or pinch to zoom, select a world to edit it."
      role="img"
    >
      <Curtain open={open} onOpen={onOpen}>
        <Steady onSharpness={onSharpness} />
        <Finest />
        <Clock />
        <CameraRig />
        <Sky />
        <Star />
        <Worlds />
        <SculptHandling />
        <MoonHandling />
        <EclipseHandling />
        <CometHandling />
        <Music />
        <NightHandling />
        <CrystalHandling /><InsideHandling />
        <Moons />
        <SongHandling /><CreatureHandling /><StrollHandling />
        <CloudSea />
        <Creatures />
        <Meadow />
        <FallingStar />
        <Stones /><HeldStone />
        <Wreck />
        <LastBreath />
        <Visitors />
        <Belts />
        <StarDust />
        <HabitableZone /><MissionGoal />
        <SelectionMarker />
        <Bursts />
        <LabelProjector />
        <ZoneGrip />
        <Carrying />
        <Ride />
        <PortraitRenderer /><LikenessPainter /><StonePainter />
        {!low && <PostEffects />}
        <Exposure />
      </Curtain>
    </Canvas>
  );
}
