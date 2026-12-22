import * as THREE from 'three';
import { BAKE_GAS, BAKE_NEBULA, BAKE_SOLID, BAKE_VERTEX } from '../shaders/bake';

const FRAGMENTS = { solid: BAKE_SOLID, gas: BAKE_GAS, nebula: BAKE_NEBULA };
export type BakeKind = keyof typeof FRAGMENTS;

const box = new THREE.BoxGeometry(2, 2, 2);

/** Run a procedural shader once into a cubemap. The caller owns the result. */
export function bakeCubemap(gl: THREE.WebGLRenderer, kind: BakeKind, seed: number, size: number) {
  const target = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  const material = new THREE.ShaderMaterial({
    vertexShader: BAKE_VERTEX,
    fragmentShader: FRAGMENTS[kind],
    uniforms: { uSeed: { value: seed % 997 } },
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(box, material));
  new THREE.CubeCamera(0.1, 10, target).update(gl, scene);
  material.dispose();
  return target;
}
