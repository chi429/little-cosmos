import type { Object3D } from 'three';

/** Interface canvases that want a live picture of a world. */
export interface Portrait {
  canvas: HTMLCanvasElement;
  planetId: string;
  size: number;
  /** Large previews refresh continuously; thumbnails take turns. */
  live: boolean;
  /** Set once the first picture has been taken. */
  drawn?: boolean;
}
export const portraits = new Set<Portrait>();

/** Each world's place in the scene, so a portrait can leave its neighbours out. */
export const subjects = new Map<string, Object3D>();
