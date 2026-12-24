import type { Creature } from '../types/planet';
import { egg, leaf, limb, skin, together, type Body } from './sculpt';

/** A tail that is also a sunshade: it rises behind and spreads out over whoever is standing under it. */
const parasol = () => {
  const spine = [[0.92, -0.6, 0.055], [1.2, -0.75, 0.06], [1.5, -0.76, 0.11], [1.76, -0.62, 0.26], [1.93, -0.38, 0.43], [2.01, -0.08, 0.54], [2.0, 0.24, 0.52], [1.92, 0.54, 0.38], [1.81, 0.76, 0.18]] as const;
  return spine.flatMap(([y, z, wide], i) => {
    const [y0, z0] = spine[Math.max(0, i - 1)]!, [y1, z1] = spine[Math.min(spine.length - 1, i + 1)]!;
    const lean = -Math.atan2(y1 - y0, z1 - z0);
    const middle = egg([0, y, z], [wide * 0.62, 0.05, 0.21], 'shade', 0.12, 4, [lean, 0, 0]);
    // The edges hang down a little, like those of a leaf.
    return i < 3 ? [middle] : [middle, egg([wide * 0.66, y - wide * 0.17, z], [wide * 0.46, 0.036, 0.2], 'shade', 0.1, 4, [lean, 0, -0.42])];
  });
};

/**
 * A gentle grazer with leaf-shaped ears and two little lanterns on its brow. Faces +z, feet at 0, about 1.7 tall.
 * The last two parts are kept out of sight on those who have no need of them; see coat.ts.
 */
export const grazer = (cell: number): Body => together(skin([
  egg([0, 0.68, -0.04], [0.29, 0.275, 0.41], 'body', 0.12),
  egg([0, 0.72, 0.25], [0.235, 0.25, 0.22], 'body', 0.14),
  egg([0, 0.69, -0.29], [0.265, 0.265, 0.24], 'body', 0.14),
  limb([0, 0.82, 0.32], [0, 1.18, 0.5], 0.175, 0.125, 'neck', 0.16),
  // head: a round skull, soft cheeks and a short muzzle
  egg([0, 1.335, 0.55], [0.195, 0.185, 0.195], 'head', 0.12),
  egg([0.075, 1.262, 0.635], [0.105, 0.09, 0.115], 'head', 0.09),
  egg([0, 1.25, 0.745], [0.098, 0.078, 0.105], 'head', 0.1),
  egg([0, 1.505, 0.53], [0.075, 0.07, 0.085], 'head', 0.08, 4),
  // ears
  egg([0.265, 1.515, 0.455], [0.078, 0.205, 0.044], 'ear', 0.05, 0, [0.12, -0.35, -0.95]),
  egg([0.274, 1.52, 0.500], [0.045, 0.155, 0.018], 'ear', 0.02, 1, [0.12, -0.35, -0.95], true),
  // little lanterns
  limb([0.062, 1.5, 0.585], [0.088, 1.655, 0.6], 0.025, 0.019, 'head', 0.035),
  // legs
  limb([0.15, 0.56, 0.22], [0.158, 0.12, 0.235], 0.125, 0.072, 'legFront', 0.1),
  egg([0.158, 0.068, 0.255], [0.088, 0.07, 0.102], 'legFront', 0.05, 2),
  limb([0.155, 0.58, -0.29], [0.165, 0.3, -0.335], 0.155, 0.088, 'legBack', 0.11),
  limb([0.165, 0.3, -0.335], [0.165, 0.11, -0.31], 0.088, 0.072, 'legBack', 0.06),
  egg([0.165, 0.068, -0.288], [0.088, 0.07, 0.102], 'legBack', 0.05, 2),
  // tail
  limb([0, 0.8, -0.48], [0, 0.93, -0.68], 0.07, 0.042, 'tail', 0.09),
  egg([0, 1.0, -0.74], [0.085, 0.115, 0.09], 'tail', 0.06, 4, [-0.5, 0, 0]),
], [[-0.56, -0.04, -0.92], [0.56, 1.76, 0.92]], cell, [{ at: [0.137, 1.345, 0.672], r: 0.052 }], [{ at: [0.09, 1.675, 0.602], r: 0.034, bone: 'head', mat: 3 }]),
skin([
  limb([0.15, 0.57, -0.04], [0.16, 0.11, -0.04], 0.13, 0.076, 'legMid', 0.1),
  egg([0.16, 0.068, -0.02], [0.088, 0.07, 0.102], 'legMid', 0.05, 2),
], [[-0.36, -0.04, -0.24], [0.36, 0.76, 0.18]], cell),
skin(parasol(), [[-0.92, 0.8, -1.02], [0.92, 2.16, 1.04]], cell * 1.5));

