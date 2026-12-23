import { describe, expect, it } from 'vitest';
import { FRAME_MARGIN, frameFor, paperFor, type Screen, type WallpaperShape } from '../../src/simulation/wallpaper';

const laptop: Screen = { width: 1512, height: 982, pixelRatio: 2, wide: true, small: false };
const iphone: Screen = { width: 402, height: 874, pixelRatio: 3, wide: false, small: true };
const shapes: WallpaperShape[] = ['screen', 'phone', 'tablet', 'computer'];

describe('wallpaper sizes', () => {
  it('matches this screen pixel for pixel', () => {
    expect(paperFor('screen', laptop)).toEqual({ width: 3024, height: 1964, density: 2 });
    expect(paperFor('screen', iphone)).toEqual({ width: 1206, height: 2622, density: 3 });
  });

  it('turns with an iPhone, which always reports itself as upright', () => {
    expect(paperFor('screen', { ...iphone, wide: true })).toMatchObject({ width: 2622, height: 1206 });
  });

  it('gives a screen with few pixels more than it needs', () => {
    expect(paperFor('screen', { width: 1920, height: 1080, pixelRatio: 1, wide: true, small: false })).toMatchObject({ width: 3840, height: 2160 });
  });

  it('gives a computer 4K, whichever computer it is made on', () => {
    expect(paperFor('computer', laptop)).toMatchObject({ width: 3840, height: 2160 });
  });

  it('never asks for more than the device can draw, and keeps the shape', () => {
    const vast: Screen = { width: 3840, height: 2160, pixelRatio: 2, wide: true, small: false };
    for (const screen of [laptop, iphone, vast]) {
      for (const shape of shapes) {
        const { width, height } = paperFor(shape, screen);
        expect(Math.max(width, height)).toBeLessThanOrEqual(4096);
        expect(width * height).toBeLessThanOrEqual((screen.small ? 6e6 : 10e6) * 1.001);
        const full = paperFor(shape, { ...screen, small: false });
        expect(width / height).toBeCloseTo(full.width / full.height, 2);
      }
    }
  });

  it('draws finer lines when there are fewer pixels to draw them with', () => {
    const big = paperFor('computer', laptop);
    const small = paperFor('computer', iphone);
    expect(small.width / small.density).toBeCloseTo(big.width / big.density, 0);
  });
});

describe('the frame', () => {
  it('is centred, fits on the screen, and has the shape of the wallpaper', () => {
    for (const shape of shapes) {
      for (const [w, h] of [[1440, 900], [390, 844], [844, 390]] as const) {
        const paper = paperFor(shape, laptop);
        const f = frameFor(paper, w, h);
        expect(f.left).toBeCloseTo(f.right);
        expect(f.top).toBeCloseTo(f.bottom);
        expect(Math.min(f.left, f.top)).toBeCloseTo(FRAME_MARGIN);
        expect((w - f.left - f.right) / (h - f.top - f.bottom)).toBeCloseTo(paper.width / paper.height);
      }
    }
  });
});
