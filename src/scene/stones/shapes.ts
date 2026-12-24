/** The shape of everything that can be picked up. Each stands on the ground at 0 and is about 1 tall. */
import * as THREE from 'three';
import { outlines, type Face } from '../../simulation/crystal';
import type { Find } from '../../simulation/finds';
import { clamp, smoothstep } from '../../utils/math';
import { chance, nearestOf, rough } from './grit';

export type V = readonly [number, number, number];
/** What each part is made of, for the shader. The first fourteen go in the order of FINDS. */
export const PART = {
  'bubble-stone': 0, 'night-glass': 1, 'blue-ice': 2, pebble: 3, 'singing-sand': 4, 'sharp-stone': 5, 'iron-stone': 6,
  'glass-bead': 7, sulphur: 8, pumice: 9, 'layer-stone': 10, salt: 11, 'nitrogen-frost': 12, 'dark-rubble': 13,
  /** Something with only one thing in it; see elements.ts. */
  pure: 14, matrix: 15, shadow: 16,
} as const;

/** How finely each is made: a crumb, lying about, small on the shelf, and in somebody's hand. */
export type Detail = 'crumb' | 'low' | 'high' | 'shelf' | 'held';
const pick = (d: Detail, crumb: number, low: number, high: number, shelf: number, held: number) => ({ crumb, low, high, shelf, held })[d];
/** Squares along each of the twelve edges of the ball that a stone is made from. */
export const fine = (d: Detail) => pick(d, 4, 6, 10, 40, 84);

/** A row of numbers that look like luck, and are the same every time. */
export const luck = (seed: number) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

interface Ball { ways: Float32Array; index: Uint32Array }
const balls = new Map<number, Ball>();
/** A ball of evenly sized squares, with every corner shared by those that meet there. */
function ball(n: number): Ball {
  const known = balls.get(n);
  if (known) return known;
  const wide = n + 1;
  const names = new Int32Array(wide ** 3).fill(-1);
  const ways: number[] = [];
  const index: number[] = [];
  const even = (i: number) => Math.tan(((i / n) * 2 - 1) * (Math.PI / 4));
  const corner = (i: number, j: number, k: number) => {
    const name = (i * wide + j) * wide + k;
    if (names[name]! < 0) {
      names[name] = ways.length / 3;
      const [x, y, z] = [even(i), even(j), even(k)];
      const l = Math.hypot(x, y, z);
      ways.push(x / l, y / l, z / l);
    }
    return names[name]!;
  };
  for (let side = 0; side < 6; side++) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const far = side % 2 ? n : 0;
    const at = (p: number, q: number) => (side < 2 ? corner(far, p, q) : side < 4 ? corner(q, far, p) : corner(p, q, far));
    const [c0, c1, c2, c3] = [at(a, b), at(a + 1, b), at(a + 1, b + 1), at(a, b + 1)];
    // Cut across the shorter way every other time, so that no direction shows. Always seen from outside.
    const two = (a + b) % 2 ? [c0, c1, c2, c0, c2, c3] : [c0, c1, c3, c1, c2, c3];
    if (far) index.push(...two); else index.push(two[0]!, two[2]!, two[1]!, two[3]!, two[5]!, two[4]!);
  }
  const made = { ways: new Float32Array(ways), index: new Uint32Array(index) };
  balls.set(n, made);
  return made;
}

interface Piece { at: Float32Array; out: Float32Array; bit: Float32Array; index: Uint32Array }

export class Shape {
  private readonly pieces: Piece[] = [];
  private loose = { at: [] as number[], out: [] as number[], bit: [] as number[] };

