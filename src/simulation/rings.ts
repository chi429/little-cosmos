/**
 * Rings made from moons. A moon drawn inside the breaking line is pulled apart,
 * and what is left of it settles into a band of rings in its own colour.
 */
import type { Planet, RingBand } from '../types/planet';
import { clamp, smoothstep } from '../utils/math';
import { moonLook } from './planetFactory';

/** How close a moon can come before its world tears it apart, in planet radii. */
export const BREAK_REACH = 1.55;
/** Bands a world's rings can hold. Past this, the innermost ones mix. */
export const MAX_BANDS = 6;
/** A world's own rings count as this much moon once others join them. */
const OWN_RINGS: RingBand = { color: null, size: 0.4 };

const mix = (a: RingBand, b: RingBand): RingBand => {
  const size = a.size + b.size;
  const names = [...(a.names ?? []), ...(b.names ?? [])];
  const known = names.length ? { names } : {};
  if (a.color === null || b.color === null) return { color: a.color ?? b.color, size, ...known };
  const part = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  const color = [1, 3, 5]
    .map((at) => Math.round((part(a.color!, at) * a.size + part(b.color!, at) * b.size) / size))
    .map((v) => v.toString(16).padStart(2, '0'));
  return { color: `#${color.join('')}`, size, ...known };
};

/** The rings a world is showing, from the inside out. */
export const ringBands = (p: Pick<Planet, 'rings' | 'ringBands'>): readonly RingBand[] =>
  !p.rings ? [] : p.ringBands.length ? p.ringBands : [OWN_RINGS];

/** Outer edge of each band, as a share of the way across the rings. The last is always 1. */
export function ringEdges(bands: readonly RingBand[]): number[] {
  // Even a tiny moon leaves a band wide enough to see.
  const widths = bands.map((b) => Math.max(b.size, 0.07));
  const total = widths.reduce((a, b) => a + b, 0);
  let at = 0;
  return widths.map((w, i) => (i === widths.length - 1 ? 1 : (at += w / total)));
}

/** How solid the rings look, 0–1: one small moon leaves only a veil. */
export function ringFill(bands: readonly RingBand[]): number {
  if (!bands.length || bands.some((b) => b.color === null)) return 1;
  return 0.42 + 0.58 * smoothstep(0.02, 0.2, bands.reduce((sum, b) => sum + b.size, 0));
}

/** Colours of moon in a world's rings. */
export const ringColors = (p: Pick<Planet, 'rings' | 'ringBands'>): string[] => [
  ...new Set(ringBands(p).flatMap((b) => (b.color ? [b.color] : []))),
];

/** What a world's rings were made from, by name where there is one. Empty if no moon went into them. */
export function madeFrom(p: Pick<Planet, 'ringBands'>): string {
  const moons = p.ringBands.filter((b) => b.color !== null);
  const names = moons.flatMap((b) => b.names ?? []);
  // Bands that have mixed hold more names than there are bands.
  const others = Math.max(0, moons.length - names.length);
  if (!names.length) return others === 0 ? '' : others === 1 ? 'a moon' : `${others} moons`;
  const parts = others ? [...names, others === 1 ? 'another moon' : `${others} more moons`] : names;
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/** Break a moon up and add it to its world's rings. */
export function shatterMoon(p: Planet, index: number): Planet {
  if (index < 0 || index >= p.moons) return p;
  const { color, size, name } = moonLook(p, index);
  const bands: RingBand[] = [...ringBands(p), { color, size: clamp(size, 0.01, 1), ...(name?.trim() ? { names: [name.trim()] } : {}) }];
  while (bands.length > MAX_BANDS) bands.splice(0, 2, mix(bands[0]!, bands[1]!));
  // The others keep their looks, which would otherwise follow their place in line.
  const kept = Array.from({ length: p.moons }, (_, i) => moonLook(p, i)).filter((_, i) => i !== index);
  return {
    ...p, moons: p.moons - 1, moonLooks: [...kept, ...p.moonLooks.slice(p.moons)], rings: true, ringBands: bands,
  };
}
