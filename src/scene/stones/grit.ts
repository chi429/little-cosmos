/** Roughness, for stones: luck that is the same every time, and a tile of real-looking surface that everything is covered in. */
import * as THREE from 'three';
import { clamp, smoothstep } from '../../utils/math';

const hash = (x: number, y: number, z: number, n = 0) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647) ^ Math.imul(n + 1, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1540483477);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
export const chance = (n: number, seed = 0) => hash(n, seed, 7);

const lean = (h: number, x: number, y: number, z: number) => {
  // One of twelve ways, like the edges of a cube.
  const k = (h * 12) | 0;
  const [u, v] = [k < 8 ? x : y, k < 4 ? y : k === 8 || k === 10 ? x : z];
  return (k & 1 ? -u : u) + (k & 2 ? -v : v);
};
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
/** Up and down between about -1 and 1, one bump to each unit. */
export function bumps(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [a, b, c] = [x - i, y - j, z - k];
  const [u, v, w] = [ease(a), ease(b), ease(c)];
  let sum = 0;
  for (let n = 0; n < 8; n++) {
    const [p, q, r] = [n & 1, (n >> 1) & 1, n >> 2];
    sum += (p ? u : 1 - u) * (q ? v : 1 - v) * (r ? w : 1 - w) * lean(hash(i + p, j + q, k + r), a - p, b - q, c - r);
  }
  return sum;
}
/** Bumps on bumps, as long as there are enough corners to show them: `most` is the finest that would still come out. */
export function rough(x: number, y: number, z: number, from: number, most: number, gain = 0.5): number {
  let [sum, high] = [0, 1];
  for (let f = from; f <= most && high > 0.02; f *= 2.03, high *= gain) sum += high * bumps(x * f + 11.3, y * f + 4.7, z * f + 8.1);
  return sum;
}
/** How far the nearest of many scattered points is, and two numbers of its own. */
export function nearestOf(x: number, y: number, z: number, seed = 0): [far: number, own: number, other: number] {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  let [best, own, other] = [9, 0, 0];
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const [p, q, r] = [i + a, j + b, k + c];
    const far = (p + hash(p, q, r, seed) - x) ** 2 + (q + hash(p, q, r, seed + 1) - y) ** 2 + (r + hash(p, q, r, seed + 2) - z) ** 2;
    if (far < best) { best = far; own = hash(p, q, r, seed + 3); other = hash(p, q, r, seed + 4); }
  }
  return [Math.sqrt(best), own, other];
}

const SIZE = 512;
/** Something that joins up with itself on every side, added on. */
function ripple(out: Float32Array, many: number, high: number, seed: number, ridge = false) {
  const ways = new Float32Array(many * many * 2);
  for (let i = 0; i < many * many; i++) { const a = hash(i, many, seed) * Math.PI * 2; ways[i * 2] = Math.cos(a); ways[i * 2 + 1] = Math.sin(a); }
  const step = many / SIZE;
  const at = (i: number, j: number, x: number, y: number) => { const n = ((j % many) * many + (i % many)) * 2; return ways[n]! * x + ways[n + 1]! * y; };
  for (let y = 0; y < SIZE; y++) {
    const v = y * step, j = Math.floor(v), b = v - j, w = ease(b);
    for (let x = 0; x < SIZE; x++) {
      const u = x * step, i = Math.floor(u), a = u - i, k = ease(a);
      const n = (at(i, j, a, b) * (1 - k) + at(i + 1, j, a - 1, b) * k) * (1 - w) + (at(i, j + 1, a, b - 1) * (1 - k) + at(i + 1, j + 1, a - 1, b - 1) * k) * w;
      out[y * SIZE + x]! += high * (ridge ? 0.32 - Math.abs(n) * 1.5 : n);
    }
  }
}
/** Many small patches side by side: what each one's own number is, and how far from its edge every dot lies. */
function patches(many: number, seed: number, bend: Float32Array | null, each: (n: number, own: number, edge: number) => void) {
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const n = y * SIZE + x;
    const [u, v] = [(x / SIZE) * many + (bend ? bend[n]! * 0.9 : 0), (y / SIZE) * many + (bend ? bend[(n + 7919) % (SIZE * SIZE)]! * 0.9 : 0)];
    const [i, j] = [Math.floor(u), Math.floor(v)];
    let [near, next, own] = [9, 9, 0];
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const [p, q] = [(i + a + many) % many, (j + b + many) % many];
      const far = (i + a + hash(p, q, seed) - u) ** 2 + (j + b + hash(p, q, seed, 1) - v) ** 2;
      if (far < near) { next = near; near = far; own = hash(p, q, seed, 2); } else if (far < next) next = far;
    }
    each(n, own, Math.sqrt(next) - Math.sqrt(near));
  }
}

