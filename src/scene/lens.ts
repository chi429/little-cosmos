/**
 * What the scene is being drawn for: usually this screen, but a wallpaper for
 * one frame. Lines and points that are so many pixels wide ask here, so that
 * they come out as fine as the wallpaper's own screen would show them.
 */
import * as THREE from 'three';
import { frameFor, paperFor, type Paper } from '../simulation/wallpaper';
import { isSmallDevice } from '../store/settingsStore';
import { useUi } from '../store/uiStore';

interface Size { width: number; height: number }

/** The wallpaper being framed, if the camera is out and set to make one. */
export function framedPaper(): Paper | null {
  const { photo, wallpaper } = useUi.getState();
  if (!photo || !wallpaper) return null;
  const { width, height, orientation } = window.screen;
  const wide = orientation ? orientation.type.startsWith('landscape') : innerWidth > innerHeight;
  return paperFor(wallpaper, { width, height, wide, pixelRatio: devicePixelRatio || 1, small: isSmallDevice() });
}

export const lens = {
  /** The wallpaper to draw this frame, if there is one. */
  paper: null as Paper | null,
  /** Swaps in whatever is too slow to draw in every frame but worth it in a wallpaper, and back again. */
  sharpen: null as ((on: boolean) => void) | null,
  /** Resolves once a wallpaper can be drawn at its best. */
  ready: Promise.resolve(),
};

/** The part of the view being drawn, in CSS pixels of the screen it is for. */
export const drawnSize = (size: Size): Size =>
  lens.paper ? { width: lens.paper.width / lens.paper.density, height: lens.paper.height / lens.paper.density } : size;

/** Real pixels for each of those. Usually this screen's own number, which is passed in. */
export const drawnRatio = (usual: number) => lens.paper?.density ?? usual;

/** How far one of those pixels reaches, one unit away from the camera. */
export function pixelAt(camera: THREE.Camera, size: Size) {
  const here = (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height;
  if (!lens.paper) return here;
  const { left, right } = frameFor(lens.paper, size.width, size.height);
  return (here * (size.width - left - right)) / drawnSize(size).width;
}
