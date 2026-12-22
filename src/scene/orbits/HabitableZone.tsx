import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ZONE_FRAGMENT, ZONE_VERTEX } from '../../shaders/space';
import { habitableZone } from '../../simulation/habitability';
import { auToScene } from '../../simulation/orbitalPhysics';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { sharedUniforms } from '../shared';

const disc = new THREE.RingGeometry(6, 34, 180, 1);

export function HabitableZone() {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ZONE_VERTEX, fragmentShader: ZONE_FRAGMENT,
        uniforms: { uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect, uInner: { value: 12 }, uOuter: { value: 16 }, uOpacity: { value: 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, dt) => {
    const { planets, selectedId, showHabitableZone } = useUniverse.getState();
    const { tuningOrbit } = useUi.getState();
    // The zone depends on a world's air, so show the one being looked at.
    const zone = habitableZone(planets.find((p) => p.id === selectedId)?.atmosphere);
    const u = material.uniforms;
    u.uInner!.value = damp(u.uInner!.value, auToScene(zone.inner), 5, dt);
    u.uOuter!.value = damp(u.uOuter!.value, auToScene(zone.outer), 5, dt);
    u.uOpacity!.value = damp(u.uOpacity!.value, showHabitableZone || tuningOrbit ? 1 : 0, 5, dt);
    if (mesh.current) mesh.current.visible = u.uOpacity!.value > 0.01;
  });
  return <mesh ref={mesh} geometry={disc} material={material} rotation-x={-Math.PI / 2} position-y={-0.02} raycast={() => null} />;
}
