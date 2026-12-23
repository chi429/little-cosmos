import type { LandKind } from '../../types/planet';
import { clamp } from '../../utils/math';

/** Shares of the globe under water for which each landscape's sea level was measured. */
const COVER = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1];
/** Averages over several seeds and levels of detail; see bake.ts for the terrain itself. */
const SEA_LEVELS: Record<Exclude<LandKind, 'natural'>, number[]> = {
  mountains: [0.2, 0.36, 0.442, 0.496, 0.558, 0.687, 0.93],
  canyons: [0.1, 0.235, 0.504, 0.57, 0.603, 0.638, 0.69],
  craters: [0.34, 0.457, 0.49, 0.515, 0.541, 0.595, 0.72],
  volcanoes: [0.3, 0.377, 0.432, 0.481, 0.55, 0.699, 0.92],
  dunes: [0.31, 0.379, 0.429, 0.477, 0.53, 0.601, 0.7],
  islands: [0.22, 0.341, 0.415, 0.469, 0.541, 0.698, 0.84],
};

/** The height that leaves about this share of a world under water, or -1 when it is dry. */
export function seaLevel(land: LandKind, water: number): number {
  if (water < 0.002) return -1;
  const w = clamp(water, 0, 1);
  if (land === 'natural') return 0.5 + 0.135 * 4.91 * (Math.pow(w, 0.14) - Math.pow(1 - w, 0.14));
  const levels = SEA_LEVELS[land];
  const i = Math.max(1, COVER.findIndex((c) => w <= c));
  const t = (w - COVER[i - 1]!) / (COVER[i]! - COVER[i - 1]!);
  return levels[i - 1]! + (levels[i]! - levels[i - 1]!) * t;
}
