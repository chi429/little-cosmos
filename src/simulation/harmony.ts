/**
 * Worlds whose laps fit together. Light strung between two of them draws a
 * closed pattern: a heart for two laps to one, petals and stars for others.
 */
import type { Planet } from '../types/planet';
import { orbitalPeriod } from './orbitalPhysics';
import { DISTANCE_SCALE, LIMITS, NEAR_SCALE } from './planetFactory';
import type { Body } from './runtime';
import { clamp, damp, type Scale } from '../utils/math';

const TAU = Math.PI * 2;

/** The inner world laps `quick` times for every `slow` laps of the outer one. */
export interface Fit {
  quick: number;
  slow: number;
  /** What the light between them draws. */
  shape: string;
  /** How many threads it takes. */
  threads: number;
  /** How near a dragged world has to come for it to be caught, as a share of its distance. */
  reach: number;
}

export const HEART: Fit = { quick: 2, slow: 1, shape: 'a heart', threads: 132, reach: 0.045 };
/** Venus and Earth very nearly do this. */
export const PETALS: Fit = { quick: 13, slow: 8, shape: 'five petals', threads: 520, reach: 0.02 };
/** Only pairs that draw something worth waiting for, and far enough apart to tell one from the next. */
export const FITS: readonly Fit[] = [
  HEART,
  { quick: 3, slow: 2, shape: 'a small heart', threads: 160, reach: 0.02 },
  PETALS,
  { quick: 7, slow: 3, shape: 'four petals', threads: 264, reach: 0.02 },
  { quick: 5, slow: 2, shape: 'three petals', threads: 200, reach: 0.02 },
  { quick: 3, slow: 1, shape: 'two wings', threads: 132, reach: 0.03 },
  { quick: 4, slow: 1, shape: 'a star', threads: 132, reach: 0.03 },
];

type Lapper = Pick<Planet, 'distance' | 'orbitSpeed'>;
const lap = (p: Lapper) => orbitalPeriod(p.distance, p.orbitSpeed);
/** Closer than this and a pattern keeps its shape for as long as anyone watches. */
const EXACT = 0.0012;

export const ratioOf = (inner: Lapper, outer: Lapper) => lap(outer) / lap(inner);
export const keepsTime = (inner: Lapper, outer: Lapper, fit: Fit = HEART) =>
  Math.abs(Math.log((ratioOf(inner, outer) * fit.slow) / fit.quick)) < EXACT;

/** How far out `p` has to be to fit with `other`, on the inside or the outside of it. */
export const fitDistance = (p: Lapper, other: Lapper, fit: Fit, side: 'inside' | 'outside') =>
  other.distance * Math.pow(((side === 'outside' ? fit.quick / fit.slow : fit.slow / fit.quick) * p.orbitSpeed) / other.orbitSpeed, 2 / 3);

export interface Pair { inner: string; outer: string; fit: Fit }
/** At most this many patterns are drawn at once. Any more and none of them can be made out. */
export const MAX_WEAVES = 4;

/** Every two worlds whose laps fit, nearest the star first. */
export function pairsOf(planets: readonly Planet[]): Pair[] {
  const sorted = [...planets].sort((a, b) => lap(a) - lap(b));
  const fitOf = (i: number, j: number) => FITS.find((f) => keepsTime(sorted[i]!, sorted[j]!, f));
  const pairs: Pair[] = [];
  for (let j = 1; j < sorted.length; j++)
    for (let i = j - 1; i >= 0; i--) {
      const fit = fitOf(i, j);
      if (!fit) continue;
      // Two hearts in a row also make a star, but it would only hide them.
      let chained = false;
      for (let k = i + 1; k < j && !chained; k++) chained = !!fitOf(i, k) && !!fitOf(k, j);
      if (!chained) pairs.push({ inner: sorted[i]!.id, outer: sorted[j]!.id, fit });
    }
  return pairs.slice(0, MAX_WEAVES);
}

/** The world this one keeps time with, if there is one, for telling the player about it. */
export function partnerOf(planets: readonly Planet[], id: string): { other: Planet; fit: Fit } | null {
  const pair = pairsOf(planets).find((p) => p.inner === id || p.outer === id);
  const other = pair && planets.find((p) => p.id === (pair.inner === id ? pair.outer : pair.inner));
  return other ? { other, fit: pair.fit } : null;
}

/**
 * Where a world being moved comes to rest: caught by a fit with a neighbour if
 * it is near one, or where it was put. Under a finger the catch is wide; one
 * step at a time, only the step nearest to a fit lands on it, so nothing sticks.
 * A mission's own `wanted` partner catches from further off, and nothing else
 * does. `scale` is the slider's, which is a finer one during some missions.
 */
