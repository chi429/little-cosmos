import * as THREE from 'three';
import { bakeMaterial } from '../bakeCubemap';

const box = new THREE.BoxGeometry(2, 2, 2);

/** The cloud an old star leaves behind, as a map of the whole sky. The sky shows it, and so does the cloud on its way there. */
export const cloudSky = { texture: null as THREE.Texture | null };

/**
 * Draws the cloud one side at a time, so that no single frame has to do it all. Call `step` once a
 * frame until it returns true. The caller owns the result.
 */
export function paintCloud(gl: THREE.WebGLRenderer, size: number) {
  const target = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false,
  });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(box, bakeMaterial('cloud')));
  const eye = new THREE.CubeCamera(0.1, 10, target);
  eye.coordinateSystem = gl.coordinateSystem;
  eye.updateCoordinateSystem();
  eye.updateMatrixWorld();
  let side = 0;
  return {
    target,
    step() {
      if (side >= 6) return true;
      const before = gl.getRenderTarget();
      target.texture.generateMipmaps = side === 5; // once they are all there
      gl.setRenderTarget(target, side);
      gl.render(scene, eye.children[side] as THREE.Camera);
      gl.setRenderTarget(before);
      side++;
      return side >= 6;
    },
  };
}
