import * as THREE from 'three';
import { BAKE_GAS, BAKE_NEBULA, BAKE_SOLID, BAKE_VERTEX } from '../shaders/bake';
import { BAKE_CLOUD } from '../shaders/cloud';
import type { LandKind, Landscape } from '../types/planet';

const FRAGMENTS = { solid: BAKE_SOLID, gas: BAKE_GAS, nebula: BAKE_NEBULA, cloud: BAKE_CLOUD };
export type BakeKind = keyof typeof FRAGMENTS;

const box = new THREE.BoxGeometry(2, 2, 2);

const LANDS: Record<LandKind, number> = {
  natural: 0, mountains: 1, canyons: 2, craters: 3, volcanoes: 4, dunes: 5, islands: 6,
};
/** Kept between bakes: compiling a shader takes far longer than running it. */
const materials = new Map<BakeKind, THREE.ShaderMaterial>();
export const bakeMaterial = (kind: BakeKind) => {
  let material = materials.get(kind);
  if (!material) {
    material = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERTEX,
      fragmentShader: FRAGMENTS[kind],
      uniforms: { uSeed: { value: 0 }, uDetail: { value: 1 }, uLand: { value: 0 } },
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    });
    materials.set(kind, material);
  }
  return material;
};

/** Run a procedural shader once into a cubemap. The caller owns the result. */
export function bakeCubemap(
  gl: THREE.WebGLRenderer, kind: BakeKind, seed: number, size: number,
  land: Pick<Landscape, 'kind' | 'detail'> = { kind: 'natural', detail: 1 },
) {
  const target = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  const material = bakeMaterial(kind);
  material.uniforms.uSeed!.value = seed % 997;
  material.uniforms.uLand!.value = LANDS[land.kind];
  material.uniforms.uDetail!.value = land.detail;
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(box, material));
  new THREE.CubeCamera(0.1, 10, target).update(gl, scene);
  return target;
}
