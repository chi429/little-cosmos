import { PerformanceMonitor } from '@react-three/drei';
import { Canvas, addAfterEffect, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { endHearts } from '../app/actions';
import { usePageVisible } from '../hooks/usePageVisible';
import { eclipses } from '../simulation/eclipse';
import { firstLights } from '../simulation/firstLights';
import { hearts } from '../simulation/hearts';
import { runtime } from '../simulation/runtime';
import { useIsLowQuality } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { useUniverse } from '../store/universeStore';
import { CameraRig, FOV } from './CameraRig';
import { expose } from './exposure';
import { LabelProjector } from './Labels';
import { Belts } from './belts/Belts';
import { Bursts } from './effects/Bursts';
import { CometHandling } from './effects/CometHandling';
import { Music } from './effects/Music';
import { PostEffects } from './effects/PostEffects';
import { SelectionMarker } from './effects/SelectionMarker';
import { Visitors } from './effects/Visitors';
import { Wreck } from './effects/Wreck';
import { HabitableZone, MissionGoal } from './orbits/HabitableZone';
import { ZoneGrip } from './orbits/ZoneGrip';
import { Orbit } from './orbits/Orbit';
import { EclipseHandling } from './planets/EclipseHandling';
import { MoonHandling } from './planets/MoonHandling';
import { Moons } from './planets/Moons';
import { CrystalHandling } from './planets/CrystalHandling';
import { NightHandling } from './planets/NightHandling';
import { PlanetBody } from './planets/PlanetBody';
import { SculptHandling } from './planets/SculptHandling';
import { PortraitRenderer } from './planets/PortraitRenderer';
import { sharedUniforms } from './shared';
import { Sky } from './stars/Sky';
import { Star } from './stars/Star';

/** Climate runs at 10 Hz; that is plenty and keeps React quiet. */
const CLIMATE_STEP = 0.1;

/** Time all but stands still while a picture is being framed, or land is being shaped. */
const CAREFUL_PACE = 0.15;

function Clock() {
  const dpr = useThree((s) => s.viewport.dpr);
  const low = useIsLowQuality();
  useEffect(() => { sharedUniforms.uPixel.value = dpr; }, [dpr]);
  useEffect(() => { sharedUniforms.uDirect.value = low ? 1 : 0; }, [low]);
  const [climate] = useState({ due: 0 });
  useFrame((_, raw) => {
    const real = Math.min(raw, 0.1);
    const { planets, paused, speed, star, tick } = useUniverse.getState();
    const lighting = firstLights.current?.planetId;
    const { photo, sculpting, view, realSizes } = useUi.getState();
    const pace = lighting ? firstLights.slow(planets.find((p) => p.id === lighting), speed) : eclipses.slow(photo || sculpting ? Math.min(speed, CAREFUL_PACE) : speed, real);
    const dt = paused ? 0 : real * pace;
    sharedUniforms.uTime.value += real * (paused ? 0.15 : 1);
    if (hearts.advance(real)) endHearts();
    runtime.advance(planets, dt, real, star, view === 'sizes', hearts.led, realSizes);
    climate.due += dt;
    if (climate.due >= CLIMATE_STEP) {
      tick(climate.due);
      climate.due = 0;
    }
  }, -3);
  return null;
}

/** Hands over the finished picture. It has to be copied in the frame it was drawn, or it comes out blank. */
function Exposure() {
  const gl = useThree((s) => s.gl);
  useEffect(() => addAfterEffect(() => { expose(gl.domElement); }), [gl]);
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
  const [factor, setFactor] = useState(1);

  return (
    <Canvas
      className="touch-none"
      style={{ position: 'absolute', inset: 0 }}
      dpr={Math.max(0.85, ceiling * (0.6 + 0.4 * factor))}
      frameloop={visible ? 'always' : 'never'}
      camera={{ fov: FOV, near: 0.1, far: 7600, position: [-38, 58, 92] }}
      gl={{ antialias: low, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping }}
      onCreated={({ gl }) => {
        gl.setClearColor('#04060c');
        gl.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); onLost(); });
      }}
      aria-label="Interactive planetary system. Drag to look around, scroll or pinch to zoom, select a world to edit it."
      role="img"
    >
      <PerformanceMonitor factor={1} step={0.2} onChange={({ factor: f }) => setFactor(f)} />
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
      <CrystalHandling />
      <Moons />
      <Wreck />
      <Visitors />
      <Belts />
      <HabitableZone /><MissionGoal />
      <SelectionMarker />
      <Bursts />
      <LabelProjector />
      <ZoneGrip />
      <PortraitRenderer />
      {!low && <PostEffects />}
      <Exposure />
    </Canvas>
  );
}
