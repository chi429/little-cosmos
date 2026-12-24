/** Pictures of animals that the interface has asked for: a small one for each page of the field guide, and a large one that moves. */
import type { Page } from '../../simulation/fieldGuide';
import type { Sort } from '../../simulation/nature';
import type { Creature } from '../../types/planet';

export interface Likeness {
  canvas: HTMLCanvasElement;
  page: Page;
  /** It goes on moving for as long as somebody is looking at it. */
  live: boolean;
  drawn: boolean;
  /** Called once there is something to see. */
  onDrawn: () => void;
}
export const likenesses = new Set<Likeness>();
/** Small ones that have been painted before, so that the book opens at once the next time. */
export const painted = new Map<Sort, HTMLCanvasElement>();

/** How somebody sits for their portrait. */
export interface Sitting {
  /** Which way they face, and how far they tip up and lean over, in radians. Facing 0 is straight at the painter. */
  turn: number;
  tip: number;
  lean: number;
  /** How high up the painter sits, in radians. */
  above: number;
  /** The middle of the picture, and how much of them fits in it from top to bottom, in their own units. */
  middle: readonly [x: number, y: number];
  span: number;
  /** When it is, in seconds, for a picture that doesn't move: with their eyes open and their wings well spread. */
  at: number;
  /** How briskly they move, and how brightly they shine. */
  walk: number;
  shine: number;
  /** After the sun has gone down, for whoever glows. */
  dusk?: boolean;
}
const SITTINGS: Record<Creature, Sitting> = {
  grazer: { turn: 0.62, tip: 0, lean: 0, above: 0.1, middle: [0.02, 0.9], span: 2.1, at: 3, walk: 0, shine: 0 },
  whale: { turn: 0.72, tip: 0.16, lean: 0, above: 0.22, middle: [-0.12, 0.02], span: 2.35, at: 3, walk: 0.4, shine: 0 },
  flyer: { turn: 0.5, tip: -0.12, lean: 0.16, above: 0.5, middle: [0, 0.08], span: 2.05, at: 3.3, walk: 0.5, shine: 0 },
  ray: { turn: 0.5, tip: 0.05, lean: 0.1, above: 0.78, middle: [-0.12, 0.02], span: 2.5, at: 3.4, walk: 0.5, shine: 0 },
  petal: { turn: 0.42, tip: 0.16, lean: 0.06, above: 0.52, middle: [0.02, 0.14], span: 1.98, at: 4.2, walk: 0, shine: 0 },
  firefly: { turn: 0.7, tip: 0.1, lean: 0, above: 0.2, middle: [-0.04, 0.04], span: 1.36, at: 3, walk: 0, shine: 0.8, dusk: true },
  beetle: { turn: 0.66, tip: 0, lean: 0, above: 0.28, middle: [0, 0.32], span: 1.62, at: 3, walk: 0, shine: 0.3 },
  skywhale: { turn: 0.75, tip: 0.2, lean: 0.5, above: 0.5, middle: [-0.52, 0.02], span: 3.55, at: 6.4, walk: 0.6, shine: 0.6 },
};
const OWN: Partial<Record<Sort, Partial<Sitting>>> = {
  moonhopper: { middle: [0.02, 1.3], span: 2.95 },
  trundler: { middle: [0, 0.82], span: 2.2 },
  humfluff: { middle: [0, 0.86], span: 2.1 },
  'fan-ear': { middle: [0.04, 1.12], span: 2.55 },
  'parasol-tail': { middle: [-0.04, 1.12], span: 2.6 },
  'island-whale': { middle: [-0.12, 0.14], span: 2.5 },
  cloudsail: { span: 2.9 },
  underglow: { turn: -0.85, tip: -0.06, lean: -0.3, above: 1.02, middle: [0.12, 0], span: 2.6, at: 4.5, dusk: true },
};
export const sittingOf = ({ id, kind }: Page): Sitting => ({ ...SITTINGS[kind], ...OWN[id] });
