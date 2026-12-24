/**
 * Creatures are sculpted as one soft body: rounded shapes that melt into each other, turned into a single
 * skin once, when first needed. Every point of the skin knows which bones move it and how sheltered it is.
 */
import * as THREE from 'three';

export type V = readonly [number, number, number];
export type Bone = 'body' | 'neck' | 'head' | 'ear' | 'tail' | 'legFront' | 'legBack' | 'wing' | 'fluke' | 'fin';
export const BONES: readonly Bone[] = ['body', 'neck', 'head', 'ear', 'tail', 'legFront', 'legBack', 'wing', 'fluke', 'fin'];

/** Everything is mirrored left to right, so shapes are only described on the right (x ≥ 0). */
interface Shape { d: (x: number, y: number, z: number) => number; k: number; bone: Bone; /** What it is made of. */ mat: number; carve?: boolean }
/** Materials: 0 coat, 1 inner ear, 2 foot, 3 glowing tip, 4 tuft, 5 beak or nose. */

const turn = (r: V) => new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).invert()).elements;

export const egg = (at: V, r: V, bone: Bone, k = 0.08, mat = 0, rot: V = [0, 0, 0], carve = false): Shape => {
  const m = turn(rot);
  return {
    k, bone, mat, carve, d: (px, py, pz) => {
      const x = px - at[0], y = py - at[1], z = pz - at[2];
      const a = m[0]! * x + m[3]! * y + m[6]! * z, b = m[1]! * x + m[4]! * y + m[7]! * z, c = m[2]! * x + m[5]! * y + m[8]! * z;
      const k0 = Math.hypot(a / r[0], b / r[1], c / r[2]);
      const k1 = Math.hypot(a / (r[0] * r[0]), b / (r[1] * r[1]), c / (r[2] * r[2]));
      return k1 < 1e-6 ? -Math.min(...r) : (k0 * (k0 - 1)) / k1;
    },
  };
};
/** A limb: thick at one end, thinner at the other. */
export const limb = (a: V, b: V, r1: number, r2: number, bone: Bone, k = 0.08, mat = 0): Shape => ({
  k, bone, mat, d: (x, y, z) => {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const l2 = bx * bx + by * by + bz * bz;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) / l2));
    const s = t * t * (3 - 2 * t) * 0.35 + t * 0.65;
    return Math.hypot(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (r1 + (r2 - r1) * s);
  },
});

const field = (shapes: readonly Shape[], x: number, y: number, z: number) => {
  const ax = Math.abs(x);
  let d = Infinity;
  for (const s of shapes) {
    const e = s.d(ax, y, z);
    if (s.carve) { const h = Math.max(s.k - Math.abs(-e - d), 0) / s.k; d = Math.max(d, -e) + h * h * s.k * 0.25; continue; }
    if (d === Infinity) { d = e; continue; }
    const h = Math.max(s.k - Math.abs(e - d), 0) / s.k;
    d = Math.min(d, e) - h * h * s.k * 0.25;
  }
  return d;
};

export interface Eye { at: V; r: number }
/** A perfectly round bead, such as a lantern. */
export interface Bead { at: V; r: number; bone: Bone; mat: number }

