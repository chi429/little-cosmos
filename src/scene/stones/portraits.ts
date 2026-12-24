/** Pictures of stones and ingredients that the interface has asked for: a small one for each place on the shelf, and a large one that turns. */
import type { Find } from '../../simulation/finds';
import type { Element } from '../../simulation/materials';

export interface StonePortrait {
  canvas: HTMLCanvasElement;
  what: Find | Element;
  /** It goes on turning for as long as somebody is looking at it. */
  live: boolean;
  /** The violet torch is on it. */
  torch: boolean;
  /** Seconds since a spark hit it. */
  sparked: number;
  drawn: boolean;
  onDrawn: () => void;
}
export const stonePortraits = new Set<StonePortrait>();
/** Small ones painted before, so that the shelf fills at once the next time. */
export const paintedStones = new Map<string, HTMLCanvasElement>();
export const paintedAs = (what: Find | Element, width: number) => `${what} ${width}`;
/** Every stone in a picture is the same one of its kind. */
export const ITS_NUMBER = 0.37;

/** Dots across in a small picture. */
export const SMALL = 200;
/** Paints small pictures that somebody is about to look at. */
export function paintAhead(all: readonly (Find | Element)[]) {
  for (const what of all) {
    if (paintedStones.has(paintedAs(what, SMALL)) || [...stonePortraits].some((p) => p.what === what && p.canvas.width === SMALL)) continue;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SMALL;
    const p: StonePortrait = { canvas, what, live: false, torch: false, sparked: Infinity, drawn: false, onDrawn: () => { stonePortraits.delete(p); } };
    stonePortraits.add(p);
  }
}