/** A whale. Faces +z, about 2.4 long. The largest carry an island about on their backs; see coat.ts. */
export const whale = (cell: number): Body => together(skin([
  egg([0, 0, 0.34], [0.275, 0.245, 0.56], 'body', 0.2),
  egg([0, -0.055, 0.34], [0.262, 0.225, 0.50], 'body', 0.16),
  egg([0, 0.0, -0.12], [0.225, 0.205, 0.62], 'body', 0.25),
  limb([0, 0.012, -0.3], [0, 0.03, -1.0], 0.165, 0.05, 'tail', 0.26),
  limb([0, 0.03, -0.92], [0, 0.03, -1.12], 0.062, 0.05, 'fluke', 0.12),
  // tail flukes: a wide crescent, swept back to a point at either end
  egg([0.10, 0.03, -1.13], [0.13, 0.026, 0.105], 'fluke', 0.08, 0, [0, 0.32, 0.03]),
  egg([0.235, 0.036, -1.185], [0.135, 0.019, 0.075], 'fluke', 0.08, 0, [0, 0.55, 0.05]),
  egg([0.345, 0.044, -1.275], [0.085, 0.013, 0.036], 'fluke', 0.06, 0, [0, 0.95, 0.08]),
  // flippers
  egg([0.29, -0.135, 0.30], [0.15, 0.032, 0.088], 'fin', 0.1, 0, [0, 0.5, -0.40]),
  egg([0.415, -0.19, 0.215], [0.13, 0.022, 0.062], 'fin', 0.07, 0, [0, 0.72, -0.40]),
  egg([0.505, -0.23, 0.125], [0.07, 0.016, 0.034], 'fin', 0.05, 0, [0, 0.95, -0.40]),
  // a small fin on the back
  egg([0, 0.205, -0.42], [0.02, 0.07, 0.10], 'body', 0.08, 0, [-0.6, 0, 0]),
], [[-0.66, -0.42, -1.44], [0.66, 0.42, 1.0]], cell, [{ at: [0.27, 0.0, 0.56], r: 0.034 }]),
skin([
  egg([0, 0.155, 0.12], [0.2, 0.105, 0.34], 'isle', 0.05, 2),
  egg([0, 0.2, 0.13], [0.145, 0.085, 0.25], 'isle', 0.05, 1),
  // three round trees, the middle one tallest
  limb([0, 0.24, 0.17], [0, 0.43, 0.165], 0.016, 0.011, 'isle', 0.02), egg([0, 0.475, 0.165], [0.074, 0.08, 0.074], 'isle', 0.02, 4),
  limb([0.075, 0.24, 0.06], [0.082, 0.345, 0.055], 0.012, 0.009, 'isle', 0.02), egg([0.084, 0.375, 0.054], [0.05, 0.055, 0.05], 'isle', 0.02, 4),
], [[-0.26, 0.02, -0.28], [0.26, 0.6, 0.52]], cell * 0.8));

