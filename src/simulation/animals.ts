/** Who somebody is, where they are and what they are up to; and what is particular to each kind of family. */
import type { Creature, Nest } from '../types/planet';
import { clamp, easeOutBack, smoothstep } from '../utils/math';
import type { Point } from '../utils/sphere';
import type { Nature } from './nature';

/** Seconds from the first crack to standing there blinking, and for curling up again. */
export const HATCH_SECONDS = 3.4;
export const CURL_SECONDS = 2.2;
/** How long somebody stops for when they have been said hello to. */
export const HELLO_SECONDS = 2.6;
/** How long an egg rocks for after a tap. */
export const ROCK_SECONDS = 1.5;
/** How long whoever is in there stays awake after that, and shines through the shell. Another tap while they do opens it. */
export const AWAKE_SECONDS = 8;
/** The size of a little one next to a grown one. */
export const YOUNG = 0.6;

export interface Animal {
  kind: Creature;
  /** Which of its world's nests it comes from, and its place in the family. The little one is always first. */
  nest: number;
  index: number;
  young: boolean;
  /** Size next to an ordinary grown one. */
  size: number;
  seed: number;
  tint: [number, number, number];
  /** How its world has shaped it: how tall, broad, furry and large-eared it is; then how grand, dark and pale. */
  form: [number, number, number, number];
  light: [number, number, number];
  at: Point;
  heading: Point;
  /** How briskly it walks, and how far its head is down; below 0 it is looking up. */
  walk: number;
  graze: number;
  mood: 'walk' | 'graze' | 'rest';
  /** Seconds until it thinks of something else to do. */
  until: number;
  /** Where it has decided to go, if it goes about by itself. */
  goal: Point | null;
  /** 1 = curled up in its egg, 0 = out and about. */
  asleep: number;
  /** On its way out of its egg, rather than in. */
  waking: boolean;
  /** Seconds before it follows the others in or out of its egg. */
  dawdle: number;
  /** Seconds since its egg was tapped, since somebody said hello, and since it last sang. */
  rocked: number;
  greeted: number;
  sang: number;
  /** Seconds before it sets off for home. */
  shy: number;
  /** Grows from 0 when it first appears, so that nobody pops into view. */
  grown: number;
  /** Height above the ground or sea in world radii, nose up, and lean to the right. */
  up: number;
  pitch: number;
  bank: number;
  /** Seconds since it last left the water or the clouds. */
  leapt: number;
  nextLeap: number;
  /** Where it is in a hop: in the air from 0 to 1, then gathering itself for the next. */
  stride: number;
  /** How brightly it shines, 0–1: a firefly's flash, a beetle's ring, a whale's song. */
  shine: number;
  /** 0 = out in the open, 1 = under water, or so deep in the clouds that only a shadow can be seen, 2 = under ice. */
  under: number;
  /** Which face of a crystal it was last on, or -1. */
  tile: number;
}

export interface Family {
  kind: Creature;
  nest: number;
  stage: Nest['stage'];
  place: Point;
  home: Point;
  /** The way there for the little one, a few steps at a time, and how far along it they are. */
  way: Point[];
  along: number;
  /** Seconds since they last got any further. */
  held: number;
  /** Where the middle of the family is, and which way they are all heading. */
  middle: Point;
  heading: Point;
  /** How sharply they are turning. */
  turning: number;
  /** Nobody, on a world where their kind can't be. */
  members: Animal[];
  /** What the looks of its members are drawn from. */
  seed: number;
  /** What the world was like when their egg was laid has made them like this. */
  nature: Nature;
  /** How large that makes them, next to the usual size of their kind. */
  large: number;
}

export type Happening =
  | { kind: 'hatched' | 'home' | 'woke'; animal: Animal }
  | { kind: 'splash'; animal: Animal; leaving: boolean }
  | { kind: 'call'; animal: Animal; quiet: boolean }
  | { kind: 'ring'; animal: Animal; tile: number };

/** How a family gets about as one: how far from home, how sharply it turns, its pace next to that of its members, and how far ahead it looks. */
export const WAYS: Record<Creature, { range: number; turns: number; drift: number; ahead: number }> = {
  grazer: { range: 0.2, turns: 0.5, drift: 0.16, ahead: 0.09 },
  whale: { range: 0.3, turns: 0.36, drift: 1, ahead: 0.13 },
  flyer: { range: 0.42, turns: 0.32, drift: 1, ahead: 0 },
  ray: { range: 0.24, turns: 0.5, drift: 1, ahead: 0.1 },
  petal: { range: 0.18, turns: 0.5, drift: 0.12, ahead: 0.06 },
  firefly: { range: 0.12, turns: 0.4, drift: 0.12, ahead: 0.05 },
  beetle: { range: 0.4, turns: 0.4, drift: 0.2, ahead: 0 },
  skywhale: { range: 0.5, turns: 0.13, drift: 1, ahead: 0 },
};

/** Where everybody keeps to, across and along, in body lengths. The rest gather in a loose ring. */
export const FORMATION: Partial<Record<Creature, { places: readonly (readonly [number, number])[]; span: number; sways: boolean }>> = {
  whale: { places: [[1.05, -0.55], [0, 0], [-2.5, -1.9]], span: 1, sways: false },
  flyer: { places: [[0.05, -2.6], [0, 0], [-1.9, -1.5], [2, -1.6], [-3.8, -3.1], [3.9, -3.2], [-5.7, -4.8]], span: 1.7, sways: true },
  ray: { places: [[0.2, -2.3], [0, 0], [-2.5, -1.2], [2.6, -1.7], [-1.5, -3.7], [1.9, -4.3]], span: 1, sways: true },
  skywhale: { places: [[1.75, -0.35], [0, 0], [-3.1, -2.3]], span: 1, sways: false },
};

/** Those with room to grow do: whales in a sea without end, and birds where the air can carry them. */
export const largeness = (kind: Creature, { grand, wide }: Nature) =>
  1 + grand * (kind === 'whale' ? 1.1 : kind === 'flyer' ? 0.75 : 0) + wide * (kind === 'grazer' ? 0.12 : 0);

/** Two happy hops, the second a little lower. */
export const hop = (since: number) => (since < 0.25 || since > 1.35 ? 0 : Math.sin(((since - 0.25) / 0.55) * Math.PI % Math.PI) * (since < 0.8 ? 1 : 0.6));

/** What there is to see of somebody and their egg, from how deeply asleep they are. */
export interface Showing {
  /** Size of the animal and of its egg, 0–1. */
  body: number;
  egg: number;
  /** How far cracks have run, and how far the top has come off, 0–1. */
  crack: number;
  open: number;
}
export function showing(a: Pick<Animal, 'asleep' | 'grown' | 'waking'>): Showing {
  const grown = a.grown <= 0 ? 0 : easeOutBack(a.grown);
  if (a.asleep >= 1) return { body: 0, egg: grown, crack: 0, open: 0 };
  if (a.asleep <= 0) return { body: grown, egg: 0, crack: 0, open: 0 };
  if (!a.waking) return { body: 1 - smoothstep(0.3, 0.75, a.asleep), egg: smoothstep(0.1, 0.65, a.asleep), crack: 0, open: 0 };
  const t = 1 - a.asleep;
  return {
    body: t < 0.38 ? 0 : easeOutBack(clamp((t - 0.38) / 0.34, 0, 1)),
    egg: 1 - smoothstep(0.8, 1, t), crack: smoothstep(0.02, 0.4, t), open: smoothstep(0.36, 0.62, t),
  };
}
