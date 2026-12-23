/** One picture at a time, copied from the scene in the same frame that it is drawn. */
import type { Paper } from '../simulation/wallpaper';
import { lens } from './lens';

let waiting: ((picture: HTMLCanvasElement | null) => void) | null = null;

/** Asks for the next frame, drawn large if it is for a wallpaper. Gives null if nothing is drawn in time, as in a tab that is out of sight. */
export const nextFrame = (paper: Paper | null = null) =>
  new Promise<HTMLCanvasElement | null>((resolve) => {
    waiting?.(null);
    const give = (picture: HTMLCanvasElement | null) => {
      if (waiting === give) { waiting = null; lens.paper = null; }
      clearTimeout(timer);
      resolve(picture);
    };
    const timer = setTimeout(() => give(null), paper ? 4000 : 1000);
    waiting = give;
    lens.paper = paper;
  });

function copyOf(canvas: HTMLCanvasElement) {
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d');
  ctx?.drawImage(canvas, 0, 0);
  return ctx ? copy : null;
}

/** Called after every frame. `print` draws the frame again for a wallpaper, and says when it is there to be copied. */
export function expose(canvas: HTMLCanvasElement, print: (paper: Paper, copy: () => void) => void) {
  if (!waiting) return;
  if (!lens.paper) return waiting(copyOf(canvas));
  let picture: HTMLCanvasElement | null = null;
  try {
    print(lens.paper, () => { picture = copyOf(canvas); });
  } finally {
    waiting(picture);
  }
}
