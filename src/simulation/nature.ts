/**
 * How a world shapes whoever grows up on it, for reasons that are true on Earth too. What it was like
 * is written down with every egg. So a family stays as it is, however its world changes afterwards, and
 * the next eggs to be laid there turn out differently.
 */
import type { Creature, Planet, Upbringing } from '../types/planet';
import { clamp } from '../utils/math';
import { surfaceTemperature } from './habitability';
import { lightShares, starWarmth, sunsOf, type Star, type StarType } from './stars';

/** Each runs from 0, not at all, to 1. */
export interface Nature {
  /** Tall and thin, where there is little to hold it down; or low and broad, where there is a lot. */
  tall: number;
  wide: number;
  /** Wrapped up against the cold, or made to lose heat. */
  fur: number;
  ears: number;
  /** As large as its kind can get. */
  grand: number;
  /** Made for a dim red star, or for a fierce blue one. */
  dark: number;
  pale: number;
}
export type Trait = keyof Nature;
export const PLAIN: Nature = { tall: 0, wide: 0, fur: 0, ears: 0, grand: 0, dark: 0, pale: 0 };
/** From here on a trait is plain to see. */
export const EVIDENT = 0.5;

/** The light each star gives, from dim and red to fierce and blue. */
const LIGHT: Record<StarType, number> = {
  'red-dwarf': -1, 'red-giant': -0.85, orange: -0.45, yellow: 0, white: 0.65, 'white-dwarf': 0.8, pulsar: 0.9, 'blue-giant': 1,
  // Only starlight from far away, which is dimmer than any star close by.
  'black-hole': -1,
};

/** With several stars, the brightest counts for the most. */
const lightOf = (star: Star) => {
  const shares = lightShares(star);
  return Number(sunsOf(star).reduce((sum, s, i) => sum + LIGHT[s.type] * shares[i]!, 0).toFixed(2));
};

/** What a world is like at the moment, for whoever is about to be laid there. */
export const upbringing = (p: Pick<Planet, 'radius' | 'distance' | 'atmosphere' | 'water'>, star: Star): Upbringing => ({
  size: Number(p.radius.toFixed(2)),
  warm: Math.round(surfaceTemperature(p, starWarmth(star))),
  air: Number(p.atmosphere.toFixed(2)),
  water: Number(p.water.toFixed(2)),
  light: lightOf(star),
});

/** How far from one value to another, 0–1. They can run either way. */
const ramp = (v: number, from: number, to: number) => clamp((v - from) / (to - from), 0, 1);

/** Which of these a kind takes after. The sea carries whoever is in it, so its size is all the same to them. */
const FEELS: Record<Creature, readonly Trait[]> = {
  grazer: ['tall', 'wide', 'fur', 'ears', 'dark', 'pale'],
  whale: ['fur', 'grand', 'dark', 'pale'],
  flyer: ['fur', 'grand', 'dark', 'pale'],
  ray: ['dark', 'pale'],
  petal: ['dark', 'pale'],
  firefly: [], beetle: [], skywhale: [],
};

export function natureOf(kind: Creature, raised: Upbringing | undefined): Nature {
  if (!raised) return PLAIN;
  const { size, warm, air, water, light } = raised;
  const all: Nature = {
    tall: ramp(size, 0.74, 0.46), wide: ramp(size, 1.15, 1.7),
    fur: ramp(warm, 14, 4), ears: ramp(warm, 27, 39),
    // Thick air holds up heavy birds, and only a sea without end has room for the largest whales.
    grand: kind === 'whale' ? ramp(water, 0.78, 0.94) : ramp(air, 0.66, 0.86),
    dark: ramp(-light, 0.2, 0.9), pale: ramp(light, 0.2, 0.9),
  };
  return Object.fromEntries((Object.keys(PLAIN) as Trait[]).map((t) => [t, FEELS[kind].includes(t) ? all[t] : 0])) as unknown as Nature;
}

/** How different two families are: how far apart they are where they differ the most. */
export const unlike = (a: Nature, b: Nature) => Math.max(...(Object.keys(PLAIN) as Trait[]).map((t) => Math.abs(a[t] - b[t])));

/** The pages of the field guide, one for each sort there is to meet. */
export type Sort =
  | 'lanternhorn' | 'moonhopper' | 'trundler' | 'humfluff' | 'fan-ear' | 'duskeye' | 'parasol-tail'
  | 'starback' | 'island-whale' | 'reef-kite' | 'underglow'
  | 'ribbontail' | 'cloudsail' | 'petalwing' | 'lamplighter'
  | 'glass-beetle' | 'sky-whale';

const BY_TRAIT: Partial<Record<Trait, Sort>> = { tall: 'moonhopper', wide: 'trundler', fur: 'humfluff', ears: 'fan-ear', dark: 'duskeye', pale: 'parasol-tail' };
/** What somebody is called in the field guide: after whatever stands out most about them. */
export function sortOf(kind: Creature, raised: Upbringing | undefined): Sort {
  const nature = natureOf(kind, raised);
  switch (kind) {
    case 'grazer': {
      const [most] = (Object.keys(BY_TRAIT) as Trait[]).sort((a, b) => nature[b] - nature[a]);
      return nature[most!] >= EVIDENT ? BY_TRAIT[most!]! : 'lanternhorn';
    }
    case 'whale': return nature.grand >= EVIDENT ? 'island-whale' : 'starback';
    case 'flyer': return nature.grand >= EVIDENT ? 'cloudsail' : 'ribbontail';
    case 'ray': return raised && raised.warm < 0 ? 'underglow' : 'reef-kite';
    case 'petal': return 'petalwing';
    case 'firefly': return 'lamplighter';
    case 'beetle': return 'glass-beetle';
    case 'skywhale': return 'sky-whale';
  }
}
