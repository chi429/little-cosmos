/** Land shaped by hand: what each tool does, and how a finger's path becomes a stroke. */
import type { SculptTool, Stroke } from '../types/planet';
import { clamp } from '../utils/math';
import type { Point } from './moons';

export const TOOLS: Record<SculptTool, { label: string; blurb: string; made: string; apart: number }> = {
  mountain: { label: 'Mountain', blurb: 'Go over them again to build them higher.', made: 'Mountains raised', apart: 0.5 },
  volcano: { label: 'Volcano', blurb: 'A tall cone, with lava at the top.', made: 'Volcano raised', apart: 1.7 },
  crater: { label: 'Crater', blurb: 'As if something from space had landed.', made: 'Crater made', apart: 2 },
  dig: { label: 'Dig', blurb: 'If the world has water, it flows in.', made: 'Ground dug out', apart: 0.4 },
  smooth: { label: 'Smooth', blurb: 'Flattens the land, and wears away what you made.', made: 'Land smoothed', apart: 0.4 },
};
/** How far a tool reaches, in radians round the world. */
export const BRUSHES = [{ label: 'Small', size: 0.13 }, { label: 'Medium', size: 0.24 }, { label: 'Large', size: 0.42 }] as const;
export const BRUSH_LIMITS = [0.05, 0.6] as const;

/** As much as is drawn in one pass, so a stroke is never split between two. */
export const MAX_PATH = 48;
/** For a whole world. Enough for hundreds of taps, and small enough to save. */
export const MAX_POINTS = 600;

const round = (n: number) => Math.round(n * 1000) / 1000;
const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;
const unit = (p: Point): Point => {
  const n = Math.hypot(p.x, p.y, p.z) || 1;
  return { x: p.x / n, y: p.y / n, z: p.z / n };
};

export const pointsIn = (strokes: readonly Stroke[] = []) => strokes.reduce((n, s) => n + s.path.length / 3, 0);
export const isFull = (strokes: readonly Stroke[] = []) => pointsIn(strokes) >= MAX_POINTS;

/** The last place a stroke went. */
export function tip({ path }: Stroke): Point {
  const [x, y, z] = path.slice(-3) as [number, number, number];
  return { x, y, z };
}

export const begin = (tool: SculptTool, size: number, at: Point): Stroke => {
  const p = unit(at);
  return { tool, size, path: [round(p.x), round(p.y), round(p.z)] };
};

/**
 * Carries a stroke on towards a point, with places evenly along the way. Returns the same
 * stroke if it hasn't moved far enough for another. `room` is how many more the world can hold.
 */
export function carryOn(stroke: Stroke, to: Point, room = Infinity): Stroke {
  const gap = stroke.size * TOOLS[stroke.tool].apart;
  const from = tip(stroke);
  const aim = unit(to);
  const turn = Math.acos(clamp(dot(unit(from), aim), -1, 1));
  const steps = Math.min(Math.floor(turn / gap), MAX_PATH - stroke.path.length / 3, room);
  if (steps < 1) return stroke;
  const path = [...stroke.path];
  for (let i = 1; i <= steps; i++) {
    const t = (i * gap) / turn;
    const [a, b] = [Math.sin((1 - t) * turn), Math.sin(t * turn)];
    const p = unit({ x: from.x * a + aim.x * b, y: from.y * a + aim.y * b, z: from.z * a + aim.z * b });
    path.push(round(p.x), round(p.y), round(p.z));
  }
  return { ...stroke, path };
}
/** It has gone as far as one stroke can; the next one takes over from here. */
export const isLong = (stroke: Stroke) => stroke.path.length / 3 >= MAX_PATH;

/** Sorts strokes into groups that can each be drawn in one pass, without splitting any. */
export function passes(strokes: readonly Stroke[], most: number): Stroke[][] {
  const groups: Stroke[][] = [];
  let left = 0;
  for (const s of strokes) {
    const n = s.path.length / 3;
    if (n > left || !groups.length) {
      groups.push([]);
      left = most;
    }
    groups.at(-1)!.push(s);
    left -= n;
  }
  return groups;
}

/** What the scene and the tools share while a world is being shaped. */
export const sculpting = {
  /** A finger is on the world, so the last stroke may still grow. */
  drawing: false,
  /** Asked for by a button rather than a finger: put one in the middle of what can be seen. */
  wanted: false,
  /** Where the tool is held over the land, if it is, and how far it reaches. */
  over: null as Point | null,
  reach: 0,
  /** Which way the lamp to work by shines from, in the scene. */
  lamp: { x: 0, y: 1, z: 0 } as Point,
};