/** A round little flyer with broad, leaf-shaped wings and ribbons for a tail. Faces +z, wings about 2 across. */
export const flyer = (cell: number): Body => {
  // Wings are leaves: broad near the body, curving back to a rounded point.
  const wing = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const x = 0.10 + t * 0.80, chord = 0.215 * Math.pow(Math.sin(Math.PI * (0.30 + 0.66 * t)), 0.8) + 0.012;
    return egg([x, 0.045 + 0.06 * Math.sin(t * 2.4), 0.03 + 0.09 * Math.sin(t * Math.PI * 0.9) - 0.30 * t * t], [0.105, 0.024 - 0.008 * t, chord], 'wing', 0.06, t > 0.86 ? 4 : 0, [0, 0.55 * t, 0.10 - 0.2 * t]);
  });
  return skin([
    egg([0, 0, -0.02], [0.135, 0.13, 0.215], 'body', 0.12),
    egg([0, -0.015, 0.08], [0.125, 0.125, 0.15], 'body', 0.1),
    egg([0, 0.07, 0.235], [0.122, 0.118, 0.12], 'head', 0.09),
    egg([0, 0.045, 0.362], [0.032, 0.026, 0.052], 'head', 0.018, 3, [0.25, 0, 0]),
    limb([0, 0.18, 0.215], [0, 0.255, 0.13], 0.02, 0.010, 'head', 0.035, 4),
    ...wing,
    limb([0, 0.0, -0.18], [0.03, 0.01, -0.36], 0.085, 0.032, 'tail', 0.09),
    limb([0.03, 0.01, -0.36], [0.085, 0.03, -0.70], 0.026, 0.013, 'tail', 0.03),
    egg([0.10, 0.034, -0.80], [0.036, 0.016, 0.085], 'tail', 0.04, 4, [0, -0.16, 0]),
  ], [[-1.06, -0.2, -0.96], [1.06, 0.32, 0.46]], cell, [{ at: [0.10, 0.095, 0.30], r: 0.031 }]);
};

/** How wide a wing is, and how far along the body, from where it starts (0) to its tip (1). */
type Outline = (t: number) => { x: number; y: number; z: number; chord: number; thick: number; sweep: number };
const sail = (steps: number, bone: 'wing' | 'fin' | 'fluke', at: Outline, k: number, mat = 0) => Array.from({ length: steps }, (_, i) => {
  const { x, y, z, chord, thick, sweep } = at(i / (steps - 1));
  const gap = Math.abs(at(1).x - at(0).x) / (steps - 1);
  return egg([x, y, z], [gap * 1.25, thick, chord], bone, k, mat, [0, sweep, 0]);
});

/** A ray: a diamond of a fish that flies through the water. Faces +z, wings about 2.2 across. */
export const ray = (cell: number): Body => skin([
  egg([0, 0.01, 0.06], [0.33, 0.125, 0.47], 'body', 0.16),
  egg([0, 0.02, 0.36], [0.235, 0.105, 0.2], 'head', 0.12),
  ...sail(9, 'wing', (t) => ({ x: 0.2 + 0.84 * t, y: 0.012 + 0.03 * t, z: 0.10 - 0.05 * t - 0.33 * t * t, chord: 0.40 * Math.pow(1 - t, 0.72) + 0.03, thick: 0.062 * (1 - t) + 0.013, sweep: 0.5 * t }), 0.09),
  // two soft horns, curled in under the chin
  limb([0.17, -0.005, 0.47], [0.185, -0.03, 0.62], 0.05, 0.03, 'head', 0.06),
  egg([0.165, -0.045, 0.665], [0.028, 0.026, 0.055], 'head', 0.04, 0, [0.4, -0.25, 0]),
  // a tail as long again
  limb([0, 0.02, -0.32], [0, 0.03, -0.72], 0.06, 0.022, 'tail', 0.12),
  limb([0, 0.03, -0.72], [0, 0.04, -1.36], 0.021, 0.008, 'tail', 0.03),
  egg([0, 0.09, -0.40], [0.012, 0.055, 0.07], 'tail', 0.05, 0, [-0.6, 0, 0]),
], [[-1.16, -0.2, -1.42], [1.16, 0.24, 0.78]], cell, [{ at: [0.215, 0.075, 0.44], r: 0.047 }]);

