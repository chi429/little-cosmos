/** A stone as it looks through a lens: a thin slice of it, worked out one dot at a time. */
import { clamp, lerp, smoothstep } from '../utils/math';
import type { Find } from './finds';
import { CARDS } from './materials';

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const dim = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k];
/** A number from 0 to 1 that looks like luck, and is the same every time. */
const luck = (x: number, y: number, n = 0) => { const v = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
const mist = (x: number, y: number, n = 0) => {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smoothstep(0, 1, x - i), smoothstep(0, 1, y - j)];
  return lerp(lerp(luck(i, j, n), luck(i + 1, j, n), u), lerp(luck(i, j + 1, n), luck(i + 1, j + 1, n), u), v);
};
/** The nearest of many points: how far it is, how much further the next one is, two numbers of its own, and the way to it. */
function cell(x: number, y: number, n = 0) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [near, next, a, b, dx, dy] = [9, 9, 0, 0, 0, 0];
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const [cx, cy] = [i + p, j + q];
    const [ox, oy] = [cx + luck(cx, cy, n) - x, cy + luck(cx, cy, n + 1) - y];
    const far = Math.hypot(ox, oy);
    if (far < near) { next = near; near = far; a = luck(cx, cy, n + 2); b = luck(cx, cy, n + 3); dx = ox; dy = oy; } else if (far < next) next = far;
  }
  return { near, edge: next - near, a, b, dx, dy };
}

/** Rough at every size, from coarse to fine. */
const rough = (x: number, y: number, n = 0) => mist(x, y, n) * 0.5 + mist(x * 2.3 + 5, y * 2.3, n + 1) * 0.3 + mist(x * 5.1, y * 5.1 + 9, n + 2) * 0.2;
/** Fine lines where something has cracked: 1 in the middle of one. */
const crack = (x: number, y: number, n: number, wide = 0.035) => smoothstep(wide, 0, Math.abs(rough(x, y, n) - 0.5));
/** Crystals that grew as long thin blades, lying every way: how far inside one this is, and two numbers of its own. */
function blade(x: number, y: number, n: number, long: number, wide: number, share: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  let [deep, a, b, across] = [-9, 0, 0, 0];
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const [cx, cy] = [i + p, j + q];
    if (luck(cx, cy, n + 5) > share) continue;
    const [ox, oy] = [x - cx - luck(cx, cy, n), y - cy - luck(cx, cy, n + 1)];
    const way = luck(cx, cy, n + 2) * Math.PI;
    const [u, v] = [ox * Math.cos(way) + oy * Math.sin(way), oy * Math.cos(way) - ox * Math.sin(way)];
    const size = 0.6 + 0.6 * luck(cx, cy, n + 3);
    const d = Math.min(long * size - Math.abs(u), (wide * size - Math.abs(v)) * 1);
    if (d > deep) { deep = d; a = luck(cx, cy, n + 3); b = luck(cx, cy, n + 4); across = v / (wide * size); }
  }
  return { deep, a, b, across };
}

/** Beads come in three colours, and which one it is depends on its own number, as it does in the scene. */
const BEADS: readonly Rgb[] = [[196, 104, 34], [70, 142, 92], [128, 136, 144]];
export const beadOf = (own: number) => { const k = (own * 13.7) % 1; return k < 0.34 ? 0 : k < 0.67 ? 1 : 2; };
const NIGHT: Rgb = [74, 52, 44];
const DARK: Rgb = [22, 20, 24];
const WHITE: Rgb = [250, 248, 242];

