/**
 * Creatures are sculpted as one soft body: rounded shapes that melt into each other, turned into a single
 * skin once, when first needed. Every point of the skin knows which bones move it and how sheltered it is.
 * This is slow work done out of sight (see workshop.ts), so nothing here may need the page or its 3D library.
 */

export type V = readonly [number, number, number];
export type Bone = 'body' | 'neck' | 'head' | 'ear' | 'tail' | 'legFront' | 'legBack' | 'wing' | 'fluke' | 'fin' | 'legMid' | 'shade' | 'isle';
/** The coats know them by where they come in this list. */
export const BONES: readonly Bone[] = ['body', 'neck', 'head', 'ear', 'tail', 'legFront', 'legBack', 'wing', 'fluke', 'fin', 'legMid', 'shade', 'isle'];

/** Everything is mirrored left to right, so shapes are only described on the right (x ≥ 0). */
interface Shape { d: (x: number, y: number, z: number) => number; k: number; bone: Bone; /** What it is made of. */ mat: number; carve?: boolean }
/** Materials: 0 coat, 1 inner ear, 2 foot, 3 glowing tip, 4 tuft, 5 beak or nose. */

/** The columns of what undoes a turn about x, then y, then z. */
const turn = ([x, y, z]: V) => {
  const [a, b, c, d, e, f] = [Math.cos(x), Math.sin(x), Math.cos(y), Math.sin(y), Math.cos(z), Math.sin(z)];
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c];
};
/** Much quicker than Math.hypot, and there are millions of these. */
const long = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

export const egg = (at: V, r: V, bone: Bone, k = 0.08, mat = 0, rot: V = [0, 0, 0], carve = false): Shape => {
  const m = turn(rot);
  return {
    k, bone, mat, carve, d: (px, py, pz) => {
      const x = px - at[0], y = py - at[1], z = pz - at[2];
      const a = m[0]! * x + m[3]! * y + m[6]! * z, b = m[1]! * x + m[4]! * y + m[7]! * z, c = m[2]! * x + m[5]! * y + m[8]! * z;
      const k0 = long(a / r[0], b / r[1], c / r[2]);
      const k1 = long(a / (r[0] * r[0]), b / (r[1] * r[1]), c / (r[2] * r[2]));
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
    return long(x - a[0] - bx * t, y - a[1] - by * t, z - a[2] - bz * t) - (r1 + (r2 - r1) * s);
  },
});

/**
 * Something thin and flat, such as a petal or a fin: `wide` is how far it reaches to either side of its
 * middle line, from where it grows (0) to its tip (1), and `rise` how it curls.
 */
export const leaf = (at: V, rot: V, length: number, thick: number, wide: (t: number) => number, bone: Bone, k: number, mat = 0, rise: (t: number, out: number) => number = () => 0, lean: (t: number) => number = () => 0): Shape => {
  const m = turn(rot);
  return {
    k, bone, mat, d: (px, py, pz) => {
      const x = px - at[0], y = py - at[1], z = pz - at[2];
      const a = m[0]! * x + m[3]! * y + m[6]! * z, b = m[1]! * x + m[4]! * y + m[7]! * z, c = m[2]! * x + m[5]! * y + m[8]! * z;
      const t = a / length, u = Math.max(0, Math.min(1, t));
      const across = c - lean(u);
      const out = Math.max(Math.abs(across) - wide(u) + thick, 0), past = Math.max(a - length + thick, -a, 0);
      return long(Math.max(out, past), b - rise(u, across), 0) - thick;
    },
  };
};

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

/** A finished skin, as lists of numbers that can be handed from one worker to another. */
export interface Body {
  /** What is known about each point, and how many numbers it takes to say so. */
  parts: Record<string, { array: Float32Array<ArrayBuffer>; size: number }>;
  index: Uint32Array<ArrayBuffer>;
  /** Where the right eye ended up. */
  eye: V;
}

/** A round ball, for eyes and beads. */
function ball(around: number, down: number) {
  const points: V[] = [];
  const index: number[] = [];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= around; i++) {
    const [a, b] = [(i / around) * Math.PI * 2, (j / down) * Math.PI];
    points.push([-Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)]);
  }
  for (let j = 0; j < down; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i + 1, b = a - 1, c = b + around + 1, d = c + 1;
    if (j) index.push(a, b, d);
    if (j < down - 1) index.push(b, c, d);
  }
  return { points, index };
}