/** Something between a moth and a blossom: a round, furry body with four petals to fly on. Faces +z, about 1.9 across. */
export const petal = (cell: number): Body => {
  // Each petal is narrow where it starts, broad beyond the middle, and has a nick in its end.
  const blade = (bone: 'fin' | 'wing', at: readonly [number, number, number], way: number, up: number, length: number, broad: number) =>
    leaf(at, [0, -way, up], length, 0.017, (t) => broad * Math.pow(Math.sin(Math.PI * (0.05 + 0.80 * t)), 0.72) * Math.min(1, 14 * (1.02 - t)), bone, 0.05, 0,
      (t, out) => 0.16 * t - 0.24 * t * t + 0.5 * out * out * (1 - t), () => 0);
  return skin([
    egg([0, 0, -0.05], [0.155, 0.152, 0.215], 'body', 0.1),
    egg([0, 0.02, 0.07], [0.150, 0.147, 0.13], 'body', 0.1),
    egg([0, 0.085, 0.225], [0.180, 0.165, 0.155], 'head', 0.08),
    // feelers like the threads in the middle of a flower, each with a grain of gold
    limb([0.05, 0.215, 0.265], [0.095, 0.36, 0.36], 0.021, 0.017, 'ear', 0.03),
    blade('fin', [0.05, 0.055, 0.04], 0.50, 0.22, 0.98, 0.31),
    blade('wing', [0.05, 0.02, -0.05], -0.62, 0.04, 0.78, 0.25),
    // the nicks
    egg([0.05 + Math.cos(0.5) * 0.98, 0.19, 0.04 + Math.sin(0.5) * 0.98], [0.095, 0.2, 0.05], 'fin', 0.02, 0, [0, -0.5, 0], true),
    egg([0.05 + Math.cos(0.62) * 0.785, -0.03, -0.05 - Math.sin(0.62) * 0.785], [0.075, 0.2, 0.04], 'wing', 0.02, 0, [0, 0.62, 0], true),
  ], [[-1.08, -0.24, -0.78], [1.08, 0.52, 0.84]], cell, [{ at: [0.112, 0.105, 0.325], r: 0.056 }], [{ at: [0.10, 0.385, 0.375], r: 0.032, bone: 'ear', mat: 3 }]);
};

/** A firefly with far more lamp than fly. Faces +z, about 1 long. */
export const firefly = (cell: number): Body => skin([
  egg([0, 0.03, 0.26], [0.19, 0.18, 0.17], 'head', 0.06),
  egg([0, 0.0, 0.05], [0.13, 0.125, 0.13], 'body', 0.08),
  egg([0, -0.05, -0.22], [0.205, 0.195, 0.265], 'tail', 0.07, 3, [0.22, 0, 0]),
  limb([0.06, 0.18, 0.30], [0.12, 0.31, 0.38], 0.024, 0.020, 'ear', 0.03),
  egg([0.123, 0.325, 0.39], [0.036, 0.036, 0.036], 'ear', 0.02, 4),
  leaf([0.07, 0.09, 0.03], [0, 0.42, 0.42], 0.5, 0.018, (t) => 0.13 * Math.sqrt(Math.sin(Math.PI * (0.08 + 0.88 * t))), 'wing', 0.02, 1),
], [[-0.58, -0.3, -0.54], [0.58, 0.44, 0.5]], cell, [{ at: [0.108, 0.065, 0.375], r: 0.066 }]);

/** A beetle cut from the same stuff as the crystal it lives on. Faces +z, feet at 0, about 1.3 long. */
export const beetle = (cell: number): Body => {
  const leg = (z: number, reach: number, bone: 'legFront' | 'legMid' | 'legBack') => [
    limb([0.24, 0.24, z], [0.41, 0.27, z + reach * 0.5], 0.066, 0.05, bone, 0.05),
    limb([0.41, 0.27, z + reach * 0.5], [0.475, 0.05, z + reach], 0.05, 0.036, bone, 0.03),
    egg([0.48, 0.035, z + reach * 1.05], [0.052, 0.036, 0.058], bone, 0.03, 2),
  ];
  return skin([
    egg([0, 0.36, -0.12], [0.40, 0.345, 0.50], 'body', 0.06),
    egg([0, 0.19, -0.1], [0.33, 0.12, 0.44], 'body', 0.1),
    // its back opens down the middle
    egg([0, 0.735, -0.2], [0.010, 0.07, 0.42], 'body', 0.03, 0, [0, 0, 0], true),
    egg([0, 0.34, 0.33], [0.30, 0.215, 0.13], 'body', 0.03),
    egg([0, 0.355, 0.53], [0.245, 0.21, 0.19], 'head', 0.04),
    egg([0.105, 0.285, 0.65], [0.09, 0.068, 0.075], 'head', 0.05),
    limb([0.09, 0.53, 0.58], [0.17, 0.70, 0.68], 0.024, 0.019, 'ear', 0.03),
    ...leg(0.27, 0.15, 'legFront'), ...leg(0.0, 0.0, 'legMid'), ...leg(-0.28, -0.16, 'legBack'),
  ], [[-0.64, -0.04, -0.74], [0.64, 0.82, 0.86]], cell, [{ at: [0.145, 0.405, 0.67], r: 0.07 }], [{ at: [0.175, 0.735, 0.695], r: 0.043, bone: 'ear', mat: 3 }]);
};