/** The colour at a place in the slice, where the whole of it runs from 0 to 1 both ways. */
function dot(find: Find, x: number, y: number, bead: number): Rgb {
  const { weave, grains } = CARDS[find];
  const colors = grains.map((g) => rgb(g.color));
  const speck = 0.93 + 0.14 * mist(x * 95, y * 95, 40);
  /** Bent a little, since nothing that grew or broke by itself has a straight side. */
  const [bx, by] = [x + 0.030 * (rough(x * 8, y * 8, 50) - 0.5), y + 0.030 * (rough(x * 8, y * 8, 60) - 0.5)];
  /** Lava, set hard: white blades of feldspar lying every way, green olivine, cracked across, and dark pyroxene in between. */
  const lava = (size: number): Rgb => {
    const [feldspar, pyroxene] = [colors[1]!, colors[2]!];
    const g = cell(bx * size * 2.1, by * size * 2.1, 3);
    let c = mix(dim(pyroxene, 0.55 + 0.75 * g.a), dim([112, 84, 60], 0.7 + 0.5 * g.b), g.b > 0.5 ? 0.55 : 0.12);
    c = dim(c, 0.72 + 0.28 * smoothstep(0, 0.09, g.edge));
    for (const [n, k, long, wide] of [[70, 1.6, 0.55, 0.07], [80, 0.9, 0.62, 0.085]] as const) {
      const l = blade(bx * size * k, by * size * k, n, long, wide, 0.86);
      const twin = 0.93 + 0.07 * Math.sign(Math.sin(l.across * 5 + l.a * 9));
      if (l.deep > 0) c = mix(c, dim(feldspar, (0.74 + 0.26 * l.b) * twin), smoothstep(0, 0.018, l.deep));
    }
    const o = cell(bx * size * 0.62 + 3, by * size * 0.62, 21);
    const wide = 0.27 + 0.16 * o.b;
    const out = Math.max(Math.abs(o.dx * 0.9 + o.dy * 0.44), Math.abs(o.dy * 0.9 - o.dx * 0.44) * 0.78, o.near * 0.86) + 0.10 * (rough(x * size * 2, y * size * 2, 12) - 0.5);
    if (o.a < 0.55) {
      const green = mix(dim(colors[0]!, 0.86 + 0.3 * o.b), WHITE, 0.12 * smoothstep(wide, 0, out));
      c = mix(c, dim(mix(green, [58, 50, 30], 0.6 * crack(x * size * 0.9, y * size * 0.9, 33, 0.022)), 0.7 + 0.3 * smoothstep(wide, wide - 0.05, out)), smoothstep(wide + 0.012, wide - 0.012, out));
    }
    return dim(c, speck);
  };
  if (weave === 'crystals') {
    if (grains.length > 1) return lava(6);
    // Clear yellow, brighter where the light comes through, and cracked.
    const c = cell(bx * 4.2, by * 4.2, 1);
    const face = 0.66 + 0.5 * c.a + 0.45 * (c.dx * (c.b - 0.5) + c.dy * (0.5 - c.a));
    let color = mix(dim(colors[0]!, face), [255, 250, 190], 0.45 * smoothstep(0.55, 0.95, rough(x * 7 + c.a * 9, y * 7, 4)));
    color = mix(color, [138, 96, 14], 0.55 * crack(x * 6 + c.b * 20, y * 6, 9, 0.02));
    return dim(mix([92, 62, 10], color, smoothstep(0, 0.045, c.edge)), speck);
  }
  if (weave === 'bubbles') {
    if (grains.length < 2) {
      // Nothing but walls of glass, pulled out long, and more of them deeper down.
      const [u, v] = [bx * 0.94 + by * 0.34, by * 0.94 - bx * 0.34];
      const [top, under, fine] = [cell(u * 4, v * 7.5, 11), cell(u * 6 + 3, v * 10, 13), cell(u * 13, v * 21, 17)];
      const glass = (light: number) => dim(colors[0]!, light);
      const below = mix([54, 47, 42], glass(0.56), smoothstep(0.16, 0.03, under.edge));
      const wall = Math.max(smoothstep(0.17, 0.07, top.edge), top.a > 0.6 ? 0.9 * smoothstep(0.16, 0.06, fine.edge) : 0);
      const lit = 0.86 + 0.28 * clamp(-(top.dx + top.dy) * 1.4, -1, 1) * smoothstep(0.2, 0.06, top.edge) + 0.10 * rough(x * 30, y * 30);
      return dim(mix(dim(below, 0.6 + 0.6 * clamp(0.5 + top.dy, 0, 1)), glass(lit), wall), speck);
    }
    const hole = cell(x * 3.1, y * 3.1, 11);
    const wide = 0.37 * (0.5 + 0.6 * hole.a);
    const from = hole.near + 0.05 * (rough(x * 14, y * 14, 8) - 0.5);
    const inside = smoothstep(wide, wide - 0.025, from);
    // Light falls into a hole from above, and catches the far side of it.
    const depth = mix([20, 18, 20], [128, 118, 110], 0.8 * smoothstep(0.1, -0.75, hole.dy / wide) * smoothstep(0, wide, hole.near) * (0.6 + 0.7 * rough(x * 32, y * 32, 6)));
    return mix(dim(lava(9), 1 - 0.5 * smoothstep(wide + 0.07, wide, from)), depth, inside);
  }
  if (weave === 'glass') {
    const base = find === 'glass-bead' ? BEADS[bead]! : NIGHT;
    // Threads of it, from when it flowed.
    const bent = y * 2.2 + x * 1.3 + 1.5 * rough(x * 1.7, y * 1.9, 3);
    const flow = 0.75 * mist(bent * 1.3, 1, 3) + 0.25 * mist(bent * 5, 2, 4);
    const c = mix(dim(base, 0.62 + 0.42 * flow), WHITE, 0.16 * smoothstep(0.8, 0.05, Math.hypot(x - 0.4, y - 0.34)));
    return dim(c, 0.98 + 0.04 * mist(x * 95, y * 95));
  }
  if (weave === 'sand') {
    // Heaped up, the lower ones in the shade. The wind has knocked off every corner, and left them frosted.
    let c = dim(DARK, 0.45);
    for (const [k, n, light] of [[8.2, 4, 0.42], [7.4, 14, 0.72], [6.6, 24, 1]] as const) {
      const g = cell(x * k + n, y * k, n);
      const way = Math.atan2(g.dy, g.dx);
      const wide = (0.40 + 0.09 * g.b) * (0.86 + 0.32 * mist(Math.cos(way) * 1.6 + g.a * 40, Math.sin(way) * 1.6 + g.b * 40, 7));
      if (n === 24 && luck(Math.round(g.a * 1e4), 1) > 0.72) continue;
      const up = 1 - (g.near / wide) ** 2;
      if (up <= 0) { c = dim(c, 0.6 + 0.4 * smoothstep(0, -0.5, up)); continue; }
      const kind = g.a < 0.42 ? colors[0]! : g.a < 0.86 ? colors[1]! : ([196, 176, 142] as Rgb);
      const lit = 0.40 + 0.62 * clamp(Math.sqrt(up) * 0.75 + (g.dx + g.dy) * 0.95, 0, 1.2);
      let face = mix(dim(kind, 0.8 + 0.5 * g.b), WHITE, 0.16 * rough(x * 34, y * 34, n) + 0.10 * up);
      face = dim(face, 0.80 + 0.36 * rough(x * 48 + n, y * 48, 5));
      face = mix(face, WHITE, 0.55 * smoothstep(0.10, 0.03, Math.hypot(g.dx - 0.15, g.dy - 0.17)) * g.b);
      c = mix(c, dim(face, lit * light), smoothstep(0, 0.10, up));
    }
    return c;
  }
  if (weave === 'bits') {
    // Bits of every size, down to dust, each from some other stone, in a paste of the same thing ground fine.
    let c: Rgb = dim(colors[1]!, 0.34 + 0.34 * rough(x * 40, y * 40, 2) + 0.10 * mist(x * 7, y * 7));
    for (const [k, n, share] of [[21, 9, 0.42], [9.5, 7, 0.40], [3.9, 6, 0.46]] as const) {
      const g = cell(bx * k, by * k, n);
      if (g.a > share) continue;
      const inside = smoothstep(0.05, 0.11, g.edge - 0.10 * rough(x * k * 3, y * k * 3, 4));
      let face: Rgb = g.b > 0.42 ? dim(colors[0]!, 0.60 + 0.38 * g.b) : dim(colors[1]!, 0.72 + 0.9 * g.b);
      if (g.b > 0.42) face = mix(dim(face, 0.95 + 0.05 * Math.sin((x * Math.cos(g.b * 30) + y * Math.sin(g.b * 30)) * 160)), [92, 90, 92], 0.55 * crack(x * 11 + g.b * 30, y * 11, 8, 0.022));
      else { const l = blade(x * k * 2.6, y * k * 2.6, 90, 0.5, 0.09, 0.8); if (l.deep > 0) face = mix(face, dim(colors[0]!, 0.82), 0.8); }
      c = mix(c, dim(face, 0.86 + 0.26 * rough(x * 26, y * 26, n)), inside);
    }
    return dim(c, speck);
  }
  if (weave === 'crossed') {
    // Long blades in three directions, each with a bright edge, and whichever came first lies across the others.
    const [wx, wy] = [x + 0.010 * (rough(x * 12, y * 12, 5) - 0.5), y + 0.010 * (rough(x * 12, y * 12, 6) - 0.5)];
    for (const [k, way] of [0.35, 0.35 + Math.PI / 3, 0.35 - Math.PI / 3].entries()) {
      const across = (wx * Math.cos(way) + wy * Math.sin(way)) * 9 + k * 3.7;
      const along = (wy * Math.cos(way) - wx * Math.sin(way)) * 1.7;
      const lane = Math.floor(across);
      const part = Math.floor(along + luck(lane, k, 9) * 3);
      if (luck(lane, part, 20 + k) > 0.58) continue;
      const thin = 0.30 + 0.13 * luck(lane, part, 33);
      const from = Math.abs(across - lane - 0.5);
      const end = Math.abs(along + luck(lane, k, 9) * 3 - part - 0.5);
      if (from > thin || end > 0.47) continue;
      // Etched, so that each one shines when it is turned another way.
      const shine = 0.62 + 0.40 * luck(lane, part, 5) + 0.16 * (rough(x * 5, y * 5, k) - 0.5);
      const scratch = 0.95 + 0.10 * mist((x * Math.cos(way + 0.9) + y * Math.sin(way + 0.9)) * 130, luck(lane, part) * 50, 3);
      return dim(mix(dim(colors[0]!, shine * scratch), [246, 244, 236], smoothstep(thin - 0.07, thin - 0.02, from) * 0.75), speck);
    }
    const fine = blade(x * 26, y * 26, 60, 0.6, 0.08, 0.9);
    return dim(mix(dim(colors[1]!, 0.52 + 0.34 * rough(x * 18, y * 18)), dim(colors[0]!, 0.8), fine.deep > 0 ? 0.45 : 0), speck);
  }
  if (weave === 'layers') {
    const h = y * 9 + rough(x * 1.6, y * 2, 4) * 0.9 + 0.12 * rough(x * 12, y * 12, 5);
    const bed = Math.floor(h);
    const sandy = luck(bed, 3) > 0.62;
    const leaf = mist(h * 7, luck(bed, 6) * 9 + x * 0.7, 2);
    let c = dim(colors[0]!, (0.52 + 0.42 * luck(bed, 1)) * (0.72 + 0.46 * leaf));
    // Bits of silt all through the mud, and grains lying close together where the water ran faster.
    const silt = cell(x * 46, y * 58, 5);
    if (silt.a < 0.20) c = mix(c, dim(colors[1]!, 0.7 + 0.4 * silt.b), 0.75 * smoothstep(0.34, 0.2, silt.near));
    if (sandy) {
      const g = cell(bx * 25, by * 30, 8);
      const up = smoothstep(0.02, 0.14, g.edge);
      const sand = mix(dim(c, 0.55), dim(g.a > 0.86 ? [92, 70, 58] : colors[1]!, 0.62 + 0.48 * g.b), up);
      c = mix(c, sand, smoothstep(0, 0.12, h - bed) * smoothstep(1, 0.86, h - bed));
    }
    c = mix(c, [34, 22, 18], 0.7 * smoothstep(0.02, 0, Math.abs(y - 0.63 - 0.05 * (rough(x * 5, 1, 7) - 0.5))) * smoothstep(0.25, 0.4, x));
    return dim(c, (0.88 + 0.24 * rough(x * 38, y * 38, 9)) * speck);
  }
  if (weave === 'cubes') {
    // Squares, and squares inside them, as salt grows from its edges inwards, with brine shut in along the way.
    [x, y] = [x * 0.955 - y * 0.296, x * 0.296 + y * 0.955];
    for (const [k, size] of [2.3, 3.6, 5.6, 8.2].entries()) {
      const [i, j] = [Math.floor(x * size + k * 0.37), Math.floor(y * size + k * 0.61)];
      if (k < 3 && luck(i, j, 30 + k) > 0.34) continue;
      const [u, v] = [x * size + k * 0.37 - i - 0.5, y * size + k * 0.61 - j - 0.5];
      const from = Math.max(Math.abs(u), Math.abs(v)) + 0.012 * (rough(x * 20, y * 20) - 0.5);
      const ring = 0.5 + 0.5 * Math.sin(from * (34 + 20 * luck(i, j, 4)));
      const brine = cell(x * 62, y * 62, 6);
      const cloud = ring * smoothstep(0.10, 0.34, from);
      const lit = 0.60 + 0.16 * luck(i, j, 8) + 0.16 * (Math.abs(u) > Math.abs(v) ? (u < 0 ? 1 : -0.6) : v < 0 ? 0.8 : -1) * smoothstep(0.40, 0.5, from);
      let c = mix(dim([168, 176, 186], lit), dim(colors[0]!, lit + 0.24), 0.25 + 0.6 * cloud * (0.6 + 0.6 * rough(x * 12, y * 12, 3)));
      if (brine.a < 0.55 * cloud) c = mix(c, [84, 90, 100], 0.55 * smoothstep(0.36, 0.2, brine.near));
      c = mix(c, WHITE, 0.45 * crack(x * 2.6 + luck(i, j) * 9, y * 2.6, 12, 0.008));
      return dim(mix([104, 98, 100], c, smoothstep(0.5, 0.482, from)), speck);
    }
  }
  if (weave === 'ice') {
    const c = cell(bx * 4.2, by * 4.2, 2);
    const turn = c.a * 6.3;
    const tint = mix(dim(colors[0]!, 0.56 + 0.42 * c.b), WHITE, 0.08 + 0.30 * smoothstep(0.35, 0.8, rough(x * 3 + c.a * 9, y * 3, 3)));
    const across = 0.97 + 0.05 * mist((x * Math.cos(turn) + y * Math.sin(turn)) * 60, c.b * 9);
    let color = dim(tint, across);
    // Where two meet, a dark line with a bright one beside it.
    color = mix(color, WHITE, 0.45 * smoothstep(0.07, 0.035, c.edge));
    color = mix(color, dim(colors[0]!, 0.30), 0.8 * smoothstep(0.034, 0.008, c.edge));
    color = mix(color, WHITE, 0.5 * crack(x * 2.2 + c.b * 9, y * 2.2, 17, 0.007));
    return dim(color, 0.97 + 0.06 * mist(x * 95, y * 95));
  }
  // Fine and black, with little round drops that melted before there were any worlds, and salt in the cracks.
  const crumb = cell(bx * 17, by * 17, 3);
  let c = dim(colors[0]!, 0.38 + 0.62 * rough(x * 30, y * 30, 2) + 0.35 * crumb.b * smoothstep(0, 0.2, crumb.edge));
  const drop = cell(x * 4.4, y * 4.4, 31);
  const r = 0.16 + 0.24 * drop.b;
  const near = drop.near + 0.07 * (rough(x * 16, y * 16, 6) - 0.5);
  if (drop.a < 0.52 && near < r + 0.05) {
    const l = blade(x * 30, y * 30, 95, 0.6, 0.13, 0.9);
    const inside = mix(dim([112, 104, 92], 0.55 + 0.5 * rough(x * 40, y * 40, 7)), [168, 160, 142], l.deep > 0 ? 0.6 : 0);
    c = mix(mix(c, [12, 11, 13], 0.8 * smoothstep(r + 0.05, r, near)), inside, smoothstep(r, r - 0.03, near));
  }
  const salt = cell(x * 27, y * 27, 8);
  c = mix(c, colors[1]!, Math.max(0.85 * (salt.a < 0.07 ? smoothstep(0.32, 0.12, salt.near) : 0), 0.55 * crack(x * 3.2, y * 3.2, 44, 0.010) * smoothstep(0.4, 0.7, rough(x * 9, y * 9, 3))));
  return dim(c, speck);
}

/** A few rows of the slice, which is so many dots across. The whole of it takes too long to do in one go. */
export function sliceRows(find: Find, size: number, bead: number, out: Uint8ClampedArray, from: number, to: number) {
  for (let j = from; j < Math.min(to, size); j++) for (let i = 0; i < size; i++) {
    const [r, g, b] = dot(find, (i + 0.5) / size, (j + 0.5) / size, bead);
    out.set([r, g, b, 255], (j * size + i) * 4);
  }
}
