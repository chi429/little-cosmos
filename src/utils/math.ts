export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent damping. */
export const damp = (a: number, b: number, lambda: number, dt: number) =>
  lerp(a, b, 1 - Math.exp(-lambda * dt));
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
export const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
/** Follows a line through [x, y] points on logarithmic paper, for quantities that span many sizes. */
export function alongLog(x: number, points: readonly (readonly [number, number])[]): number {
  const v = clamp(x, points[0]![0], points.at(-1)![0]);
  const i = Math.max(1, points.findIndex(([at]) => v <= at));
  const [x0, y0] = points[i - 1]!;
  const [x1, y1] = points[i]!;
  return y0 * Math.pow(y1 / y0, Math.log(v / x0) / Math.log(x1 / x0));
}
/** How a slider's travel maps to values that span many sizes. It moves in whole steps. */
export interface Scale {
  steps: number;
  toStep: (v: number) => number;
  fromStep: (step: number) => number;
  /** Where a value sits along the track, 0–1. */
  share: (v: number) => number;
}
/**
 * Logarithmic between knots of [value, share of the track], so some stretches
 * can have more room than others.
 */
export function logScale(knots: readonly (readonly [number, number])[], steps: number): Scale {
  const segment = (test: (knot: readonly [number, number]) => boolean) => {
    const i = Math.max(1, knots.findIndex((k, n) => n === knots.length - 1 || test(k)));
    return [knots[i - 1]!, knots[i]!] as const;
  };
  const share = (v: number) => {
    const [[v0, s0], [v1, s1]] = segment(([value]) => v <= value);
    return clamp(s0 + ((s1 - s0) * Math.log(v / v0)) / Math.log(v1 / v0), 0, 1);
  };
  return {
    steps,
    share,
    toStep: (v) => Math.round(share(v) * steps),
    fromStep: (step) => {
      const s = clamp(step / steps, 0, 1);
      const [[v0, s0], [v1, s1]] = segment(([, at]) => s <= at);
      const v = v0 * Math.pow(v1 / v0, (s - s0) / (s1 - s0));
      return Number(v.toPrecision(3)); // as shown to the player
    },
  };
}
/** A distance without needless decimals: 1.22, 30.5, 250, 41,300. */
export const formatAu = (au: number) => (au < 1000 ? au.toFixed(au < 10 ? 2 : au < 100 ? 1 : 0) : Number(au.toPrecision(3)).toLocaleString('en'));
/** Deterministic 0–1 value from a seed and a channel. */
export const seeded = (seed: number, channel: number) => {
  const x = Math.sin(seed * 127.1 + channel * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const uid = () =>
  `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
/** The width of something this far across the middle, from its radius: "12,700 km", "1.39 million km". */
export const kmWide = (radius: number) => {
  const km = Math.round(Number((radius * 2).toPrecision(3)));
  return km < 1e6 ? `${km.toLocaleString('en')} km` : `${(km / 1e6).toLocaleString('en')} million km`;
};