/** Turns shapes into a skin, `cell` apart. */
export function skin(shapes: readonly Shape[], box: readonly [V, V], cell: number, eyes: readonly Eye[] = [], beads: readonly Bead[] = []): Body {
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
    const l = long(gx, gy, gz) || 1;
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
  const round = ball(26, 18);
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
    for (const p of round.points) {
      pos.push(e[0] * side + p[0] * r, e[1] + p[1] * r, e[2] + p[2] * r);
      normal.push(...p);
      own.push(1); kind.push(1); matsAll.push(0, 0, 0, 0); bonesAll.push(BONES.indexOf('head'), 1, 0, 0);
    }
    for (const q of round.index) index.push(start + q);
  }
  const small = ball(16, 12);
  for (const { at: e, r, bone, mat } of beads) for (const side of [1, -1]) {
    const start = pos.length / 3;
    for (const p of small.points) {
      pos.push(e[0] * side + p[0] * r, e[1] + p[1] * r * 1.12, e[2] + p[2] * r);
      normal.push(...p);
      own.push(1); kind.push(0); matsAll.push(...[1, 2, 3, 4].map((m) => (m === mat ? 1 : 0))); bonesAll.push(BONES.indexOf(bone), 1, 0, 0);
    }
    for (const q of small.index) index.push(start + q);
  }
  const part = (list: number[], size: number) => ({ array: new Float32Array(list), size });
  return {
    parts: { position: part(pos, 3), normal: part(normal, 3), aOpen: part(own, 1), aEye: part(kind, 1), aMats: part(matsAll, 4), aBones: part(bonesAll, 4) },
    index: new Uint32Array(index),
    eye: eyes[0] ? settle(eyes[0]) : [0, 0, 0],
  };
}

/** One body made of several skins, for parts that not everybody of a kind has. */
export function together(...bodies: readonly Body[]): Body {
  const all: Body['parts'] = {};
  for (const [name, { size }] of Object.entries(bodies[0]!.parts)) {
    const array = new Float32Array(bodies.reduce((n, b) => n + b.parts[name]!.array.length, 0));
    let at = 0;
    for (const b of bodies) { array.set(b.parts[name]!.array, at); at += b.parts[name]!.array.length; }
    all[name] = { array, size };
  }
  const index: number[] = [];
  let start = 0;
  for (const b of bodies) { for (const i of b.index) index.push(start + i); start += b.parts.position!.array.length / 3; }
  return { parts: all, index: new Uint32Array(index), eye: bodies[0]!.eye };
}

/** Copies of the skin, each a little further out, for fur to be cut from. */
export function furred({ parts, index, eye }: Body, shells: number): Body {
  const count = parts.position!.array.length / 3;
  const all: Body['parts'] = {};
  for (const [name, { array, size }] of Object.entries(parts)) {
    const out = new Float32Array(array.length * (shells + 1));
    for (let s = 0; s <= shells; s++) out.set(array, s * array.length);
    all[name] = { array: out, size };
  }
  const shell = new Float32Array(count * (shells + 1));
  for (let s = 1; s <= shells; s++) shell.fill(s / shells, s * count, (s + 1) * count);
  all.aShell = { array: shell, size: 1 };
  const glass = parts.aEye!.array;
  const mats = parts.aMats!.array;
  const bare = (i: number) => glass[i]! > 0.5 || mats[i * 4]! > 0.9 || mats[i * 4 + 1]! > 0.9 || mats[i * 4 + 2]! > 0.5;
  const hairy: number[] = [];
  // Eyes, hooves and lanterns have no fur.
  for (let i = 0; i < index.length; i += 3) if (!(bare(index[i]!) && bare(index[i + 1]!) && bare(index[i + 2]!))) hairy.push(index[i]!, index[i + 1]!, index[i + 2]!);
  const out = new Uint32Array(index.length + hairy.length * shells);
  // Longest strands first and skin last, so that whatever they hide is never coloured in.
  out.set(index, hairy.length * shells);
  for (let s = 0; s < shells; s++) for (let i = 0; i < hairy.length; i++) out[s * hairy.length + i] = hairy[i]! + (shells - s) * count;
  return { parts: all, index: out, eye };
}
