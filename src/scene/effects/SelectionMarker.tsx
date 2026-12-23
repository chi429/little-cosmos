import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CORONA_VERTEX, MARKER_FRAGMENT } from '../../shaders/space';
import { ringScale } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp, smoothstep } from '../../utils/math';
import { quad, sharedUniforms } from '../shared';

/** A slow bracket around the chosen world; it bows out during close-ups. */
export function SelectionMarker() {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORONA_VERTEX, fragmentShader: MARKER_FRAGMENT,
        uniforms: { uTime: sharedUniforms.uTime, uSize: { value: 1 }, uOpacity: { value: 0 } },
        transparent: true, depthWrite: false, depthTest: false,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera, size }, dt) => {
    if (!mesh.current) return;
    const { selectedId, planets } = useUniverse.getState();
    const b = selectedId ? runtime.bodies.get(selectedId) : undefined;
    const u = material.uniforms;
    let goal = 0;
    if (b) {
      mesh.current.position.set(b.x, b.y, b.z);
      const dist = camera.position.distanceTo(mesh.current.position);
      const px = (2 * dist * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height;
      const p = planets.find((x) => x.id === selectedId);
      const reach = p?.rings ? 2.6 * ringScale(p) : 1.45;
      const want = Math.max(b.radius * reach, px * 20) * 2.15;
      u.uSize!.value = u.uOpacity!.value < 0.02 ? want * 1.6 : damp(u.uSize!.value, want, 7, dt);
      // Around anything large in the line-up it would run into the neighbours; the name lights up instead.
      const { view, photo } = useUi.getState();
      const crowds = view === 'sizes' && (p?.rings || b.radius / px > 24);
      goal = view === 'planet' || crowds || photo ? 0 : 0.75 * smoothstep(8, 16, dist / b.radius);
    }
    u.uOpacity!.value = damp(u.uOpacity!.value, goal, 7, dt);
    mesh.current.visible = u.uOpacity!.value > 0.01;
  });
  return <mesh ref={mesh} geometry={quad} material={material} frustumCulled={false} renderOrder={5} raycast={() => null} />;
}
