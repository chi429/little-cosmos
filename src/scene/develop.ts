import type { WebGLRenderTarget, WebGLRenderer } from 'three';

/** Copies what has been drawn into a canvas in the interface, without holding up the frame. Says whether it worked. */
export async function develop(gl: WebGLRenderer, target: WebGLRenderTarget, canvas: HTMLCanvasElement): Promise<boolean> {
  const { width, height } = target;
  const pixels = new Uint8Array(width * height * 4);
  await gl.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  const image = ctx.createImageData(width, height);
  for (let y = 0; y < height; y++) {
    const from = (height - 1 - y) * width * 4;
    for (let i = 0; i < width * 4; i += 4) {
      const a = pixels[from + i + 3]!;
      const k = a ? 255 / a : 0; // undo premultiplied edges
      const to = y * width * 4 + i;
      image.data[to] = pixels[from + i]! * k;
      image.data[to + 1] = pixels[from + i + 1]! * k;
      image.data[to + 2] = pixels[from + i + 2]! * k;
      image.data[to + 3] = a;
    }
  }
  ctx.putImageData(image, 0, 0);
  return true;
}
