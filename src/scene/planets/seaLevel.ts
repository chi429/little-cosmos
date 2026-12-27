import type { LandKind, Landscape, Likeness } from '../../types/planet';
import { clamp } from '../../utils/math';

/** How a world's land lies: like a real one, or in the way of its kind. */
export type Lie = LandKind | Likeness;
export const lieOf = (land: Pick<Landscape, 'kind' | 'like'>): Lie => land.like ?? land.kind;

/** Shares of the globe under water for which each landscape's sea level was measured. */
const COVER = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1];
/** Averages over several seeds and levels of detail; see bake.ts for the terrain itself. */
const SEA_LEVELS: Record<Exclude<Lie, 'natural'>, number[]> = {
  mountains: [0.2, 0.36, 0.442, 0.496, 0.558, 0.687, 0.93],
  canyons: [0.1, 0.235, 0.504, 0.57, 0.603, 0.638, 0.69],
  craters: [0.34, 0.457, 0.49, 0.515, 0.541, 0.595, 0.72],
  volcanoes: [0.3, 0.377, 0.432, 0.481, 0.55, 0.699, 0.92],
  dunes: [0.31, 0.379, 0.429, 0.477, 0.53, 0.601, 0.7],
  islands: [0.22, 0.341, 0.415, 0.469, 0.541, 0.698, 0.84],
  mercury: [0.383, 0.481, 0.508, 0.527, 0.547, 0.578, 0.689],
  venus: [0.314, 0.371, 0.4, 0.421, 0.445, 0.481, 0.704],
  // Right on its shores at 71%, as it is.
  earth: [0.218, 0.239, 0.25, 0.264, 0.493, 0.593, 0.928],
  moon: [0.381, 0.429, 0.526, 0.557, 0.58, 0.613, 0.716],
  mars: [0.078, 0.388, 0.417, 0.527, 0.565, 0.609, 0.894],
  io: [0.307, 0.387, 0.498, 0.517, 0.535, 0.56, 0.661],
  europa: [0.569, 0.591, 0.597, 0.602, 0.607, 0.617, 0.643],
  titan: [0.214, 0.447, 0.475, 0.493, 0.511, 0.536, 0.599],
  pluto: [0.395, 0.451, 0.481, 0.501, 0.521, 0.55, 0.669],
};

/** The height that leaves about this share of a world under water, or -1 when it is dry. */
export function seaLevel(land: Lie, water: number): number {
  if (water < 0.002) return -1;
  const w = clamp(water, 0, 1);
  if (land === 'natural') return 0.5 + 0.135 * 4.91 * (Math.pow(w, 0.14) - Math.pow(1 - w, 0.14));
  const levels = SEA_LEVELS[land];
  const i = Math.max(1, COVER.findIndex((c) => w <= c));
  const t = (w - COVER[i - 1]!) / (COVER[i]! - COVER[i - 1]!);
  return levels[i - 1]! + (levels[i]! - levels[i - 1]!) * t;
}
