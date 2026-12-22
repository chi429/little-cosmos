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
/**
 * Logarithmic sliders move in whole steps of about 1%, so near values get as
 * much room as far ones.
 */
export const logSteps = ([lo, hi]: readonly [number, number]) => Math.round(Math.log(hi / lo) * 100);
export const toLogStep = (v: number, range: readonly [number, number]) =>
  Math.round((logSteps(range) * Math.log(clamp(v, ...range) / range[0])) / Math.log(range[1] / range[0]));
export const fromLogStep = (step: number, range: readonly [number, number]) => {
  const v = range[0] * Math.pow(range[1] / range[0], step / logSteps(range));
  // Two decimals, as shown; small values need a third so that no step stands still.
  const places = v < 1 ? 1000 : 100;
  return Math.round(v * places) / places;
};
/** Deterministic 0–1 value from a seed and a channel. */
export const seeded = (seed: number, channel: number) => {
  const x = Math.sin(seed * 127.1 + channel * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const uid = () =>
  `w${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