export function settle(
  planets: readonly Planet[], id: string, distance: number, dragged: boolean, wanted?: { id: string; side: 'inside' | 'outside' },
  scale: Scale = wanted ? NEAR_SCALE : DISTANCE_SCALE,
): number {
  const p = planets.find((q) => q.id === id);
  if (!p) return distance;
  const here = lap({ ...p, distance });
  const others = planets.filter((q) => q.id !== id);
  const inner = others.filter((q) => lap(q) < here).sort((a, b) => lap(b) - lap(a))[0];
  const outer = others.filter((q) => lap(q) >= here).sort((a, b) => lap(a) - lap(b))[0];
  const step = scale.toStep(distance);
  let best = distance;
  let nearest = Infinity;
  const consider = (other: Planet | undefined, side: 'inside' | 'outside', fit: Fit, reach: number) => {
    if (!other) return;
    const at = fitDistance(p, other, fit, side);
    if (at < LIMITS.distance[0] || at > LIMITS.distance[1]) return;
    const off = Math.abs(Math.log(distance / at));
    if (off < nearest && (dragged ? off < reach : scale.toStep(at) === step)) { nearest = off; best = at; }
  };
  const partner = wanted && planets.find((q) => q.id === wanted.id);
  if (partner) {
    consider(partner, wanted.side, HEART, 0.07);
    return best;
  }
  for (const fit of FITS) {
    consider(inner, 'outside', fit, fit.reach);
    consider(outer, 'inside', fit, fit.reach);
  }
  return best;
}

export interface Weave extends Pair {
  key: string;
  /** How much of the pattern has been strung: 1 when it closes, and on from there. */
  strung: number;
  /** How plainly it shows, 0–1. */
  shown: number;
  /** Real seconds since it closed. */
  closed: number;
  /** Still in time. A pattern that has come undone fades where it is. */
  holding: boolean;
}

/** Strings light between worlds as they go round. */
export class Loom {
  /** One place for each pattern that can show at once. */
  readonly slots: (Weave | null)[] = Array.from({ length: MAX_WEAVES }, () => null);
  private seen: readonly Planet[] | null = null;
  private pairs: Pair[] = [];

  /** Returns the patterns that closed just now. */
  advance(planets: readonly Planet[], bodies: ReadonlyMap<string, Pick<Body, 'turned'>>, on: boolean, real: number): Weave[] {
    if (planets !== this.seen) {
      this.seen = planets;
      this.pairs = pairsOf(planets);
    }
    const wanted = on ? this.pairs : [];
    const keyOf = (p: Pair) => `${p.inner}+${p.outer}:${p.fit.quick}`;
    this.slots.forEach((w) => { if (w) w.holding = wanted.some((p) => keyOf(p) === w.key); });
    for (const p of wanted) {
      const key = keyOf(p);
      if (this.slots.some((w) => w?.key === key)) continue;
      const free = this.slots.indexOf(null);
      if (free >= 0) this.slots[free] = { ...p, key, strung: 0, shown: 0, closed: Infinity, holding: true };
    }
    const closing: Weave[] = [];
    this.slots.forEach((w, i) => {
      if (!w) return;
      w.shown = damp(w.shown, w.holding ? 1 : 0, w.holding ? 1.6 : 3.4, real);
      if (!w.holding && w.shown < 0.01) { this.slots[i] = null; return; }
      const before = w.strung;
      if (w.holding) w.strung += (bodies.get(w.outer)?.turned ?? 0) / (TAU * w.fit.slow);
      w.closed += real;
      if (before < 1 && w.strung >= 1) { w.closed = 0; closing.push(w); }
    });
    return closing;
  }

  /** Lets go of everything, to be strung again from the first thread. */
  clear() {
    this.slots.fill(null);
    this.seen = null;
  }

  /** Strings whatever is left at once. */
  finish() {
    this.slots.forEach((w) => { if (w?.holding && w.strung < 1) { w.strung = 1 + (w.strung % 1); w.closed = 0; } });
  }
}
export const loom = new Loom();

/** Which way the notch of a 2:1 heart points away from: where its two worlds pass each other, as an angle round the star. */
export const meeting = (inner: Pick<Body, 'phase' | 'omega'>, outer: Pick<Body, 'phase' | 'omega'>) =>
  2 * (outer.phase + outer.omega) - (inner.phase + inner.omega);

export const wrap = (a: number) => ((a % TAU) + TAU) % TAU;
export const share = (v: number) => clamp(v, 0, 1);
