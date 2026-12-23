import type { RootState } from '@react-three/fiber';
import * as THREE from 'three';
import { frameFor, type Paper } from '../simulation/wallpaper';
import { composer } from './effects/PostEffects';
import { lens } from './lens';
import { sharedUniforms } from './shared';

/**
 * Draws what is in the wallpaper's frame at the wallpaper's own size, then puts
 * the screen back as it was. It all happens between two frames, so nothing shows.
 */
export function print({ gl, scene, camera, size }: RootState, paper: Paper, copy: () => void) {
  const eye = camera as THREE.PerspectiveCamera;
  const glow = composer.current;
  const { uPixel, uClose } = sharedUniforms;
  const before = { size: gl.getSize(new THREE.Vector2()), ratio: gl.getPixelRatio(), pixel: uPixel.value, view: { ...eye.view! } };
  const draw = (width: number, height: number, ratio: number) => {
    gl.setDrawingBufferSize(width, height, ratio);
    const { autoClear } = gl;
    gl.autoClear = true; // the glow leaves it off between frames
    if (glow) {
      glow.setSize(width, height, false);
      glow.render(0);
    } else gl.render(scene, camera);
    gl.autoClear = autoClear;
  };
  const { top, right, bottom, left } = frameFor(paper, size.width, size.height);
  const across = size.width - left - right;
  try {
    uPixel.value = paper.density;
    uClose.value = paper.width / across;
    eye.setViewOffset(size.width, size.height, before.view.offsetX + left, before.view.offsetY + top, across, size.height - top - bottom);
    lens.sharpen?.(true);
    draw(paper.width, paper.height, 1);
    copy();
  } finally {
    lens.sharpen?.(false);
    uPixel.value = uClose.value = before.pixel;
    const { fullWidth, fullHeight, offsetX, offsetY, width, height } = before.view;
    eye.setViewOffset(fullWidth, fullHeight, offsetX, offsetY, width, height);
    draw(before.size.x, before.size.y, before.ratio);
  }
}