  /** One triangle, with the way each corner looks, and how far in the shade it is. */
  tri(corners: readonly [V, V, V], out: readonly [V, V, V], part: number, own: number, hollow: V = [0, 0, 0]) {
    corners.forEach((p, i) => { this.loose.at.push(...p); this.loose.out.push(...out[i]!); this.loose.bit.push(own, part, hollow[i]!); });
  }
  /** A ball pushed out of shape. `form` takes the way out from its middle, and gives the point there. */
  lump(form: (x: number, y: number, z: number, most: number) => V, n: number, part: number, own = 0) {
    const { ways, index } = ball(n);
    const many = ways.length / 3;
    const at = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) at.set(form(ways[i * 3]!, ways[i * 3 + 1]!, ways[i * 3 + 2]!, n / 2.4), i * 3);
    const out = new Float32Array(many * 3);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3];
      const [ux, uy, uz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
      const [wx, wy, wz] = [at[c]! - at[a]!, at[c + 1]! - at[a + 1]!, at[c + 2]! - at[a + 2]!];
      const [nx, ny, nz] = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx];
      for (const k of [a, b, c]) { out[k]! += nx; out[k + 1]! += ny; out[k + 2]! += nz; }
    }
    for (let i = 0; i < many * 3; i += 3) { const l = Math.hypot(out[i]!, out[i + 1]!, out[i + 2]!) || 1; out[i]! /= l; out[i + 1]! /= l; out[i + 2]! /= l; }
    // Whatever lies deeper than everything round it is in the shade, and gathers dust.
    let worn = at.slice();
    const [sum, times] = [new Float32Array(many * 3), new Float32Array(many)];
    for (let round = 0; round < Math.max(2, Math.round(n / 9)); round++) {
      sum.fill(0); times.fill(0);
      for (let i = 0; i < index.length; i += 3) for (let k = 0; k < 3; k++) {
        const [a, b] = [index[i + k]!, index[i + ((k + 1) % 3)]!];
        sum[a * 3]! += worn[b * 3]!; sum[a * 3 + 1]! += worn[b * 3 + 1]!; sum[a * 3 + 2]! += worn[b * 3 + 2]!; times[a]!++;
      }
      for (let i = 0; i < many; i++) for (let k = 0; k < 3; k++) sum[i * 3 + k]! /= times[i]! || 1;
      worn = sum.slice();
    }
    const bit = new Float32Array(many * 3);
    for (let i = 0; i < many; i++) {
      const j = i * 3;
      const deep = (worn[j]! - at[j]!) * out[j]! + (worn[j + 1]! - at[j + 1]!) * out[j + 1]! + (worn[j + 2]! - at[j + 2]!) * out[j + 2]!;
      bit.set([own, part, clamp(deep * 26, -1, 1)], j);
    }
    this.pieces.push({ at, out, bit, index });
    return this;
  }
  /** Something with flat sides, cut out by these planes, with its edges a little worn. `place` says where each corner of it goes. */
  cut(faces: readonly Face[], place: (p: V) => V, part: number, own: number, bevel: number, shade: (p: V) => number = () => 0) {
    const middle = place([0, 0, 0]);
    const way = (n: V): V => { const p = place(n); const d = [p[0] - middle[0], p[1] - middle[1], p[2] - middle[2]]; const l = Math.hypot(...d) || 1; return [d[0]! / l, d[1]! / l, d[2]! / l]; };
    const sheets = outlines(faces);
    sheets.forEach((sheet, f) => {
      if (sheet.length < 3) return;
      const face = faces[f]!;
      const n = way([face.x, face.y, face.z]);
      const mid = sheet.reduce((s, p) => [s[0] + p.x / sheet.length, s[1] + p.y / sheet.length, s[2] + p.z / sheet.length] as const, [0, 0, 0] as V);
      const inner = sheet.map((p): V => {
        const l = Math.hypot(p.x - mid[0], p.y - mid[1], p.z - mid[2]);
        const k = Math.min(0.4, (bevel * 1.4) / Math.max(l, 1e-4));
        return [p.x + (mid[0] - p.x) * k, p.y + (mid[1] - p.y) * k, p.z + (mid[2] - p.z) * k];
      });
      const put3 = (a: V, b: V, c: V, na: V, nb: V, nc: V) => {
        const [p, q, r] = [place(a), place(b), place(c)];
        const turn = ((q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1])) * n[0] + ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2])) * n[1] + ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * n[2];
        const dark = [shade(p), shade(q), shade(r)] as const;
        if (turn >= 0) this.tri([p, q, r], [na, nb, nc], part, own, dark); else this.tri([p, r, q], [na, nc, nb], part, own, [dark[0], dark[2], dark[1]]);
      };
      for (let i = 1; i < inner.length - 1; i++) put3(inner[0]!, inner[i]!, inner[i + 1]!, n, n, n);
      sheet.forEach((a, i) => {
        const j = (i + 1) % sheet.length;
        const b = sheet[j]!;
        // Whichever face is on the other side of this edge.
        const other = faces.find((g, k) => k !== f && Math.abs(a.x * g.x + a.y * g.y + a.z * g.z - g.d) < 1e-4 && Math.abs(b.x * g.x + b.y * g.y + b.z * g.z - g.d) < 1e-4);
        const o = other ? way([other.x, other.y, other.z]) : n;
        const s = [n[0] + o[0], n[1] + o[1], n[2] + o[2]];
        const l = Math.hypot(...s) || 1;
        const e: V = [s[0]! / l, s[1]! / l, s[2]! / l];
        const [p, q]: [V, V] = [[a.x, a.y, a.z], [b.x, b.y, b.z]];
        put3(p, q, inner[j]!, e, e, n);
        put3(p, inner[j]!, inner[i]!, e, n, n);
      });
    });
    return this;
  }
  /** The dark patch under it, which the shader draws out away from the sun. */
  shadow(wide: number) {
    const many = 18;
    const up: V = [0, 1, 0];
    const rim = (i: number): V => { const a = (i / many) * Math.PI * 2; return [Math.cos(a) * wide, 0, Math.sin(a) * wide]; };
    for (let i = 0; i < many; i++) {
      this.loose.at.push(0, 0, 0, ...rim(i + 1), ...rim(i));
      for (let k = 0; k < 3; k++) { this.loose.out.push(...up); this.loose.bit.push(k ? 1 : 0, PART.shadow, 0); }
    }
    return this;
  }
  build() {
    const { at, out, bit } = this.loose;
    const all = [...this.pieces, { at: new Float32Array(at), out: new Float32Array(out), bit: new Float32Array(bit), index: Uint32Array.from({ length: at.length / 3 }, (_, i) => i) }];
    const join = (part: 'at' | 'out' | 'bit') => { const long = new Float32Array(all.reduce((n, p) => n + p[part].length, 0)); let i = 0; for (const p of all) { long.set(p[part], i); i += p[part].length; } return new THREE.BufferAttribute(long, 3); };
    const index = new Uint32Array(all.reduce((n, p) => n + p.index.length, 0));
    let [i, from] = [0, 0];
    for (const p of all) { for (const k of p.index) index[i++] = k + from; from += p.at.length / 3; }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', join('at'));
    g.setAttribute('normal', join('out'));
    g.setAttribute('aBit', join('bit'));
    g.setIndex(new THREE.BufferAttribute(index, 1));
    g.instanceCount = 0;
    return g;
  }
}

