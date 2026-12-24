import { useFrame } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ORBIT_FRAGMENT, ORBIT_VERTEX } from '../../shaders/space';
import { hearts } from '../../simulation/hearts';
import { RIPPLES, orbitMusic } from '../../simulation/music';
import { closestOnOrbit } from '../../simulation/orbitalPhysics';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { pixelAt } from '../lens';
import { sharedUniforms } from '../shared';
import { damp, smoothstep } from '../../utils/math';

const SEGMENTS = 288;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** Pieces of an orbit no longer than this share of how far away they are look smooth. */
const FINE = 0.35;

/** How tightly corners have to gather for the closest pieces of an orbit to be fine enough: see the shader. */
function gathering(size: number, away: number) {
  const times = (size * Math.PI * 2) / SEGMENTS / (FINE * Math.max(away, 1e-6));
  if (times <= 1.0001) return 0;
  // Solves sinh(k) / k = times.
  let k = Math.min(Math.sqrt(6 * (times - 1)), Math.log(times) + 3);
  for (let i = 0; i < 6; i++) k -= (Math.sinh(k) - times * k) / (Math.cosh(k) - times);
  return k;
}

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
          uNear: { value: 0 }, uGather: { value: 0 }, uFrom: { value: new THREE.Vector3() },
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
    const { view, tuningOrbit, down } = useUi.getState();
    u.uA!.value = b.semiMajor;
    u.uE!.value = b.eccentricity;
    u.uOmega!.value = b.omega;
    u.uAnomaly!.value = b.anomaly;
    const { x, y, z } = camera.position;
    const near = closestOnOrbit(b.semiMajor, b.eccentricity, b.omega, camera.position);
    u.uNear!.value = near.anomaly;
    u.uFrom!.value.set(near.x - x, -y, near.z - z);
    u.uGather!.value = gathering(b.semiMajor, u.uFrom!.value.length());
    u.uBody!.value.set(b.x - x, b.z - z, b.radius);
    // About 1.5 CSS pixels either side of the centre line.
    u.uWidth!.value = 1.5 * pixelAt(camera, size);
    u.uSelected!.value = damp(u.uSelected!.value, selectedId === id ? 1 : 0, 6, dt);
    // From the ground there is a sky to look at, without lines across it.
    const visible = (showOrbits || (tuningOrbit && selectedId === id)) && !down;
    // Right beside a world only a few hundred kilometres wide, its own orbit would be a broad band.
    const close = smoothstep(0.006, 0.05, b.radius);
    // Everything but the three worlds in step makes way for them.
    const aside = hearts.current && !hearts.current.ids.includes(id) ? 1 - 0.85 * hearts.quiet : 1;
    u.uOpacity!.value = damp(u.uOpacity!.value, visible ? (view === 'planet' ? 0.45 * close : 1) * aside * (1 - runtime.gathered) : 0, 5, dt);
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
