import * as THREE from 'three';
import { BAKE_GAS, BAKE_NEBULA, BAKE_REAL, BAKE_SOLID, BAKE_VERTEX, MARKS, RIFTS } from '../shaders/bake';
import { BAKE_CLOUD } from '../shaders/cloud';
import { LIKENESSES, REAL, placeOn, sortNumber } from '../simulation/likeness';
import type { LandKind, Landscape, Likeness } from '../types/planet';
import { earthChart } from './planets/chart';

const FRAGMENTS = { solid: BAKE_SOLID, real: BAKE_REAL, gas: BAKE_GAS, nebula: BAKE_NEBULA, cloud: BAKE_CLOUD };
export type BakeKind = keyof typeof FRAGMENTS;

const box = new THREE.BoxGeometry(2, 2, 2);

const LANDS: Record<LandKind, number> = {
  natural: 0, mountains: 1, canyons: 2, craters: 3, volcanoes: 4, dunes: 5, islands: 6,
};
const fours = (n: number) => ({ value: Array.from({ length: n }, () => new THREE.Vector4()) });
const places = () => ({
  uMarks: fours(MARKS), uLook: { value: Array.from({ length: MARKS }, () => new THREE.Vector2()) }, uMany: { value: 0 },
  uFrom: fours(RIFTS), uTo: fours(RIFTS), uDeep: { value: 0 }, uChart: { value: null as THREE.Texture | null },
});
/** Tells the shader where everything is on the real world that this one is to be like. */
function layOut({ uniforms: u }: THREE.ShaderMaterial, like: Likeness) {
  const { marks, rifts = [] } = REAL[like];
  const to = (v: THREE.Vector4, lat: number, east: number, w: number) => { const { x, y, z } = placeOn(lat, east); v.set(x, y, z, w); };
  marks.forEach(([sort, lat, east, reach, high, shade], i) => {
    to(u.uMarks!.value[i], lat, east, THREE.MathUtils.degToRad(reach) + sortNumber(sort) * 10);
    u.uLook!.value[i].set(high, shade);
  });
  rifts.forEach(([lat, east, toLat, toEast, wide, deep], i) => {
    to(u.uFrom!.value[i], lat, east, THREE.MathUtils.degToRad(wide));
    to(u.uTo!.value[i], toLat, toEast, deep);
  });
  u.uMany!.value = marks.length;
  u.uDeep!.value = rifts.length;
  u.uLand!.value = LIKENESSES.indexOf(like);
  if (like === 'earth') u.uChart!.value = earthChart();
}
/** Kept between bakes: compiling a shader takes far longer than running it. */
const materials = new Map<BakeKind, THREE.ShaderMaterial>();
export const bakeMaterial = (kind: BakeKind) => {
  let material = materials.get(kind);
  if (!material) {
    material = new THREE.ShaderMaterial({
      vertexShader: BAKE_VERTEX,
      fragmentShader: FRAGMENTS[kind],
      uniforms: { uSeed: { value: 0 }, uDetail: { value: 1 }, uLand: { value: 0 }, uStorms: { value: 1 }, ...(kind === 'real' && places()) },
      side: THREE.BackSide,
      depthTest: false,
      depthWrite: false,
    });
    materials.set(kind, material);
  }
  return material;
};

/** Run a procedural shader once into a cubemap. The caller owns the result. `storms` is how stormy a giant is; see clouds.ts. */
export function bakeCubemap(
  gl: THREE.WebGLRenderer, kind: BakeKind, seed: number, size: number,
  land: Pick<Landscape, 'kind' | 'detail' | 'like'> = { kind: 'natural', detail: 1 }, storms = 1,
) {
  const target = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
  });
  const like = kind === 'solid' ? land.like : undefined;
  const material = bakeMaterial(like ? 'real' : kind);
  material.uniforms.uSeed!.value = seed % 997;
  material.uniforms.uLand!.value = LANDS[land.kind];
  material.uniforms.uDetail!.value = land.detail;
  material.uniforms.uStorms!.value = storms;
  if (like) layOut(material, like);
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(box, material));
  new THREE.CubeCamera(0.1, 10, target).update(gl, scene);
  return target;
}
