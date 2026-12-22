import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ZONE_FRAGMENT, ZONE_VERTEX } from '../../shaders/space';
import { useMissionStep } from '../../hooks/useMissionStep';
import { habitableZone } from '../../simulation/habitability';
import { auToScene } from '../../simulation/orbitalPhysics';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { sharedUniforms } from '../shared';

const disc = new THREE.RingGeometry(6, 34, 180, 1);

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
      u.uInner!.value = damp(u.uInner!.value, auToScene(band.range[0]), 5, dt);
      u.uOuter!.value = damp(u.uOuter!.value, auToScene(band.range[1]), 5, dt);
    }
    u.uOpacity!.value = damp(u.uOpacity!.value, band?.shown ? 1 : 0, 5, dt);
    if (mesh.current) mesh.current.visible = u.uOpacity!.value > 0.01;
  });
  return <mesh ref={mesh} geometry={disc} material={material} rotation-x={-Math.PI / 2} position-y={goal ? -0.01 : -0.02} raycast={() => null} />;
}

const readZone = (): Band => {
  const { planets, selectedId, showHabitableZone } = useUniverse.getState();
  // The zone depends on a world's air, so show the one being looked at.
  const zone = habitableZone(planets.find((p) => p.id === selectedId)?.atmosphere);
  return { range: [zone.inner, zone.outer], shown: showHabitableZone || useUi.getState().tuningOrbit };
};
export const HabitableZone = () => <OrbitBand read={readZone} />;

/** Where the current mission wants its world to be. */
export function MissionGoal() {
  const { highlight, target } = useMissionStep();
  const range = highlight === 'distance' ? target : undefined;
  return <OrbitBand goal read={() => (range ? { range, shown: true } : null)} />;
}
