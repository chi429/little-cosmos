import * as THREE from 'three';

/** One uniform object shared by every scene material, updated once per frame. */
export const sharedUniforms = {
  uTime: { value: 0 },
  /** 1 while drawing portraits offscreen, where the renderer won't tone map. */
  uEncode: { value: 0 },
  /** 1 when drawing straight to the screen, where blending is not linear. */
  uDirect: { value: 0 },
  /** Tint of the star's light on the worlds; white under a yellow star. */
  uSun: { value: new THREE.Color(1, 1, 1) },
  /** Device pixels per CSS pixel. */
  uPixel: { value: 1 },
};

/** Scene layer for things that belong in a world's portrait. */
export const PORTRAIT_LAYER = 1;

export const sphereFine = new THREE.SphereGeometry(1, 320, 200);
export const sphereHigh = new THREE.SphereGeometry(1, 128, 96);
export const sphereLow = new THREE.SphereGeometry(1, 56, 40);
export const quad = new THREE.PlaneGeometry(1, 1);