export interface Grit { grit: THREE.DataTexture; slope: THREE.DataTexture }
let made: Grit | null = null;
let left: Generator<void> | null = null;
/**
 * One tile of rough surface. `grit` holds how high it is, which crystal each dot belongs to, where it has cracked, and how deep
 * the bubbles go; `slope` which way the first and the last of those lean. There is one of it. It takes a while to work out, so that is done bit by bit when there is
 * nothing else to do, long before anybody comes near a stone.
 */
export function gritOf(): Grit {
  if (made) return made;
  const [grit, slope] = [new Uint8Array(SIZE * SIZE * 4).fill(128), new Uint8Array(SIZE * SIZE * 4).fill(128)];
  const tile = (data: Uint8Array<ArrayBuffer>) => {
    const t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };
  made = { grit: tile(grit), slope: tile(slope) };
  left = fill(grit, slope);
  const soon = (work: () => void) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(work, { timeout: 4000 }) : setTimeout(work, 400));
  const more = () => { if (left && !left.next().done) soon(more); else finishGrit(); };
  soon(more);
  return made;
}
/** Whatever hasn't been worked out by now is worked out at once. */
export function finishGrit() {
  if (!left || !made) return;
  while (!left.next().done);
  left = null;
  made.grit.needsUpdate = made.slope.needsUpdate = true;
}
function* fill(grit: Uint8Array, slope: Uint8Array): Generator<void> {
  const all = SIZE * SIZE;
  const high = new Float32Array(all);
  for (const [i, many] of [4, 8, 16, 32, 64, 128].entries()) { ripple(high, many, 0.66 ** i, 20 + i); yield; }
  for (const [i, many] of [5, 11, 23, 47].entries()) { ripple(high, many, 0.75 * 0.62 ** i, 40 + i, true); yield; }
  let [mean, spread] = [0, 0];
  for (const h of high) mean += h / all;
  for (const h of high) spread += (h - mean) ** 2 / all;
  spread = Math.sqrt(spread);
  for (let i = 0; i < all; i++) high[i] = clamp(0.5 + ((high[i]! - mean) / spread) * 0.19, 0, 1);

  const deep = new Float32Array(all); // in shares of the tile
  for (const [k, many] of [6, 13, 27, 52].entries()) for (let j = 0; j < many; j++) for (let i = 0; i < many; i++) {
    if (hash(i, j, 60 + k) > 0.62) continue;
    const [x, y] = [((i + hash(i, j, 70 + k)) / many) * SIZE, ((j + hash(i, j, 80 + k)) / many) * SIZE];
    const wide = ((0.12 + 0.34 * hash(i, j, 90 + k) ** 1.6) / many) * SIZE;
    const [round, long] = [hash(i, j, 95 + k) * Math.PI, 0.55 + 0.45 * hash(i, j, 97 + k)];
    const [c, s] = [Math.cos(round), Math.sin(round)];
    for (let b = Math.floor(y - wide); b <= y + wide; b++) for (let a = Math.floor(x - wide); a <= x + wide; a++) {
      const [p, q] = [(a - x) * c + (b - y) * s, ((b - y) * c - (a - x) * s) / long];
      const n = ((b + SIZE) % SIZE) * SIZE + ((a + SIZE) % SIZE);
      const from = Math.hypot(p, q) / wide + (high[n]! - 0.5) * 0.35;
      if (from < 1) deep[n] = Math.max(deep[n]!, (Math.sqrt(1 - Math.max(0, from) ** 2) * wide * 0.8) / SIZE);
    }
  }

  yield;
  const grain = new Float32Array(all);
  patches(58, 3, null, (n, own, edge) => { grain[n] = own * (0.82 + 0.18 * smoothstep(0, 0.16, edge)); });
  yield;
  const crack = new Float32Array(all);
  const bend = new Float32Array(all);
  for (const [i, many] of [3, 7, 19].entries()) ripple(bend, many, 0.34 ** i, 50 + i);
  const thin = new Float32Array(all);
  ripple(thin, 5, 1, 9);
  yield;
  patches(4, 5, bend, (n, _, edge) => { crack[n] = smoothstep(0.034 * smoothstep(-0.22, 0.4, thin[n]!) + 0.001, 0, edge); });

  yield;
  const at = (a: Float32Array, x: number, y: number) => a[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)]!;
  const pack = (v: number) => Math.round(clamp(v * 0.5 + 0.5, 0, 1) * 255);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    if (!x && y % 128 === 127) yield;
    const n = y * SIZE + x;
    grit.set([high[n]! * 255, grain[n]! * 255, crack[n]! * 255, clamp(deep[n]! * 26, 0, 1) * 255], n * 4);
    const by = (a: Float32Array, k: number) => [(at(a, x + 1, y) - at(a, x - 1, y)) * k, (at(a, x, y + 1) - at(a, x, y - 1)) * k];
    const [hx, hy] = by(high, 6.5);
    const [cx, cy] = by(crack, -1.1);
    const [dx, dy] = by(deep, (-SIZE / 2) * 0.42);
    slope.set([pack(hx! + cx!), pack(hy! + cy!), pack(dx!), pack(dy!)], n * 4);
  }
}