/** Turns shapes into a skin, `cell` apart. */
export function skin(shapes: readonly Shape[], box: readonly [V, V], cell: number, eyes: readonly Eye[] = [], beads: readonly Bead[] = []): THREE.BufferGeometry {
  const f = (x: number, y: number, z: number) => field(shapes, x, y, z);
  const [lo, hi] = box;
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i as 0]! - lo[i as 0]!) / cell) + 1) as [number, number, number];
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) v[at(i, j, k)] = f(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);

  // One point in every cell the surface passes through, then pulled exactly onto it.
  const ids = new Int32Array(v.length).fill(-1);
  const pos: number[] = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1] as const);
  const edges: [number, number][] = [];
  for (let a = 0; a < 8; a++) for (const b of [a | 1, a | 2, a | 4]) if (b !== a) edges.push([a, b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    const c = corner.map(([x, y, z]) => v[at(i + x, j + y, k + z)]!);
    const neg = c.filter((x) => x < 0).length;
    if (neg === 0 || neg === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of edges) {
      if (c[a]! < 0 === c[b]! < 0) continue;
      const t = c[a]! / (c[a]! - c[b]!);
      x += corner[a]![0] + (corner[b]![0] - corner[a]![0]) * t; y += corner[a]![1] + (corner[b]![1] - corner[a]![1]) * t; z += corner[a]![2] + (corner[b]![2] - corner[a]![2]) * t; m++;
    }
    ids[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + x / m) * cell, lo[1] + (j + y / m) * cell, lo[2] + (k + z / m) * cell);
  }
  const index: number[] = [];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const here = v[at(i, j, k)]! < 0;
    const quad = (a: number, b: number, c: number, d: number, flip: boolean) => { if (flip) index.push(a, c, b, a, d, c); else index.push(a, b, c, a, c, d); };
    if (here !== v[at(i + 1, j, k)]! < 0) quad(ids[at(i, j - 1, k - 1)]!, ids[at(i, j, k - 1)]!, ids[at(i, j, k)]!, ids[at(i, j - 1, k)]!, !here);
    if (here !== v[at(i, j + 1, k)]! < 0) quad(ids[at(i - 1, j, k - 1)]!, ids[at(i - 1, j, k)]!, ids[at(i, j, k)]!, ids[at(i, j, k - 1)]!, !here);
    if (here !== v[at(i, j, k + 1)]! < 0) quad(ids[at(i - 1, j - 1, k)]!, ids[at(i, j - 1, k)]!, ids[at(i, j, k)]!, ids[at(i - 1, j, k)]!, !here);
  }

  const count = pos.length / 3;
  const normal: number[] = [];
  const own: number[] = []; // shelter, material strength ×4
  const mats = new Float32Array(count * 4);
  const bones = new Float32Array(count * 4); // up to two bones: index, weight
  const grad = (x: number, y: number, z: number, e: number) => {
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e);
    const l = Math.hypot(gx, gy, gz) || 1;
    return [gx / l, gy / l, gz / l, l / (2 * e)] as const;
  };
  for (let i = 0; i < count; i++) {
    let x = pos[i * 3]!, y = pos[i * 3 + 1]!, z = pos[i * 3 + 2]!;
    for (let s = 0; s < 3; s++) {
      const [gx, gy, gz, l] = grad(x, y, z, 0.002);
      const d = Math.max(-cell, Math.min(cell, f(x, y, z) / Math.max(l, 0.3)));
      x -= gx * d; y -= gy * d; z -= gz * d;
    }
    pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
    const [nx, ny, nz] = grad(x, y, z, 0.006);
    normal.push(nx, ny, nz);
    let shut = 0;
    for (const [h, w] of [[0.03, 1.1], [0.07, 1], [0.14, 0.8], [0.26, 0.55]] as const) shut += Math.max(0, h - f(x + nx * h, y + ny * h, z + nz * h)) * (w / h) * 0.42;
    own.push(Math.max(0, 1 - shut));
    const pull = new Map<Bone, number>();
    let all = 0;
    const ax = Math.abs(x);
    for (const s of shapes) {
      const d = s.d(ax, y, z);
      if (s.carve) { if (s.mat) mats[i * 4 + s.mat - 1] = Math.max(mats[i * 4 + s.mat - 1]!, Math.exp(-Math.pow(d / 0.02, 2))); continue; }
      const w = Math.exp(-Math.max(d, 0) / 0.035);
      pull.set(s.bone, (pull.get(s.bone) ?? 0) + w); all += w;
      if (s.mat && s.mat <= 4) mats[i * 4 + s.mat - 1] = Math.max(mats[i * 4 + s.mat - 1]!, Math.min(1, Math.exp(-Math.max(d, 0) / 0.014)));
    }
    const top = [...pull].sort((a, b) => b[1] - a[1]).slice(0, 2);
    const sum = top.reduce((t, [, w]) => t + w, 0) || 1;
    top.forEach(([b, w], q) => { bones[i * 4 + q * 2] = BONES.indexOf(b); bones[i * 4 + q * 2 + 1] = w / sum; });
  }

  // Eyes are glass set into the skin: separate balls, so they stay perfectly round.
  const kind = new Array<number>(count).fill(0);
  const ball = new THREE.SphereGeometry(1, 26, 18);
  const matsAll = [...mats], bonesAll = [...bones];
  /** Settles an eye into the skin: slides it in or out until a little over half of it shows. */
  const settle = ({ at: [x, y, z], r }: Eye): V => {
    for (let i = 0; i < 12; i++) {
      const [gx, gy, gz] = grad(x, y, z, 0.004);
      const d = f(x, y, z) + r * 0.30;
      x -= gx * d; y -= gy * d; z -= gz * d;
    }
    return [x, y, z];
  };
  for (const eye of eyes) for (const side of [1, -1]) {
    const e = settle(eye), { r } = eye;
    const start = pos.length / 3;
    const p = ball.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      pos.push(e[0] * side + p.getX(i) * r, e[1] + p.getY(i) * r, e[2] + p.getZ(i) * r);
      normal.push(p.getX(i), p.getY(i), p.getZ(i));
      own.push(1); kind.push(1); matsAll.push(0, 0, 0, 0); bonesAll.push(BONES.indexOf('head'), 1, 0, 0);
    }
    for (const q of ball.getIndex()!.array) index.push(start + q);
  }
  const small = new THREE.SphereGeometry(1, 16, 12);
  for (const { at: e, r, bone, mat } of beads) for (const side of [1, -1]) {
    const start = pos.length / 3;
    const p = small.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      pos.push(e[0] * side + p.getX(i) * r, e[1] + p.getY(i) * r * 1.12, e[2] + p.getZ(i) * r);
      normal.push(p.getX(i), p.getY(i), p.getZ(i));
      own.push(1); kind.push(0); matsAll.push(...[1, 2, 3, 4].map((m) => (m === mat ? 1 : 0))); bonesAll.push(BONES.indexOf(bone), 1, 0, 0);
    }
    for (const q of small.getIndex()!.array) index.push(start + q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aOpen', new THREE.Float32BufferAttribute(own, 1));
  g.setAttribute('aEye', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aMats', new THREE.Float32BufferAttribute(matsAll, 4));
  g.setAttribute('aBones', new THREE.Float32BufferAttribute(bonesAll, 4));
  g.setIndex(index);
  g.userData.eyes = eyes.map(settle);
  return g;
}

/** Copies of the skin, each a little further out, for fur to be cut from. */
export function furred(base: THREE.BufferGeometry, shells: number): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const count = base.getAttribute('position').count;
  for (const [name, a] of Object.entries(base.attributes)) {
    const src = a.array as Float32Array;
    const out = new Float32Array(src.length * (shells + 1));
    for (let s = 0; s <= shells; s++) out.set(src, s * src.length);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  g.setAttribute('aShell', new THREE.BufferAttribute(Float32Array.from({ length: count * (shells + 1) }, (_, i) => Math.floor(i / count) / Math.max(1, shells)), 1));
  const eye = base.getAttribute('aEye');
  const mats = base.getAttribute('aMats');
  const bare = (i: number) => eye.getX(i) > 0.5 || mats.getX(i) > 0.9 || mats.getY(i) > 0.9 || mats.getZ(i) > 0.5;
  const idx = base.getIndex()!.array;
  const out: number[] = [];
  for (let s = 0; s <= shells; s++) for (let i = 0; i < idx.length; i += 3) {
    if (s > 0 && bare(idx[i]!) && bare(idx[i + 1]!) && bare(idx[i + 2]!)) continue; // eyes, hooves and lanterns have no fur
    out.push(idx[i]! + s * count, idx[i + 1]! + s * count, idx[i + 2]! + s * count);
  }
  g.setIndex(out);
  g.userData = base.userData;
  return g;
}
