/**
 * What the ground is like at a point on a world. The scene knows, because it
 * made the land; rules that need to know ask here.
 */
import { clamp } from '../utils/math';
import { LANTERNS } from './firstLights';
import type { Point } from './moons';

export interface Spot {
  /** Height above the sea; below 0 is under water. */
  above: number;
  icy: boolean;
  /** How far the land or sea stands out from a perfect ball here, as a share of the radius. */
  lift: number;
  /** 0 = clear sky, 1 = thick cloud. */
  cloud: number;
  /** On a Reef world: how thickly coral grows here, 0–1. */
  coral?: number;
  /** On a crystal: which of its faces this is, and which way that looks. */
  tile?: number;
  faces?: Point;
}
/** Takes a direction from the world's centre, in its own turning space. */
export type Ground = (at: Point) => Spot;

/** Every world on show that somebody could stand on or fly over, by id. */
export const grounds = new Map<string, () => Ground | null>();

/** The tops of a giant's clouds. There is nothing to stand on, only somewhere to float. */
const TOPS: Spot = { above: 0.1, icy: false, lift: 0, cloud: 0 };
export const cloudTops: Ground = () => TOPS;

const dot = (a: Point, b: Point) => a.x * b.x + a.y * b.y + a.z * b.z;

const ROWS = 90;
const SHORE = 0.05;
/** Lanterns stand at least this far apart, in radians, and all within one view. */
const APART = 0.13;
const TOGETHER = 0.7;

/**
 * Picks where a world's first lanterns stand: along a coast, well into the
 * night, under clear sky if there is one. `sun` points to the star, and `views`
 * to the places a camera could look straight down on.
 */
export function findLanterns(ground: Ground, sun: Point, views: readonly Point[]): Point[] {
  const dark: (Point & Spot)[] = [];
  for (let r = 0; r < ROWS; r++) {
    const lat = ((r + 0.5) / ROWS - 0.5) * Math.PI;
    if (Math.abs(lat) > 1.15) continue;
    const columns = Math.round(ROWS * 2 * Math.cos(lat));
    for (let c = 0; c < columns; c++) {
      const a = ((c + 0.5) / columns) * Math.PI * 2;
      const p = { x: Math.cos(lat) * Math.cos(a), y: Math.sin(lat), z: Math.cos(lat) * Math.sin(a) };
      if (-dot(p, sun) > 0.3) dark.push({ ...p, ...ground(p) });
    }
  }
  const land = dark.filter((s) => s.above > 0.004 && !s.icy);
  const shore = land.filter((s) => s.above < SHORE);
  // A world with no dry land left still gets its lanterns: they float.
  const pool = shore.length >= LANTERNS ? shore : land.length ? land : dark;
  const near = Math.cos(0.32);
  let best = pool[0];
  let bestScore = -Infinity;
  const crowd = pool.filter((_, i) => i % Math.ceil(pool.length / 400) === 0);
  for (const s of crowd) {
    const company = crowd.reduce((n, o) => n + (dot(s, o) > near ? 1 - o.cloud * 0.7 : 0), 0) / Math.max(8, crowd.length * 0.08);
    const score = Math.min(company, 1.5) + Math.max(...views.map((v) => dot(s, v))) * 6 - s.cloud * 1.2;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }
  if (!best) return [];
  const chosen = [best];
  const first = best;
  const fill = (from: typeof pool, apart: number, cloud: number) => {
    const close = from
      .filter((s) => s.cloud <= cloud && dot(s, first) > Math.cos(TOGETHER))
      .sort((a, b) => dot(b, first) - dot(a, first));
    for (const s of close) {
      if (chosen.length >= LANTERNS) return;
      if (chosen.every((o) => dot(s, o) < Math.cos(apart))) chosen.push(s);
    }
  };
  fill(pool, APART, 0.35);
  fill(pool, APART * 0.7, 1);
  fill(land, APART * 0.7, 1);
  fill(dark, APART, 1);
  return chosen.map(({ x, y, z }) => ({ x, y, z }));
}

/** Nearer the middle of the dark side the star shows behind the world; further round, too much day does. */
export const NIGHT_TURN = [0.7, 1] as const;
/** Where to look from to see them, clear of the star's glare: a turn from the middle of the dark side, and a rise. */
export function lookAt(places: readonly Point[], outward: number, drift = 0) {
  const mid = places.reduce((m, p) => ({ x: m.x + p.x, y: m.y + p.y, z: m.z + p.z }), { x: 0, y: 0, z: 0 });
  const long = Math.hypot(mid.x, mid.y, mid.z) || 1;
  const turned = Math.atan2(mid.x, mid.z) + drift - outward;
  const turn = Math.atan2(Math.sin(turned), Math.cos(turned));
  return { turn: (turn < 0 ? -1 : 1) * clamp(Math.abs(turn), ...NIGHT_TURN), rise: clamp(mid.y / long, 0.05, 0.5) };
}