/** The singer in the clouds: a whale with great soft wings and a tail like a veil. Faces +z, nearly 4 long and as wide. */
export const skywhale = (cell: number): Body => skin([
  egg([0, 0.0, 0.50], [0.325, 0.285, 0.62], 'body', 0.2),
  egg([0, -0.085, 0.60], [0.300, 0.235, 0.50], 'body', 0.16),
  egg([0, 0.01, -0.08], [0.275, 0.25, 0.70], 'body', 0.25),
  limb([0, 0.02, -0.3], [0, 0.05, -1.28], 0.20, 0.05, 'tail', 0.28),
  // wings: broad where they join it, arched like a manta's, and curving back to long, soft points
  leaf([0.12, -0.05, 0.36], [0, 0.10, 0.14], 1.62, 0.024, (t) => 0.50 * Math.pow(1 - t, 0.52) * (0.66 + 0.42 * Math.sin(t * Math.PI)) + 0.018 * Math.sin(t * 34) * t * (1 - t), 'fin', 0.14, 0,
    (t, out) => 0.20 * Math.sin(t * 2.7) - 0.10 * t * t - 0.42 * out * out * (1 - t * 0.6), (t) => -0.08 * t - 0.78 * t * t * t),
  // a second, smaller pair further back, to steer by
  leaf([0.06, -0.02, -0.62], [0, 0.34, -0.10], 0.66, 0.019, (t) => 0.19 * Math.pow(1 - t, 0.6), 'wing', 0.08, 0, (t) => 0.08 * Math.sin(t * 2.8), (t) => -0.22 * t * t),
  // sails along its back, each lower than the one before
  egg([0, 0.29, -0.06], [0.022, 0.13, 0.20], 'body', 0.08, 0, [-0.8, 0, 0]),
  egg([0, 0.25, -0.40], [0.020, 0.10, 0.15], 'body', 0.07, 0, [-0.8, 0, 0]),
  egg([0, 0.195, -0.70], [0.018, 0.07, 0.11], 'tail', 0.06, 0, [-0.8, 0, 0]),
  egg([0, 0.145, -0.94], [0.016, 0.045, 0.08], 'tail', 0.05, 0, [-0.8, 0, 0]),
  // a tail in two broad leaves, and the streamers that follow it
  leaf([-0.02, 0.05, -1.26], [0, 0.50, 0.03], 1.08, 0.019, (t) => 0.29 * Math.pow(Math.sin(Math.PI * (0.22 + 0.76 * t)), 0.7), 'fluke', 0.10, 0, (t) => 0.06 * Math.sin(t * 3), (t) => -0.28 * t * t),
  leaf([0.10, 0.05, -1.40], [0, 1.42, 0], 1.45, 0.018, (t) => 0.062 * (1 - t) + 0.017, 'fluke', 0.09, 0, undefined, (t) => 0.13 * Math.sin(t * 4.5)),
], [[-1.86, -0.42, -2.9], [1.86, 0.62, 1.2]], cell, [{ at: [0.318, -0.015, 0.82], r: 0.046 }]);

export const BODIES: Record<Creature, (cell: number) => Body> = { grazer, whale, flyer, ray, petal, firefly, beetle, skywhale };
