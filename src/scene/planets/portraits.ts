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
