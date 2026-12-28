import type { StarType } from '../../simulation/stars';

type Rgb = readonly [number, number, number];

/** How each star is painted. Surface colours are linear and brighter than white, so they bloom. */
export interface StarLook {
  /** Surface, from its coolest patches to its hottest. */
  cool: Rgb;
  mid: Rgb;
  hot: Rgb;
  /** The edge of the disc. */
  rim: Rgb;
  /** Glow around the star: far out, then close in. */
  halo: Rgb;
  glow: Rgb;
  /** Dark spots, 0–1. */
  spots: number;
  /** How finely the surface boils; giants have a few enormous cells. */
  grain: number;
  /** Tint of its light on the worlds, relative to a yellow star's. */
  light: Rgb;
}

export const STAR_LOOKS: Record<StarType, StarLook> = {
  yellow: {
    cool: [1.7, 0.34, 0.03], mid: [3.6, 1.45, 0.2], hot: [6.2, 3.7, 1.15], rim: [1.5, 0.5, 0.12],
    halo: [1, 0.42, 0.12], glow: [1, 0.8, 0.46], spots: 0.42, grain: 1, light: [1, 1, 1],
  },
  orange: {
    cool: [0.9, 0.09, 0.006], mid: [1.8, 0.24, 0.014], hot: [3, 0.62, 0.05], rim: [1.2, 0.24, 0.03],
    halo: [1, 0.32, 0.07], glow: [1, 0.64, 0.28], spots: 0.5, grain: 1.05, light: [1, 0.9, 0.78],
  },
  'red-dwarf': {
    cool: [0.3, 0.012, 0.003], mid: [1.05, 0.085, 0.012], hot: [2.3, 0.34, 0.04], rim: [0.9, 0.11, 0.025],
    halo: [1, 0.17, 0.06], glow: [1, 0.4, 0.2], spots: 0.75, grain: 0.85, light: [0.98, 0.72, 0.56],
  },
  white: {
    cool: [0.75, 0.85, 1.15], mid: [1.5, 1.65, 2.05], hot: [3.2, 3.4, 4], rim: [0.7, 0.9, 1.5],
    halo: [0.62, 0.74, 1], glow: [0.94, 0.97, 1], spots: 0.05, grain: 1.3, light: [1.04, 1.1, 1.22],
  },
  'blue-giant': {
    cool: [0.03, 0.13, 0.9], mid: [0.12, 0.42, 2.1], hot: [0.62, 1.35, 4.2], rim: [0.2, 0.55, 2],
    halo: [0.2, 0.4, 1], glow: [0.5, 0.72, 1], spots: 0.12, grain: 0.75, light: [0.88, 1.06, 1.42],
  },
  'red-giant': {
    cool: [0.32, 0.012, 0.003], mid: [1.05, 0.085, 0.01], hot: [2.3, 0.4, 0.04], rim: [1, 0.13, 0.025],
    halo: [1, 0.24, 0.07], glow: [1, 0.52, 0.24], spots: 0.4, grain: 0.42, light: [1.04, 0.8, 0.62],
  },
  'white-dwarf': {
    cool: [3, 3.6, 4.6], mid: [4.4, 5, 6], hot: [6, 6.6, 7.6], rim: [1.2, 1.6, 2.4],
    halo: [0.5, 0.68, 1], glow: [0.86, 0.94, 1], spots: 0, grain: 1.6, light: [0.8, 0.88, 1.02],
  },
  pulsar: {
    cool: [1.8, 1.9, 5], mid: [3.4, 3.8, 6.6], hot: [6, 6.4, 8.6], rim: [1.2, 1.2, 2.8],
    halo: [0.42, 0.36, 1], glow: [0.76, 0.74, 1], spots: 0, grain: 1.8, light: [0.72, 0.74, 1],
  },
  // Nothing of its own to see. Its worlds are left with what the other stars send: faint, and a little blue.
  'black-hole': {
    cool: [0, 0, 0], mid: [0, 0, 0], hot: [0, 0, 0], rim: [0, 0, 0],
    halo: [0, 0, 0], glow: [0, 0, 0], spots: 0, grain: 1, light: [0.15, 0.17, 0.23],
  },
};

/** The last of a giant's light: deep red, and fading from the edge in. */
export const EMBER: StarLook = {
  cool: [0.05, 0.0016, 0.0006], mid: [0.19, 0.0085, 0.0014], hot: [0.62, 0.052, 0.006], rim: [0.16, 0.008, 0.002],
  halo: [0.34, 0.045, 0.012], glow: [0.4, 0.09, 0.03], spots: 0.6, grain: 0.42, light: [0.6, 0.32, 0.2],
};

/** What a ring of dust gives the worlds as it falls into a black hole: far more than the starlight, and as warm as a fire. */
export const RING_LIGHT: Rgb = [1.0, 0.74, 0.46];
