/**
 * Air at its very thickest is hazy, and hides whatever is under it. Venus is like that: in real colour it is a
 * cream-white ball with next to nothing to see on it. So is Titan, which is orange and fuzzy at the edge. On
 * Saturn, haze above the clouds is what makes its stripes so faint.
 */
import type { Planet } from '../types/planet';
import { smoothstep } from '../utils/math';
import { surfaceTemperature } from './habitability';
import { isGiant } from './planetFactory';
import { AIR_TARGET } from './terraforming';

/** No world gets hazier than this by itself, whatever it formed as and however its air was thickened. Only a hand on the slider does. */
export const HAZE_FROM = AIR_TARGET;

/** How far the air hides what is under it: 0 not at all, 1 as far as it ever does. */
export const hazeOf = (p: Pick<Planet, 'type' | 'atmosphere'>) => (p.type === 'crystal' ? 0 : smoothstep(HAZE_FROM, 1, p.atmosphere));

/** How far a haze is the cream of a hot world's, and how far the orange of a cold one's. In between it is neither. */
export const hazeHeat = (celsius: number) => smoothstep(42, 125, celsius);
export const hazeCold = (celsius: number) => smoothstep(-55, -105, celsius);

/** What to say about air that has started to hide things. */
export function hazeNote(p: Planet, warmth = 1): string | null {
  if (hazeOf(p) <= 0) return null;
  if (isGiant(p.type)) return 'Haze this deep hides its stripes. Saturn’s are faint for the same reason.';
  const t = surfaceTemperature(p, warmth);
  const like = hazeHeat(t) > 0.5 ? 'on Venus' : hazeCold(t) > 0.5 ? 'on Titan, a moon of Saturn' : 'on Venus and on Titan';
  return `Air this thick hides the ground, as it does ${like}.`;
}
