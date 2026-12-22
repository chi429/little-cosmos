import * as THREE from 'three';
import { surfaceTemperature } from '../../simulation/habitability';
import { sharedUniforms } from '../shared';
import { GAS_FRAGMENT, PLANET_VERTEX, SOLID_FRAGMENT } from '../../shaders/planet';
import type { Planet } from '../../types/planet';
import { damp, seeded } from '../../utils/math';

const target = new THREE.Color();

const icy = (p: Planet) => (p.type === 'ice' || p.type === 'aurora' ? 1 : 0);
/** Ice worlds grow their own aurora once they have thick air and living things. */
export const auroraStrength = (p: Planet) =>
  p.type === 'aurora' ? 1 : p.type === 'ice' ? p.life * THREE.MathUtils.smoothstep(p.atmosphere, 0.35, 0.8) : 0;

export const createSurfaceUniforms = (p: Planet) => ({
  ...sharedUniforms,
  uMap: { value: null as THREE.CubeTexture | null },
  uSeed: { value: p.seed % 997 },
  uColor: { value: new THREE.Color(p.color) },
  uCenter: { value: new THREE.Vector3() },
  uPole: { value: new THREE.Vector3(0, 1, 0) },
  uRadius: { value: p.radius },
  uRings: { value: p.rings ? 1 : 0 },
  uAtmos: { value: p.atmosphere },
  uTemp: { value: surfaceTemperature(p) },
  uWater: { value: p.water },
  uLife: { value: p.life },
  uBloom: { value: p.type === 'bloom' ? 1 : 0 },
  uIce: { value: icy(p) },
  uAurora: { value: auroraStrength(p) },
});
export type SurfaceUniforms = ReturnType<typeof createSurfaceUniforms>;

export const createSurfaceMaterial = (p: Planet, uniforms: SurfaceUniforms) =>
  new THREE.ShaderMaterial({
    vertexShader: PLANET_VERTEX,
    fragmentShader: p.type === 'gas' ? GAS_FRAGMENT : SOLID_FRAGMENT,
    uniforms,
  });

/** Ease every visual property towards the simulated one. */
export function easeAppearance(u: SurfaceUniforms, p: Planet, dt: number) {
  const k = 3.2;
  u.uColor.value.lerp(target.set(p.color), 1 - Math.exp(-6 * dt));
  u.uWater.value = damp(u.uWater.value, p.water, k, dt);
  u.uLife.value = damp(u.uLife.value, p.life, k, dt);
  u.uAtmos.value = damp(u.uAtmos.value, p.atmosphere, k, dt);
  u.uTemp.value = damp(u.uTemp.value, surfaceTemperature(p), k, dt);
  u.uRings.value = damp(u.uRings.value, p.rings ? 1 : 0, 4, dt);
  u.uBloom.value = damp(u.uBloom.value, p.type === 'bloom' ? 1 : 0, k, dt);
  u.uIce.value = damp(u.uIce.value, icy(p), k, dt);
  u.uAurora.value = damp(u.uAurora.value, auroraStrength(p), k, dt);
}

export function airColor(p: Planet, out: THREE.Color) {
  const t = surfaceTemperature(p);
  if (p.type === 'gas') return out.set(p.color).lerp(target.set('#ffdfae'), 0.5);
  if (t > 60) return out.set('#ff9a5c');
  if (icy(p)) return out.set('#a9dcff').lerp(target.set('#6ff0c0'), auroraStrength(p) * 0.75);
  if (p.type === 'bloom') return out.set('#b79dff');
  return out.set('#5f9cff');
}

/** Axial tilt, fixed by the world's seed. Ringed giants lean noticeably. */
export function axialTilt(p: Planet): [number, number, number] {
  const lean = p.type === 'gas' ? 0.42 : 0.12 + seeded(p.seed, 2) * 0.34;
  return [lean, 0, (seeded(p.seed, 3) - 0.5) * 0.5];
}
