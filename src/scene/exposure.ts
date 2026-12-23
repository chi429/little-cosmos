/** One picture at a time, copied from the scene in the same frame that it is drawn. */
let waiting: ((picture: HTMLCanvasElement | null) => void) | null = null;

/** Asks for the next frame. Gives null if nothing is drawn within a second, as in a tab that is out of sight. */
export const nextFrame = () =>
  new Promise<HTMLCanvasElement | null>((resolve) => {
    waiting?.(null);
    const give = (picture: HTMLCanvasElement | null) => {
      if (waiting === give) waiting = null;
      clearTimeout(timer);
      resolve(picture);
    };
    const timer = setTimeout(() => give(null), 1000);
    waiting = give;
  });

/** Called after every frame. */
export function expose(canvas: HTMLCanvasElement) {
  if (!waiting) return;
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d');
  ctx?.drawImage(canvas, 0, 0);
  waiting(ctx ? copy : null);
}
