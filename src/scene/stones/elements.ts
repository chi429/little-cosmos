/** What each ingredient looks like all by itself: a lump of metal, a crystal, or a gas shut in a glass tube. */
import type { Element } from '../../simulation/materials';
import { PART, Shape, block, chipped, fine, flaked, luck, pointed, put, reach, type Detail } from './shapes';
import { nearestOf, rough } from './grit';

type Rgb = readonly [number, number, number];
interface Pure {
  /** The colour it shines, or the colour of the gas. */
  color: Rgb;
  /** How dull a metal is, from 0 to 1. A gas is 2, and one with electricity running through it is 3. */
  dull: number;
  /** What the air has done to the outside of it, and how much of that there is. */
  skin?: readonly [...Rgb, much: number];
  shape: (d: Detail) => Shape;
}

/** A lump, broken off or poured out. */
const lump = (form: (x: number, y: number, z: number, most: number) => number, wide = 1.1, tall = 0.9) => (d: Detail) =>
  new Shape().lump((x, y, z, most) => { const r = form(x, y, z, most); return [x * r * wide, 0.45 + y * r * tall, z * r]; }, fine(d), PART.pure);

/** Glass, closed at both ends. With `caps`, wires go in there, and the gas lights up. */
const tube = (caps: boolean) => (d: Detail) => {
  const s = new Shape();
  const turned = (wide: (along: number) => number, from: number, to: number, own: number) => s.lump((x, y, z) => {
    const along = Math.asin(Math.max(-1, Math.min(1, y))) / (Math.PI / 2);
    const flat = Math.hypot(x, z) || 1;
    const r = wide(along);
    return [(x / flat) * r, from + (to - from) * (along * 0.5 + 0.5), (z / flat) * r];
  }, Math.min(48, fine(d)), PART.pure, own);
  const round = (along: number, sharp: number) => Math.max(0, 1 - Math.abs(along) ** sharp) ** 0.5;
  if (caps) {
    turned((a) => 0.17 * round(a, 14), 0.06, 0.94, 0);
    for (const up of [0, 1]) turned((a) => 0.182 * round(a, 26), up ? 0.89 : 0, up ? 1 : 0.11, 1);
  } else turned((a) => (a > 0.42 ? 0.20 - 0.165 * Math.min(1, (a - 0.42) / 0.20) ** 0.8 * (1 - 0.1 * a) : 0.20) * round(a, 12), 0, 1, 0);
  return s;
};

const facets = (seed: number, many: number, uneven: number, worn: number) => reach(chipped(many, seed, uneven, 0.54), worn);
const [sodium, magnesium, aluminium, calcium, iron, silicon] = [reach(block(1.02, 0.80, 0.84, 1, 4), 0.030), facets(3, 26, 0.34, 0.006), facets(12, 18, 0.22, 0.10), facets(27, 15, 0.44, 0.014), facets(51, 17, 0.4, 0.016), flaked(chipped(13, 63, 0.44, 0.52), 0.006)];
const graphite = reach(block(1.24, 0.62, 0.92, 6, 21), 0.014);

export const PURE: Record<Element, Pure> = {
  H: { color: [1, 0.20, 0.50], dull: 3, shape: tube(true) },
  N: { color: [0.52, 0.26, 1], dull: 3, shape: tube(true) },
  O: { color: [0.50, 0.62, 1], dull: 3, shape: tube(true) },
  Cl: { color: [0.66, 0.74, 0.20], dull: 2, shape: tube(false) },
  C: {
    color: [0.115, 0.118, 0.125], dull: 0.40,
    // Sheets on sheets.
    shape: lump((x, y, z, most) => { const r = graphite(x, y, z); const h = y * r; return r * (1 + 0.05 * (nearestOf(Math.floor(h * 24 + rough(x, y, z, 1.4, 3)) * 7.3, 1, 1, 9)[1] - 0.5) * (1 - Math.abs(y))) + 0.018 * rough(x * r, h * 2.6, z * r, 3, most, 0.6); }),
  },
  Na: { color: [0.80, 0.79, 0.77], dull: 0.34, skin: [0.42, 0.41, 0.39, 0.42], shape: lump((x, y, z, most) => { const r = sodium(x, y, z); return r + 0.016 * rough(x * r, y * r, z * r, 2.2, most); }, 1, 1) },
  Mg: { color: [0.78, 0.78, 0.79], dull: 0.30, skin: [0.40, 0.40, 0.40, 0.22], shape: lump((x, y, z, most) => { const r = magnesium(x, y, z); const [far, own] = nearestOf(x * r * 5, y * r * 5, z * r * 5, 8); return r + 0.05 * (own - 0.5) - 0.04 * far + 0.008 * rough(x, y, z, 7, most); }) },
  Al: { color: [0.90, 0.91, 0.92], dull: 0.27, shape: lump((x, y, z, most) => { const r = aluminium(x, y, z); return r + 0.085 * rough(x, y, z, 1.5, Math.min(most, 3)) + 0.006 * rough(x, y, z, 9, most); }, 1.25, 0.72) },
  Ca: { color: [0.60, 0.585, 0.54], dull: 0.52, skin: [0.36, 0.35, 0.31, 0.34], shape: lump((x, y, z, most) => { const r = calcium(x, y, z); return r + 0.034 * rough(x * r, y * r, z * r, 3, most, 0.6); }) },
  Fe: { color: [0.52, 0.515, 0.505], dull: 0.38, skin: [0.17, 0.062, 0.022, 0.22], shape: lump((x, y, z, most) => { const r = iron(x, y, z); const [far] = nearestOf(x * r * 6, y * r * 6, z * r * 6, 5); return r - 0.045 * far + 0.02 * rough(x * r, y * r, z * r, 4, most, 0.6); }) },
  Ni: {
    color: [0.69, 0.635, 0.55], dull: 0.24,
    // It grows in little balls.
    shape: (d) => {
      const s = new Shape();
      const r = luck(9);
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996;
        const [far, size] = [i ? 0.36 + 0.10 * r() : 0, i ? 0.17 + 0.10 * r() : 0.33];
        s.lump((x, y, z, most) => { const k = size * (1 + 0.05 * rough(x + i * 5, y, z, 2.2, Math.min(most, 8)) - 0.05 * nearestOf(x * 3 + i, y * 3, z * 3, 3)[0]); return [Math.cos(a) * far * 1.15 + x * k, 0.36 + (i ? 0.16 * Math.sin(i * 2.1) : 0.04) + y * k, Math.sin(a) * far + z * k]; }, Math.round(fine(d) * (i ? 0.55 : 0.8)), PART.pure);
      }
      return s;
    },
  },
  Si: { color: [0.27, 0.315, 0.39], dull: 0.13, shape: lump((x, y, z, most) => silicon(x, y, z) + 0.004 * rough(x, y, z, 5, most), 1.05, 1) },
  S: {
    color: [1, 1, 1], dull: 0,
    shape: () => {
      const s = new Shape();
      const r = luck(5);
      s.cut(pointed(r), put(0, 0.5, 0, 0.98, 0.5, 0.42), PART.sulphur, 0.55, 0.035);
      s.cut(pointed(r), put(0.42, 0.24, 0.20, 0.50, 1.3, -0.7), PART.sulphur, 0.8, 0.035);
      s.cut(pointed(r), put(-0.36, 0.20, 0.26, 0.38, 0.2, 1.0), PART.sulphur, 0.35, 0.035);
      return s;
    },
  },
};

export const isElement = (what: string): what is Element => what in PURE;
