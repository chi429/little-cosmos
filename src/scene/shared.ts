import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One uniform object shared by every scene material, updated once per frame. */
export const sharedUniforms = {
  uTime: { value: 0 },
  /** 1 while drawing portraits offscreen, where the renderer won't tone map. */
  uEncode: { value: 0 },
  /** 1 while drawing portraits, in which every world is whole. */
  uShut: { value: 0 },
  /** 1 when drawing straight to the screen, where blending is not linear. */
  uDirect: { value: 0 },
  /** Tint of the star's light on the worlds; white under a yellow star. */
  uSun: { value: new THREE.Color(1, 1, 1) },
  /** Device pixels per CSS pixel. */
  uPixel: { value: 1 },
  /** The same, for points that grow as they come closer. Only a wallpaper tells them apart: its stars keep to its own pixels, but these to its frame. */
  uClose: { value: 1 },
};

/** Scene layer for things that belong in a world's portrait. */
export const PORTRAIT_LAYER = 1;

export const sphereFine = new THREE.SphereGeometry(1, 320, 200);
export const sphereHigh = new THREE.SphereGeometry(1, 128, 96);
export const sphereLow = new THREE.SphereGeometry(1, 56, 40);
export const sphereTiny = new THREE.SphereGeometry(1, 24, 16);
/** The simplest ball whose edge is still round to within a quarter of a pixel, for a radius in device pixels. */
export const ballFor = (radius: number, low: boolean) => (radius < 30 ? sphereTiny : low || radius < 150 ? sphereLow : sphereHigh);
export const quad = new THREE.PlaneGeometry(1, 1);
const lump = (detail: number, size: number) => {
  const g = new THREE.IcosahedronGeometry(size, detail);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return mergeVertices(g); // corners are shared, so there are far fewer to work out
};
/** A lump for shaders to turn into boulders. */
export const rock = lump(1, 1);
/** The same for specks: a quarter of the faces, and a little larger so that it covers as much. */
export const speck = lump(0, 1.104);