/** Planes all round, at about the same distance: the more there are, the rounder it comes out. */
export const chipped = (many: number, seed: number, uneven: number, far = 0.5): Face[] => {
  const r = luck(seed);
  return Array.from({ length: many }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / many;
    const flat = Math.sqrt(1 - y * y);
    const a = i * 2.39996 + r() * 0.9;
    const p = { x: Math.cos(a) * flat + (r() - 0.5) * 0.5, y: y + (r() - 0.5) * 0.4, z: Math.sin(a) * flat + (r() - 0.5) * 0.5 };
    const l = Math.hypot(p.x, p.y, p.z);
    return { x: p.x / l, y: p.y / l, z: p.z / l, d: far * (1 - r() * uneven) };
  });
};
/** Six sides at right angles, with some of the corners knocked off. */
export const block = (w: number, h: number, d: number, chips: number, seed: number): Face[] => {
  const r = luck(seed);
  const sides: Face[] = [[1, 0, 0, w], [-1, 0, 0, w], [0, 1, 0, h], [0, -1, 0, h], [0, 0, 1, d], [0, 0, -1, d]].map(([x, y, z, far]) => ({ x: x!, y: y!, z: z!, d: far! / 2 }));
  for (let i = 0; i < chips; i++) {
    const [x, y, z] = [(i & 1 ? 1 : -1) * (0.5 + r()), (i & 2 ? 1 : -1) * (0.4 + r()), (i & 4 ? 1 : -1) * (0.5 + r())];
    const l = Math.hypot(x, y, z);
    sides.push({ x: x / l, y: y / l, z: z / l, d: ((Math.abs(x) * w + Math.abs(y) * h + Math.abs(z) * d) / 2 / l) * (0.76 + r() * 0.16) });
  }
  return sides;
};
/** How far it is from the middle of something with these flat sides to its surface, each way. `worn` rounds its edges. */
export const reach = (faces: readonly Face[], worn: number) => (x: number, y: number, z: number) => {
  let sum = 0;
  for (const f of faces) { const c = f.x * x + f.y * y + f.z * z; if (c > 0.05) sum += Math.exp(-f.d / c / worn); }
  return -worn * Math.log(sum);
};
/** The same for glass, which breaks in hollows like the inside of a shell. */
export const flaked = (faces: readonly Face[], worn: number) => {
  const flat = reach(faces.map((f) => ({ ...f, d: f.d * 1.13 })), worn);
  return (x: number, y: number, z: number) => {
    let sum = Math.exp(-flat(x, y, z) / worn);
    faces.forEach((f, i) => {
      const wide = 0.42 + 0.8 * chance(i, 5);
      const c = (f.x * x + f.y * y + f.z * z) * (f.d + wide);
      const under = c * c - f.d * f.d - 2 * f.d * wide;
      if (c > 0 && under > 0) sum += Math.exp(-(c - Math.sqrt(under)) / worn);
    });
    return -worn * Math.log(sum);
  };
};
/** How deep the bubbles in it go at a place: of several sizes, down to the finest that would show. */
function holes(x: number, y: number, z: number, most: number, sizes: readonly (readonly [many: number, wide: number, share: number])[]): number {
  let deep = 0;
  for (const [many, wide, share] of sizes) {
    if (many * 2 > most) break;
    const [far, own, other] = nearestOf(x * many, y * many, z * many, many);
    const r = wide * (0.45 + 0.55 * other);
    if (own < share && far < r) deep = Math.max(deep, Math.sqrt(r * r - far * far) / many);
  }
  return deep;
}
/** Turns a shape about, tips it over, and stands it somewhere. */
export const put = (x: number, y: number, z: number, size: number, round = 0, tip = 0) => ([a, b, c]: V): V => {
  const [ct, st, cr, sr] = [Math.cos(tip), Math.sin(tip), Math.cos(round), Math.sin(round)];
  const [b2, c2] = [b * ct - c * st, b * st + c * ct];
  return [x + (a * cr + c2 * sr) * size, y + b2 * size, z + (c2 * cr - a * sr) * size];
};

