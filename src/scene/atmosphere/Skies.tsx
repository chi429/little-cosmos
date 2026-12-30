import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import {
  AURORA_FRAGMENT, AURORA_VERTEX, CLOUDS_VERTEX, CLOUD_HIGH, CLOUD_OVERHEAD, FIELD_FRAGMENT, FIELD_VERTEX, cloudsFragment,
} from '../../shaders/skies';
import { isGiant } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { auroraGlow, fieldOf, fieldTilt } from '../../simulation/skies';
import type { Planet } from '../../types/planet';
import { damp, lerp, smoothstep } from '../../utils/math';
import { pixelAt } from '../lens';
import { familyOf, type SurfaceUniforms } from '../planets/appearance';
import { PORTRAIT_LAYER, sphereHigh, sphereLow } from '../shared';

/** A flat list of points that a shader puts in their places, joined up into ribbons this many points long. */
function ribbons(name: string, points: readonly (readonly [number, number, number, number])[], columns: number, rows: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(points.flat()), 4));
  // three.js counts points by their position, even though nothing reads it here.
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points.length * 3), 3));
  const index: number[] = [];
  for (let from = 0; from < points.length; from += columns * rows)
    for (let i = 0; i < columns - 1; i++)
      for (let k = 0; k < rows - 1; k++) {
        const a = from + i * rows + k;
        index.push(a, a + 1, a + rows, a + 1, a + rows + 1, a + rows);
      }
  g.setIndex(index);
  return g;
}
const across = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1));
/** Three curtains round each pole. */
const curtains = (fine: number) => ribbons('aWhere',
  [1, -1].flatMap((pole) => [0, 1, 2].flatMap((which) => across(fine).flatMap((a) => across(7).map((up) => [a * Math.PI * 2, up, which, pole] as const)))), fine, 7);
const curtainsHigh = curtains(289);
const curtainsLow = curtains(145);
/** How far out the lines go when a field is as strong as they come, and how many there are at each distance. */
const SHELLS = [1.45, 1.95, 2.6, 3.5] as const;
const ROUND = 10;
const LINE = 49;
const fieldLines = ribbons('aLine', SHELLS.flatMap((out, k) => Array.from({ length: ROUND }, (_, i) => ((i + (k % 2) / 2) / ROUND) * Math.PI * 2)
  .flatMap((round) => across(LINE).flatMap((s) => [-1, 1].map((side) => [s, side, round, out] as const)))), LINE, 2);

const glowing = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide } as const;
const KIND = { gas: 'GAS', solid: 'LAND', crystal: 'GEM' } as const;

/** Clouds that float over a world. They turn with it, so they belong inside whatever spins. */
export function FloatingClouds({ planet, surface }: { planet: Planet; surface: SurfaceUniforms }) {
  const mesh = useRef<THREE.Mesh>(null);
  const family = familyOf(planet.type);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: CLOUDS_VERTEX, fragmentShader: cloudsFragment(KIND[family]), uniforms: { ...surface, uHigh: { value: 0.02 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }), [surface, family]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    if (!mesh.current) return;
    const near = surface.uClear.value;
    // Down in a giant there are real clouds all round already, and somebody inside a crystal's sky has the same as anywhere.
    const gone = family === 'gas' ? smoothstep(0.02, 0.3, near) : 0;
    mesh.current.visible = surface.uFloat.value * surface.uCloudy.value > 0.003 && gone < 1;
    material.uniforms.uHigh!.value = lerp(CLOUD_HIGH[family === 'gas' ? 'gas' : 'solid'], family === 'gas' ? 0 : CLOUD_OVERHEAD, near);
    mesh.current.geometry = surface.uFloat.value > 0.9 ? sphereHigh : sphereLow;
  });
  // Before the rings, some of which pass in front of them.
  return <mesh ref={(m) => { mesh.current = m; m?.layers.enable(PORTRAIT_LAYER); }} geometry={sphereHigh} material={material} visible={false} renderOrder={-1} raycast={() => null} />;
}

/** Auroras, and the field that leads them to its magnetic poles, which turn with it but stand a little apart from the ones it turns round. */
export function MagneticField({ planet, surface, low }: { planet: Planet; surface: SurfaceUniforms; low: boolean }) {
  const turning = useRef<THREE.Group>(null);
  const leaning = useRef<THREE.Group>(null);
  const curtain = useRef<THREE.Mesh>(null);
  const field = useRef<THREE.Mesh>(null);
  const latest = useRef(planet);
  latest.current = planet;
  const { aurora, lines } = useMemo(() => ({
    aurora: new THREE.ShaderMaterial({
      vertexShader: AURORA_VERTEX, fragmentShader: AURORA_FRAGMENT, ...glowing,
      uniforms: { uTime: surface.uTime, uCenter: surface.uCenter, uSeed: surface.uSeed, uOval: { value: 0.35 }, uTall: { value: 0.15 }, uGlow: { value: 0 }, uGiant: { value: 0 } },
    }),
    lines: new THREE.ShaderMaterial({
      vertexShader: FIELD_VERTEX, fragmentShader: FIELD_FRAGMENT, ...glowing,
      uniforms: { uTime: surface.uTime, uCenter: surface.uCenter, uReach: { value: 0 }, uWide: { value: 0.01 }, uShown: { value: 0 } },
    }),
  }), [surface]);
  useEffect(() => () => { aurora.dispose(); lines.dispose(); }, [aurora, lines]);

  useFrame(({ camera, size }, dt) => {
    const p = latest.current;
    const b = runtime.bodies.get(p.id);
    if (!b || !turning.current || !leaning.current || !curtain.current || !field.current) return;
    turning.current.rotation.y = b.spin;
    turning.current.scale.y = surface.uFlat.value;
    leaning.current.rotation.z = damp(leaning.current.rotation.z, fieldTilt(p), 4, dt);
    const strength = fieldOf(p);
    const perPixel = Math.hypot(camera.position.x - b.x, camera.position.y - b.y, camera.position.z - b.z) * pixelAt(camera, size);
    const wide = b.radius / perPixel;
    const u = aurora.uniforms;
    u.uGlow!.value = damp(u.uGlow!.value, auroraGlow(p), 3.2, dt);
    u.uGiant!.value = damp(u.uGiant!.value, isGiant(p.type) ? 1 : 0, 4, dt);
    // A strong field holds them close in round the poles, and a weak one lets them down towards the equator.
    u.uOval!.value = damp(u.uOval!.value, lerp(0.56, 0.27, Math.min(1, strength)), 3, dt);
    u.uTall!.value = isGiant(p.type) ? 0.1 : 0.17;
    curtain.current.visible = u.uGlow!.value > 0.004 && wide > 16 && surface.uOpen.value < 0.5 && surface.uSink.value < 0.02;
    const f = lines.uniforms;
    f.uShown!.value = damp(f.uShown!.value, p.sky?.lines && strength > 0.02 ? (1 - surface.uClear.value) * (1 - runtime.gathered) * smoothstep(8, 26, wide) : 0, 4, dt);
    f.uReach!.value = damp(f.uReach!.value, lerp(0.3, 1, strength), 4, dt);
    f.uWide!.value = perPixel * 2.6;
    field.current.visible = f.uShown!.value > 0.004;
  });
  return (
    <group ref={turning}>
      <group ref={leaning}>
        <mesh ref={curtain} geometry={low ? curtainsLow : curtainsHigh} material={aurora} visible={false} frustumCulled={false} raycast={() => null} />
        <mesh ref={field} geometry={fieldLines} material={lines} visible={false} frustumCulled={false} raycast={() => null} />
      </group>
    </group>
  );
}
