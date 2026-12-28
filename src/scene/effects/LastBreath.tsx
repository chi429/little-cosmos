import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { SHELL_FRAGMENT, SHELL_VERTEX } from '../../shaders/cloud';
import { ageing } from '../../simulation/ageing';
import { runtime } from '../../simulation/runtime';
import { useIsLowQuality } from '../../store/settingsStore';
import { lerp } from '../../utils/math';
import { sharedUniforms, sphereLow } from '../shared';
import { cloudSky } from '../stars/cloudSky';

const shells = (count: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(sphereLow.getIndex());
  g.setAttribute('position', sphereLow.getAttribute('position'));
  g.setAttribute('aLayer', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i / (count - 1)), 1));
  g.instanceCount = count;
  return g;
};
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How far a giant's veil gets before there is nothing left of it, in scene units. It never comes as far as whoever is watching. */
const VEIL = 30;
/** How far out the worlds are taken to be when none of them is being watched. */
const USUAL = 60;

/** An old star's outer layers, rolling out through the whole system and on past the camera. */
export function LastBreath() {
  const low = useIsLowQuality();
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => shells(low ? 4 : 6), [low]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: SHELL_VERTEX, fragmentShader: SHELL_FRAGMENT,
      uniforms: { uMap: { value: null }, uFront: { value: 1 }, uGlow: { value: 0 }, uEmbers: { value: 0 }, uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect },
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  /** Where the worlds were when it set off. They drift outwards while it is on its way. */
  const reach = useRef(USUAL);

  useFrame(() => {
    if (!mesh.current) return;
    const { rolled, glowing, current } = ageing;
    mesh.current.visible = glowing > 0.002 && !!cloudSky.texture;
    if (rolled <= 0) {
      const b = current?.leadId ? runtime.bodies.get(current.leadId) : undefined;
      reach.current = b ? Math.hypot(b.x, b.z) : USUAL;
      return;
    }
    const u = material.uniforms;
    u.uMap!.value = cloudSky.texture;
    u.uEmbers!.value = Number(ageing.ofGiant);
    // For anyone who would rather not have it rush past, it fades before it gets here.
    const still = calm();
    u.uFront!.value = lerp(runtime.starRadius, reach.current, still ? Math.min(rolled, 1) * 0.72 : rolled);
    if (ageing.ofGiant) {
      // From about where its surface was when it was at its largest.
      u.uFront!.value = lerp(6, still ? 14 : VEIL, rolled);
      u.uGlow!.value = glowing;
      return;
    }
    u.uGlow!.value = glowing * (still ? Math.min(1, Math.max(0, 1.5 - rolled)) : 1);
  });
  return <mesh ref={mesh} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={5} raycast={() => null} />;
}