/** A crystal of sulphur: two pointed ends, back to back, with the very tips cut off. */
export const pointed = (r: () => number): Face[] => {
  const steep = 0.40 + r() * 0.10;
  const faces: Face[] = [0, 1, 2, 3].flatMap((k) => [1, -1].map((up) => { const w = (k * Math.PI) / 2 + 0.78; const c = Math.cos(steep); return { x: Math.cos(w) * c * (k % 2 ? 1 : 0.8), y: up * Math.sin(steep), z: Math.sin(w) * c, d: 0.34 + r() * 0.05 }; }))
    .map((f) => { const l = Math.hypot(f.x, f.y, f.z); return { x: f.x / l, y: f.y / l, z: f.z / l, d: f.d }; });
  faces.push({ x: 0, y: 1, z: 0, d: 0.52 + r() * 0.12 }, { x: 0, y: -1, z: 0, d: 0.6 });
  return faces;
};

const SHAPES: Record<Find, (d: Detail) => Shape> = {
  'bubble-stone': (d) => {
    const far = reach(chipped(13, 5, 0.42, 0.56), 0.035);
    return new Shape().lump((x, y, z, most) => {
      let r = far(x, y, z);
      const [a, b, c] = [x * r, y * r, z * r];
      r += 0.055 * rough(a, b, c, 1.9, most, 0.55);
      r -= holes(a, b * 1.25, c, most, [[2.9, 0.44, 0.5], [5.4, 0.46, 0.62], [10.5, 0.46, 0.66], [19, 0.46, 0.6]]) * 1.05;
      return [x * r * 1.08, 0.44 + y * r * 0.95, z * r];
    }, fine(d), PART['bubble-stone']).shadow(0.62);
  },
  'night-glass': (d) => {
    const far = flaked(chipped(15, 11, 0.40, 0.5), 0.013);
    const s = new Shape().lump((x, y, z, most) => { const r = far(x, y, z) + 0.004 * rough(x, y, z, 5, most); return [x * r * 0.94, 0.46 + y * r * 1.22, z * r * 0.78]; }, fine(d), PART['night-glass']);
    if (d === 'low' || d === 'high') {
      const chip = flaked(chipped(9, 31, 0.5, 0.5), 0.01);
      s.lump((x, y, z) => { const r = chip(x, y, z) * 0.42; return put(0.56, 0.10, 0.22, 1, 1.4, 1.2)([x * r, y * r * 1.2, z * r * 0.6]); }, pick(d, 3, 4, 6, 8, 8), PART['night-glass'], 0.5);
    }
    return s.shadow(0.54);
  },
  'blue-ice': (d) => {
    const chunk = (faces: readonly Face[], place: (p: V) => V, n: number, own: number) => {
      const far = reach(faces, 0.022);
      s.lump((x, y, z, most) => {
        let r = far(x, y, z);
        const [a, b, c] = [x * r, y * r, z * r];
        // Melting leaves shallow scoops.
        r += 0.075 * (nearestOf(a * 2.7 + 3, b * 2.7, c * 2.7, 4)[0] - 0.5) + 0.012 * rough(a, b, c, 4, most);
        return place([x * r, y * r, z * r]);
      }, n, PART['blue-ice'], own);
    };
    const s = new Shape();
    chunk(block(0.86, 1.02, 0.72, 8, 3), put(0, 0.46, 0, 1, 0.3, 0.2), fine(d), 0);
    if (d === 'low' || d === 'high') {
      chunk(block(0.5, 0.56, 0.46, 7, 9), put(0.62, 0.14, 0.26, 1, 1.1, -0.4), Math.round(fine(d) * 0.6), 0.35);
      chunk(block(0.34, 0.32, 0.38, 6, 14), put(-0.55, 0.08, 0.34, 1, 0.7, 0.6), Math.round(fine(d) * 0.5), 0.7);
    }
    return s.shadow(0.6);
  },
  pebble: (d) => {
    const s = new Shape();
    const round = (at: V, w: number, h: number, deep: number, own: number, n: number) => s.lump((x, y, z, most) => {
      const k = 1 + 0.13 * rough(x + own * 9, y, z, 0.8, Math.min(most, 1.7)) + 0.007 * rough(x, y, z, 9, most);
      // Worn flat a little, above and below.
      const flat = 1 - 0.10 * smoothstep(0.55, 1, Math.abs(y));
      return [at[0] + x * w * k, at[1] + y * h * k * flat, at[2] + z * deep * k];
    }, n, PART.pebble, own);
    round([0, 0.38, 0], 0.72, 0.42, 0.56, 0, Math.min(56, fine(d)));
    if (d === 'held' || d === 'shelf') return s;
    round([0.96, 0.18, 0.40], 0.36, 0.21, 0.30, 0.37, Math.round(fine(d) * 0.7));
    round([-0.58, 0.13, 0.80], 0.26, 0.15, 0.32, 0.74, Math.round(fine(d) * 0.7));
    return s.shadow(0.95);
  },
  'singing-sand': (d) => {
    // As much as fits in two hands, as it settles by itself.
    if (d === 'held' || d === 'shelf') return new Shape().lump((x, y, z, most) => {
      const down = Math.acos(clamp(y, -1, 1)) / (Math.PI / 2);
      const flat = Math.hypot(x, z) || 1;
      const [c, s] = [x / flat, z / flat];
      const out = down <= 1 ? down : 2 - down;
      const wide = out * (0.95 + 0.10 * rough(c, s, 3, 1.1, 9));
      const steep = Math.sqrt((1 - out) ** 2 + 0.022) - 0.1483;
      const h = down <= 1 ? 0.62 * steep * (1 + 0.22 * rough(c * wide, 1, s * wide, 1.7, 5)) + 0.016 * rough(c * wide, 2, s * wide, 8, most) : -0.09 * (1 - out ** 3);
      return [c * wide, h, s * wide];
    }, fine(d), PART['singing-sand']);
    // A little dune: a long slope up from the wind, a steep one down the other side, and two horns.
    const s = new Shape();
    const n = pick(d, 12, 16, 26, 26, 26);
    const high = (x: number, z: number) => {
      const across = x - 0.42 + z * z * 0.42;
      return (smoothstep(-1.7, 0, across) ** 1.3 * smoothstep(0.42, 0.02, across) * smoothstep(1.4, 0.2, Math.abs(z))) * 0.72 - 0.02;
    };
    const at = (i: number, j: number): V => { const [x, z] = [(i / n) * 3 - 1.8, (j / n) * 2.9 - 1.45]; return [x, high(x, z), z]; };
    const out = ([x, , z]: V): V => { const e = 0.03; const [a, b] = [(high(x + e, z) - high(x - e, z)) / (2 * e), (high(x, z + e) - high(x, z - e)) / (2 * e)]; const l = Math.hypot(a, 1, b); return [-a / l, 1 / l, -b / l]; };
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const [a, b, c, e] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      if (Math.max(a[1], b[1], c[1], e[1]) < -0.015) continue;
      s.tri([a, c, b], [out(a), out(c), out(b)], PART['singing-sand'], 0);
      s.tri([a, e, c], [out(a), out(e), out(c)], PART['singing-sand'], 0);
    }
    return s;
  },
  'sharp-stone': (d) => {
    const broken = (seed: number, size: number, place: (p: V) => V, n: number, own: number) => {
      const far = reach([...chipped(11, seed, 0.5, 0.54), ...chipped(44, seed + 9, 0.12, 0.60)], 0.008);
      s.lump((x, y, z, most) => {
        let r = far(x, y, z);
        const [a, b, c] = [x * r, y * r, z * r];
        r += 0.030 * rough(a + seed, b, c, 3.1, most, 0.58) - 0.035 * Math.abs(rough(a, b + seed, c, 2.1, Math.min(most, 4.3)));
        return place([x * r * 1.15 * size, y * r * 1.08 * size, z * r * size]);
      }, n, PART['sharp-stone'], own);
    };
    const s = new Shape();
    broken(23, 1, put(0, 0.44, 0, 1, 0.2, 0.2), fine(d), 0);
    if (d === 'low' || d === 'high') broken(41, 0.4, put(-0.62, 0.12, 0.28, 1, 0.9, 0.5), Math.round(fine(d) * 0.6), 0.4);
    return s.shadow(0.62);
  },
  'iron-stone': (d) => {
    const far = reach(chipped(12, 77, 0.36, 0.56), 0.04);
    return new Shape().lump((x, y, z, most) => {
      let r = far(x, y, z);
      const [a, b, c] = [x * r, y * r, z * r];
      // Pressed all over with dents, as if by thumbs, from the way it came down through the air, and sharp where two of them meet.
      const bend = 0.12 * rough(a, b, c, 2, Math.min(most, 4));
      const [wide, small] = [nearestOf(a * 4.1 + bend, b * 4.1, c * 4.1 + bend, 6)[0], most > 12 ? nearestOf(a * 8.3, b * 8.3 + bend, c * 8.3, 7)[0] : 0.5];
      r += 0.155 * (Math.min(wide, 0.8) ** 1.5 - 0.35) + 0.03 * (Math.min(small, 0.8) - 0.5) + 0.010 * rough(a, b, c, 9, most);
      return [x * r * 1.3, 0.42 + y * r * 0.95, z * r * 0.95];
    }, fine(d), PART['iron-stone']).shadow(0.62);
  },
  'glass-bead': (d) => {
    const s = new Shape();
    const bead = (x: number, y: number, z: number, r: number, own: number, n: number) => s.lump((a, b, c) => {
      const k = r * (1 + 0.025 * rough(a + own * 7, b, c, 0.9, 1));
      return [x + a * k, y + b * k * 0.97, z + c * k];
    }, n, PART['glass-bead'], own);
    bead(0, 0.5, 0, 0.5, 0, Math.min(48, fine(d)));
    if (d === 'held' || d === 'shelf') return s;
    bead(0.86, 0.28, 0.32, 0.29, 0.35, Math.round(fine(d) * 0.7));
    bead(-0.34, 0.2, 0.8, 0.21, 0.7, Math.round(fine(d) * 0.7));
    return s.shadow(0.8);
  },
  sulphur: (d) => {
    const crust = (x: number, z: number) => 0.13 * (1 - 0.8 * (x * x + z * z));
    const far = reach(chipped(16, 8, 0.3, 0.62), 0.05);
    const s = new Shape().lump((x, y, z, most) => {
      let r = far(x, y, z);
      r += 0.09 * rough(x * r, y * r, z * r, 2.4, most, 0.6);
      return [x * r * 1.08, 0.07 + y * r * (y > 0 ? 0.30 : 0.46), z * r * 0.95];
    }, Math.min(64, fine(d)), PART.matrix);
    const r = luck(17);
    const many = pick(d, 4, 7, 15, 46, 90);
    for (let i = 0; i < many; i++) {
      const a = i * 2.39996 + r() * 0.5;
      const away = i < 11 ? 0.40 * Math.sqrt(i / 11) : 0.62 * Math.sqrt(i / many);
      // A few large ones, and a crust of small ones all round them.
      const size = i < 11 ? 0.44 - i * 0.022 + r() * 0.07 : 0.05 + 0.13 * r() ** 2;
      const faces = pointed(r);
      const [x, z] = [Math.cos(a) * away, Math.sin(a) * away];
      s.cut(faces, put(x, crust(x, z) + size * 0.30, z, size, Math.PI / 2 - a + (r() - 0.5) * 0.7, away * 1.7 * (0.6 + r() * 0.8)), PART.sulphur, r(), 0.045, (p) => 1 - smoothstep(0, 0.22, p[1] - crust(p[0], p[2])));
    }
    return s.shadow(0.62);
  },
  pumice: (d) => {
    const far = reach(chipped(15, 19, 0.36, 0.56), 0.06);
    return new Shape().lump((x, y, z, most) => {
      let r = far(x, y, z);
      const [a, b, c] = [x * r, y * r, z * r];
      r += 0.07 * rough(a, b, c, 1.7, most, 0.55);
      // Drawn out the way the lava was going when it froze.
      const [u, v] = [a * 0.92 + b * 0.39, b * 0.92 - a * 0.39];
      r -= holes(u * 0.42, v, c, most, [[4.2, 0.42, 0.5], [8.6, 0.46, 0.62], [17, 0.48, 0.7], [30, 0.48, 0.7]]) * 0.8;
      return [x * r * 1.14, 0.43 + y * r * 0.92, z * r * 1.02];
    }, fine(d), PART.pumice).shadow(0.64);
  },
  'layer-stone': (d) => {
    const slab = (faces: readonly Face[], place: (p: V) => V, n: number, own: number) => {
      const far = reach(faces, 0.012);
      const beds = Math.min(27, n / 3);
      s.lump((x, y, z, most) => {
        let r = far(x, y, z);
        const [a, b, c] = [x * r, y * r, z * r];
        r += 0.026 * rough(a, b * 1.6, c, 2.6, most, 0.55);
        // Thin beds one on another, some of them harder than others, so that they stand out.
        const h = y * r;
        const bed = Math.floor(h * beds + 0.9 * rough(a, 0, c, 1.2, 2.5) + own * 40);
        const out = 1 + 0.075 * (chance(bed, 3) - 0.5) + 0.15 * (chance(Math.floor(bed / 4), 4) - 0.55) * smoothstep(0.95, 0.5, Math.abs(y));
        return place([x * r * out, h, z * r * out]);
      }, n, PART['layer-stone'], own);
    };
    const s = new Shape();
    slab(block(1.3, 0.86, 0.96, 7, 70), put(0, 0.38, 0, 1, 0.5, 0.04), fine(d), 0);
    if (d === 'low' || d === 'high') slab(block(0.6, 0.24, 0.46, 6, 5), put(0.86, 0.07, 0.42, 1, 1.9, 0.22), Math.round(fine(d) * 0.6), 0.9);
    return s.shadow(0.74);
  },
  salt: (d) => {
    const s = new Shape();
    const r = luck(43);
    const many = pick(d, 4, 7, 13, 26, 38);
    for (let i = 0; i < many; i++) {
      const a = i * 2.39996;
      const far = 0.60 * Math.sqrt(i / many);
      const size = i ? 0.10 + 0.34 * r() ** 1.5 : 0.64;
      // Most have grown out of the one in the middle, and stand the same way as it does.
      const same = r() < 0.6;
      const h = size * (0.40 + 0.25 * r()) * (1 - far * 0.35) + (i && same ? 0.22 * r() * (1 - far) : 0);
      s.cut(block(1, 0.82 + r() * 0.3, 0.86 + r() * 0.26, 0, 1), put(Math.cos(a) * far, h, Math.sin(a) * far, size, same ? 0.35 : r() * 1.6, same ? 0.05 : (r() - 0.5) * 0.8), PART.salt, r(), 0.022, (p) => 0.8 * smoothstep(0.24, 0.0, p[1]));
    }
    return s.shadow(0.70);
  },
  'nitrogen-frost': (d) => {
    const s = new Shape();
    // Drifted together, and frozen hard.
    const drift = (at: V, w: number, h: number, seed: number, n: number) => {
      const far = reach(chipped(13, seed, 0.34, 0.56), 0.055);
      s.lump((x, y, z, most) => {
        let r = far(x, y, z);
        const [a, b, c] = [x * r + seed, y * r, z * r];
        r += 0.085 * rough(a, b, c, 1.9, most, 0.62) + 0.05 * (0.5 - nearestOf(a * 4.3, b * 4.3, c * 4.3, 9)[0]);
        return [at[0] + x * r * w, at[1] + y * r * h, at[2] + z * r * w];
      }, n, PART['nitrogen-frost'], (seed % 10) / 10);
    };
    if (d === 'held' || d === 'shelf') { drift([0, 0.44, 0], 1.04, 0.90, 13, fine(d)); return s; }
    drift([0, 0.10, 0], 1.5, 0.74, 13, fine(d));
    drift([0.86, 0.02, 0.34], 1.2, 0.46, 27, Math.round(fine(d) * 0.8));
    drift([-0.74, 0.03, 0.46], 1.2, 0.56, 38, Math.round(fine(d) * 0.8));
    return s.shadow(1.2);
  },
  'dark-rubble': (d) => {
    const s = new Shape();
    const piece = (seed: number, size: number, at: V, n: number) => {
      const far = reach(chipped(12, seed, 0.42, 0.55), 0.03);
      s.lump((x, y, z, most) => {
        let r = far(x, y, z);
        const [a, b, c] = [x * r + seed, y * r, z * r];
        // It crumbles, and is all knobs.
        r += 0.085 * (0.55 - nearestOf(a * 3.4, b * 3.4, c * 3.4, 2)[0]) + (most > 14 ? 0.045 * (0.5 - nearestOf(a * 8.3, b * 8.3, c * 8.3, 3)[0]) : 0) + 0.05 * rough(a, b, c, 3.2, most, 0.62);
        return [at[0] + x * r * size * 1.12, at[1] + y * r * size * 0.96, at[2] + z * r * size];
      }, n, PART['dark-rubble'], (seed % 7) / 7);
    };
    if (d === 'held' || d === 'shelf') { piece(60, 1, [0, 0.44, 0], fine(d)); return s; }
    piece(60, 0.9, [0, 0.36, 0], fine(d));
    const r = luck(53);
    for (let i = 1; i < pick(d, 2, 4, 6, 6, 6); i++) { const a = i * 2.39996; const far = 0.46 + 0.36 * r(); const size = 0.22 + 0.30 * r(); piece(60 + i, size, [Math.cos(a) * far, size * 0.36, Math.sin(a) * far], Math.max(3, Math.round(fine(d) * 0.5))); }
    return s.shadow(0.8);
  },
};

export const shapeOf = (find: Find, detail: Detail) => SHAPES[find](detail).build();
