import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ORBIT_FRAGMENT, ORBIT_VERTEX } from '../../shaders/space';
import { hearts } from '../../simulation/hearts';
import { RIPPLES, orbitMusic } from '../../simulation/music';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { sharedUniforms } from '../shared';
import { damp, smoothstep } from '../../utils/math';

const SEGMENTS = 288;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

/** A closed strip: an angle round the star and a side, -1 or 1, for shaders to place. */
export const ribbon = (() => {
  const angle: number[] = [];
  const side: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= SEGMENTS; i++) {
    const a = (i / SEGMENTS) * Math.PI * 2;
    angle.push(a, a);
    side.push(-1, 1);
    if (i < SEGMENTS) {
      const k = i * 2;
      index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(angle.length * 3), 3));
  g.setAttribute('aAngle', new THREE.Float32BufferAttribute(angle, 1));
  g.setAttribute('aSide', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(index);
  return g;
})();

export const Orbit = memo(function Orbit({ id, color }: { id: string; color: string }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ORBIT_VERTEX,
        fragmentShader: ORBIT_FRAGMENT,
        uniforms: {
          uDirect: sharedUniforms.uDirect,
          uA: { value: 1 }, uE: { value: 0 }, uOmega: { value: 0 }, uWidth: { value: 0.001 },
          uAnomaly: { value: 0 }, uSelected: { value: 0 }, uOpacity: { value: 0 },
          uTint: { value: new THREE.Color() }, uBody: { value: new THREE.Vector3() },
          uRipple: { value: Array.from({ length: RIPPLES }, () => new THREE.Vector4()) }, uCalm: { value: 0 },
        },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => { material.uniforms.uTint!.value.set(color).lerp(new THREE.Color('#ffe3b0'), 0.45); }, [color, material]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ camera, size }, dt) => {
    const b = runtime.bodies.get(id);
    if (!b) return;
    const u = material.uniforms;
    const { selectedId, showOrbits } = useUniverse.getState();
    const { view, tuningOrbit } = useUi.getState();
    u.uA!.value = b.semiMajor;
    u.uE!.value = b.eccentricity;
    u.uOmega!.value = b.omega;
    u.uAnomaly!.value = b.anomaly;
    u.uBody!.value.set(b.x, b.z, b.radius);
    // About 1.5 CSS pixels either side of the centre line.
    u.uWidth!.value = (1.5 * 2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height;
    u.uSelected!.value = damp(u.uSelected!.value, selectedId === id ? 1 : 0, 6, dt);
    const visible = showOrbits || (tuningOrbit && selectedId === id);
    // Right beside a world only a few hundred kilometres wide, its own orbit would be a broad band.
    const close = smoothstep(0.006, 0.05, b.radius);
    // Everything but the three worlds in step makes way for them.
    const aside = hearts.current && !hearts.current.ids.includes(id) ? 1 - 0.85 * hearts.quiet : 1;
    u.uOpacity!.value = damp(u.uOpacity!.value, visible ? (view === 'planet' ? 0.45 * close : 1) * aside : 0, 5, dt);
    const ripples = orbitMusic.ripples.get(id);
    u.uRipple!.value.forEach((v: THREE.Vector4, i: number) => {
      const r = ripples?.[i];
      if (r) v.set(r.at, r.age, r.force, r.slow ? 1 : 0);
      else v.z = 0;
    });
    u.uCalm!.value = calm.matches ? 1 : 0;
    if (mesh.current) mesh.current.visible = u.uOpacity!.value > 0.01;
  });

  return <mesh ref={mesh} geometry={ribbon} material={material} frustumCulled={false} raycast={() => null} />;
});
