/** What the sea of cloud on a giant shares with whoever swims in it, and the block of cloud it is cut from. */
import * as THREE from 'three';
import { BAKE_BILLOWS, PLUMES, SEA_FRAGMENT, SEA_VERTEX, SINGERS, SONGS } from '../../shaders/cloudSea';
import type { Point } from '../../utils/sphere';
import { sharedUniforms } from '../shared';

const fours = (n: number, w = 0) => Array.from({ length: n }, () => new THREE.Vector4(0, 0, 0, w));
/** One set for everybody, as nobody is ever down in the clouds of two giants at once. */
export const seaUniforms = {
  uBillows: { value: null as THREE.Data3DTexture | null },
  /** How much of it is there, 0–1. From up above a giant is only painted. */
  uShow: { value: 0 },
  /** Nothing of it is ever higher than this, in the giant's radii above its usual face. */
  uCeiling: { value: 0.062 },
  uFrom: { value: new THREE.Vector3(0, 0, 2) },
  /** How far off the clouds begin to hide things, all over the picture. */
  uSkin: { value: null as THREE.Texture | null },
  uSinger: { value: fours(SINGERS) },
  uHeading: { value: fours(SINGERS) },
  uPlume: { value: fours(PLUMES, -1) },
  uPlumeSize: { value: Array.from({ length: PLUMES }, () => 0.1) },
};

/** What the clouds are told about the giant they belong to, which its painted face is told as well. */
export const OWN = ['uMap', 'uSeed', 'uColor', 'uRings', 'uRingOut', 'uRingFill', 'uWreck', 'uNewBand', 'uPole', 'uRadius', 'uTemp', 'uFurnace', 'uMethane', 'uPearl', 'uMoons', 'uMoonCount', 'uSky', 'uWeather', 'uBelt', 'uSpot', 'uHollow'] as const;
export const seaMaterial = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: SEA_VERTEX, fragmentShader: SEA_FRAGMENT, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
  uniforms: {
    ...sharedUniforms, ...seaUniforms, ...Object.fromEntries(OWN.map((k) => [k, { value: null as unknown }])),
    uAir: { value: new THREE.Color() }, uDensity: { value: 0 }, uGlow: { value: new THREE.Color() }, uFlash: { value: new THREE.Vector4() },
    uSong: { value: fours(SONGS) }, uRipple: { value: fours(SONGS, 0) },
    uUnproject: { value: new THREE.Matrix4() }, uTurn: { value: new THREE.Matrix3() }, uScene: { value: new THREE.Matrix3() }, uLight: { value: new THREE.Vector3(0, 1, 0) },
    uStep: { value: 0.005 }, uSteps: { value: 40 }, uShades: { value: 3 },
  },
});

/** Texels along each side of the block. */
const BLOCK = 64;
let block: THREE.WebGL3DRenderTarget | null = null;
let drawnBy: THREE.WebGLRenderer | null = null;
let drawn = 0;
export const billowsMaterial = new THREE.ShaderMaterial({
  vertexShader: SEA_VERTEX, fragmentShader: BAKE_BILLOWS, uniforms: { uSlice: { value: 0 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
});
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), billowsMaterial);
sheet.frustumCulled = false;
const straight = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

/** Draws some more slices of the block of cloud, until it is all there. */
export function drawBillows(gl: THREE.WebGLRenderer, many = BLOCK) {
  if (drawnBy !== gl) { block?.dispose(); block = null; drawnBy = gl; drawn = 0; }
  if (drawn === BLOCK) return;
  block ??= new THREE.WebGL3DRenderTarget(BLOCK, BLOCK, BLOCK, { depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const { texture } = block;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  const before = gl.getRenderTarget();
  for (let i = 0; i < many && drawn < BLOCK; i++) {
    texture.generateMipmaps = drawn === BLOCK - 1; // once, when it is all there
    billowsMaterial.uniforms.uSlice!.value = (drawn + 0.5) / BLOCK;
    gl.setRenderTarget(block, drawn++);
    gl.render(sheet, straight);
  }
  gl.setRenderTarget(before);
  seaUniforms.uBillows.value = texture as THREE.Data3DTexture;
}

/** Fills a whole picture with one material. */
export function fill(gl: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget) {
  const before = gl.getRenderTarget();
  sheet.material = material as THREE.ShaderMaterial;
  gl.setRenderTarget(target);
  gl.render(sheet, straight);
  gl.setRenderTarget(before);
  sheet.material = billowsMaterial;
}

interface Burst { at: Point; size: number; t: number }
/** Seconds until the last of a crown of cloud has sunk back. */
export const BURST_SECONDS = 3.4;
/** The sea as it is now: whose it is, and where it has just been torn open. */
export const sea = {
  id: null as string | null,
  bursts: [] as Burst[],
  burst(at: Point, size: number) { this.bursts = [{ at, size, t: 0 }, ...this.bursts].slice(0, PLUMES); },
};
