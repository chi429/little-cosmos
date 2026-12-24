/**
 * Crystal worlds: one enormous cut gem. Every face is a flat plane, so the
 * same few numbers say how it looks, where a finger lands, and what it plays.
 */
import { clamp, seeded } from '../utils/math';
import type { Ground } from './ground';

export const FACES = 56;
export interface Point { x: number; y: number; z: number }
/** A flat face: the way it looks, and how far it is from the middle. */
export interface Face extends Point { d: number }

const cut = new Map<number, readonly Face[]>();
/** The faces of a world, spread evenly and then nudged, so that no two gems are cut alike. */
export function facesOf(seed: number): readonly Face[] {
  const known = cut.get(seed);
  if (known) return known;
  const faces = Array.from({ length: FACES }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / FACES;
    const flat = Math.sqrt(1 - y * y);
    const a = i * 2.39996 + seeded(seed, 3) * 6.28;
    const nudge = (k: number) => (seeded(seed, 200 + i * 4 + k) - 0.5) * 0.24;
    const [x1, y1, z1] = [Math.cos(a) * flat + nudge(0), y + nudge(1), Math.sin(a) * flat + nudge(2)];
    const length = Math.hypot(x1, y1, z1);
    // A face cut deeper is a wider one.
    return { x: x1 / length, y: y1 / length, z: z1 / length, d: 0.985 - 0.075 * seeded(seed, 203 + i * 4) ** 2 };
  });
  cut.set(seed, faces);
  return faces;
}

const cross = (a: Point, b: Point): Point => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
const mix = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/** The corners of each face, in order round it. */
export function outlines(faces: readonly Face[]): Point[][] {
  return faces.map((f, i) => {
    const side = cross(Math.abs(f.y) > 0.9 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 }, f);
    const l = Math.hypot(side.x, side.y, side.z);
    const u = { x: side.x / l, y: side.y / l, z: side.z / l };
    const v = cross(f, u);
    // Start with far too large a sheet, and let every other face trim it.
    let sheet = [[-2, -2], [2, -2], [2, 2], [-2, 2]].map(([a, b]) => ({
      x: f.x * f.d + u.x * a! + v.x * b!, y: f.y * f.d + u.y * a! + v.y * b!, z: f.z * f.d + u.z * a! + v.z * b!,
    }));
    faces.forEach((g, j) => {
      if (i === j) return;
      const kept: Point[] = [];
      sheet.forEach((p, k) => {
        const q = sheet[(k + 1) % sheet.length]!;
        const a = dot(p, g) - g.d;
        const b = dot(q, g) - g.d;
        if (a <= 0) kept.push(p);
        if (a <= 0 !== b <= 0) kept.push(mix(p, q, a / (a - b)));
      });
      sheet = kept;
    });
    return sheet;
  });
}

/** Which face a line of sight first meets, or -1 if it misses. */
export function faceAt(faces: readonly Face[], from: Point, way: Point): number {
  let enter = -Infinity;
  let leave = Infinity;
  let face = -1;
  faces.forEach((f, i) => {
    const towards = dot(way, f);
    const gap = f.d - dot(from, f);
    if (Math.abs(towards) < 1e-9) { if (gap < 0) leave = -Infinity; return; }
    const t = gap / towards;
    if (towards < 0) { if (t > enter) { enter = t; face = i; } } else leave = Math.min(leave, t);
  });
  return enter < leave && leave > 0 ? face : -1;
}

/** How far from an edge, in world radii, whoever crosses it begins to lean over to the next face. */
const EDGE = 0.006;
/** Somewhere to stand on a gem: flat, and as steep as whichever face is there. */
export function gemGround(seed: number): Ground {
  const faces = facesOf(seed);
  const reach = new Float64Array(FACES);
  return (at) => {
    let tile = 0;
    faces.forEach((f, i) => {
      const facing = dot(at, f);
      reach[i] = facing > 0.2 ? f.d / facing : Infinity;
      if (reach[i]! < reach[tile]!) tile = i;
    });
    const [near, up] = [reach[tile]!, { x: 0, y: 0, z: 0 }];
    faces.forEach((f, i) => {
      const share = Math.exp((near - reach[i]!) / EDGE);
      if (share > 1e-3) { up.x += f.x * share; up.y += f.y * share; up.z += f.z * share; }
    });
    const long = Math.hypot(up.x, up.y, up.z);
    return { above: 0.1, icy: false, lift: near - 1, cloud: 0, tile, faces: { x: up.x / long, y: up.y / long, z: up.z / long } };
  };
}

/** The note a face plays, as a step of the scale: low at the bottom of the world, high at the top. */
export const faceStep = (f: Face) => Math.round(17 + 7 * f.y);

interface Strike { face: number; age: number; force: number }
const RING_SECONDS = 3.2;
const MOST_STRIKES = 10;

/** Whoever lives inside has heard somebody once this many different faces have been rung by hand. */
export const KNOCKS = 5;

/** Faces that have been struck, and the light spreading from them through each world. */
class Ringing {
  private readonly struck = new Map<string, Strike[]>();
  private readonly knocked = new Map<string, Set<number>>();

  /** A finger on a face, rather than music or anybody's feet. */
  knock(id: string, face: number) {
    const known = this.knocked.get(id);
    if (known) known.add(face); else this.knocked.set(id, new Set([face]));
    this.strike(id, face, 1);
  }
  heard(id: string) { return (this.knocked.get(id)?.size ?? 0) >= KNOCKS; }

  strike(id: string, face: number, force: number) {
    const list = this.struck.get(id) ?? [];
    list.push({ face, age: 0, force });
    if (list.length > MOST_STRIKES) list.shift();
    this.struck.set(id, list);
  }

  advance(real: number) {
    for (const [id, list] of this.struck) {
      for (const s of list) s.age += real;
      while (list.length && list[0]!.age > RING_SECONDS) list.shift();
      if (!list.length) this.struck.delete(id);
    }
  }

  /** How brightly each face glows. */
  light(id: string, faces: readonly Face[], out: number[]) {
    out.fill(0);
    for (const { face, age, force } of this.struck.get(id) ?? []) {
      const from = faces[face];
      if (!from) continue;
      const fade = (1 - age / RING_SECONDS) ** 2;
      faces.forEach((f, i) => {
        const away = Math.acos(clamp(dot(f, from), -1, 1));
        // The face itself flares, then a wave of light runs right round to the other side.
        const wave = Math.exp(-(((away - age * 2.1) / 0.42) ** 2)) * 0.55 * smooth(age / 0.12);
        out[i]! += force * fade * (i === face ? 1.5 * Math.exp(-age * 1.5) + wave : wave);
      });
    }
  }

  reset() {
    this.struck.clear();
    this.knocked.clear();
  }
}
const smooth = (t: number) => clamp(t, 0, 1);
export const ringing = new Ringing();
