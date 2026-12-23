import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { BURST_FRAGMENT, BURST_VERTEX } from '../../shaders/space';
import { runtime } from '../../simulation/runtime';
import { useUi, type Pulse, type PulseKind } from '../../store/uiStore';
import { seeded } from '../../utils/math';
import { sharedUniforms } from '../shared';

const LOOK: Record<PulseKind, { tint: string; seconds: number; swirl: number }> = {
  create: { tint: '#ffd592', seconds: 1.8, swirl: 0 },
  remove: { tint: '#c9b8a4', seconds: 1.6, swirl: 0 },
  water: { tint: '#7cc4ff', seconds: 4.5, swirl: 1 },
  air: { tint: '#ffd9b0', seconds: 6, swirl: 1 },
  life: { tint: '#b7f0a0', seconds: 6, swirl: 1 },
};

export const cloud = (() => {
  const n = 220;
  const dir = new Float32Array(n * 3);
  const rand = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const z = seeded(i, 1) * 2 - 1;
    const a = seeded(i, 2) * Math.PI * 2;
    const s = Math.sqrt(1 - z * z);
    dir.set([Math.cos(a) * s, z, Math.sin(a) * s], i * 3);
    rand[i] = seeded(i, 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 1));
  return g;
})();

export const createBurstMaterial = (kind: PulseKind) => new THREE.ShaderMaterial({
  vertexShader: BURST_VERTEX, fragmentShader: BURST_FRAGMENT,
  uniforms: {
    uPixel: sharedUniforms.uPixel, uT: { value: 0 }, uRadius: { value: 1 },
    uMode: { value: LOOK[kind].swirl }, uTint: { value: new THREE.Color(LOOK[kind].tint) },
  },
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
});

function Burst({ pulse }: { pulse: Pulse }) {
  const points = useRef<THREE.Points>(null);
  const t = useRef(0);
  const look = LOOK[pulse.kind];
  const material = useMemo(() => createBurstMaterial(pulse.kind), [pulse.kind]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    t.current += dt / look.seconds;
    if (t.current >= 1) return useUi.getState().endPulse(pulse.id);
    const at = runtime.bodies.get(pulse.planetId) ?? pulse.at;
    if (!at || !points.current) return;
    points.current.position.set(at.x, at.y, at.z);
    material.uniforms.uRadius!.value = at.radius;
    material.uniforms.uT!.value = t.current;
  });
  return <points ref={points} geometry={cloud} material={material} frustumCulled={false} raycast={() => null} />;
}

export function Bursts() {
  const pulses = useUi((s) => s.pulses);
  return <>{pulses.map((p) => <Burst key={p.id} pulse={p} />)}</>;
}
