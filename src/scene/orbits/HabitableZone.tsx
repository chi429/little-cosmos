import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ZONE_FRAGMENT, ZONE_VERTEX } from '../../shaders/space';
import { useMissionStep } from '../../hooks/useMissionStep';
import { carryingStep } from '../../missions/redGiant';
import { ageing } from '../../simulation/ageing';
import { habitableZone } from '../../simulation/habitability';
import { auToScene } from '../../simulation/orbitalPhysics';
import { runtime } from '../../simulation/runtime';
import { isDark, isHanded } from '../../simulation/stars';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { currentWarmth, useUniverse, zoneOf } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { sharedUniforms } from '../shared';
import { ribbon } from './Orbit';

interface Band { range: readonly [number, number]; shown: boolean }

/** A flat ring between two orbits. Goal bands are gold; the climate one runs warm to cold. */
function OrbitBand({ read, goal }: { read: () => Band | null; goal?: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ZONE_VERTEX, fragmentShader: ZONE_FRAGMENT,
        uniforms: { uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect, uInner: { value: 12 }, uOuter: { value: 16 }, uOpacity: { value: 0 }, uGoal: { value: goal ? 1 : 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }),
    [goal],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, dt) => {
    const band = read();
    const u = material.uniforms;
    if (band) {
      const { star } = useUniverse.getState();
      // Right beside the black hole itself is inside the circle of whatever goes round that.
      const room = isHanded(band.range[1], star) ? 0 : runtime.room(star);
      // Close behind a finger, and unhurried otherwise.
      const pace = useUi.getState().holdingZone ? 24 : 5;
      u.uInner!.value = damp(u.uInner!.value, auToScene(band.range[0], room), pace, dt);
      u.uOuter!.value = damp(u.uOuter!.value, auToScene(band.range[1], room), pace, dt);
    }
    // Guides are for playing with, not for the album.
    const shown = !!band?.shown && !useUi.getState().photo && !useUi.getState().down && !runtime.gathered;
    u.uOpacity!.value = damp(u.uOpacity!.value, shown ? 1 : 0, 5, dt);
    if (mesh.current) mesh.current.visible = u.uOpacity!.value > 0.01;
  });
  return <mesh ref={mesh} geometry={ribbon} material={material} frustumCulled={false} position-y={goal ? -0.01 : -0.02} raycast={() => null} />;
}

const readZone = (): Band => {
  const u = useUniverse.getState();
  const { view, tuningOrbit, carrying } = useUi.getState();
  const held = carrying && u.planets.find((p) => p.id === carrying);
  const zone = held ? habitableZone(held.atmosphere, currentWarmth()) : zoneOf(u);
  // It sweeps outwards as a star swells, and stays for as long as there is somebody to bring into it.
  const calling = ageing.current ? ageing.calling : view === 'system' && carryingStep(u, useMissions.getState().progress) !== null;
  // It can be moved from the star's panel, so it shows for as long as that is open.
  // Nothing is warm enough round a black hole, however close.
  return { range: [zone.inner, zone.outer], shown: !isDark(u.star) && ((u.showHabitableZone && (!ageing.current || ageing.calling)) || calling || tuningOrbit || (u.starSelected && view === 'system')) };
};
export const HabitableZone = () => <OrbitBand read={readZone} />;

/** Where the current mission wants its world to be. */
export function MissionGoal() {
  const { highlight, target } = useMissionStep();
  const range = highlight === 'distance' ? target : undefined;
  return <OrbitBand goal read={() => (range ? { range, shown: true } : null)} />;
}
