/**
 * Land laid out like that of a real world, with its best known places where they really are.
 * Everything smaller is made up; see BAKE_REAL. A world that takes after another keeps its own size, orbit and air.
 */
import type { LandKind, Likeness, Planet } from '../types/planet';

/** What sort of place it is, in the order that the shader knows them. */
const SORTS = ['rise', 'basin', 'shield', 'rays', 'patch', 'plume'] as const;
export type Sort = (typeof SORTS)[number];
export const sortNumber = (sort: Sort) => SORTS.indexOf(sort);

/**
 * A place: what it is, its latitude and how far east it is, how far it reaches from its middle, all in degrees; how
 * high it stands; and its shade, where 0.5 is ordinary, 0 or less is stained and more than 1 is as pale as frost.
 */
export type Mark = readonly [sort: Sort, lat: number, east: number, reach: number, high: number, shade: number];
/** A valley, from one place to another, with how wide it is to either side and how deep. */
export type Rift = readonly [lat: number, east: number, toLat: number, toEast: number, wide: number, deep: number];

export interface Real {
  label: string;
  blurb: string;
  /** The kind of land that comes nearest to it, for everything that depends on that. */
  kind: LandKind;
  height: number;
  color: string;
  water: number;
  /** What its sea is the colour of, if it isn't water. */
  sea?: string;
  /** What the palest ground is made of, and what the darkest is stained with. */
  pale: string;
  stain: readonly [number, number, number];
  /** How rusty its brighter ground is: 1 like most worlds, 0 not at all. */
  rust: number;
  marks: readonly Mark[];
  rifts?: readonly Rift[];
}

export const REAL: Record<Likeness, Real> = {
  mercury: {
    label: 'Mercury', blurb: 'Craters on craters. The great round plain is Caloris, made by one enormous hit.',
    kind: 'craters', height: 1, color: '#94897d', water: 0, pale: '#d8d2c8', stain: [0.62, 0.62, 0.66], rust: 0.25,
    marks: [
      ['basin', 30.5, 162, 18, 0.03, 0.62], ['basin', -33, 88, 8.5, -0.07, 0.2], ['basin', -20, -124, 7.5, -0.06, 0.18], ['basin', -16, -165, 5, -0.05, 0.12],
      ['rays', -34, 12.5, 30, 0.12, 1.5], ['rays', 58, 17, 42, 0.12, 1.45], ['rays', -11, -31, 17, 0.1, 1.55], ['rays', 37, -127, 13, 0.1, 1.5], ['rays', -3, 71, 12, 0.08, 1.35],
    ],
  },
  venus: {
    label: 'Venus', blurb: 'What lies under its clouds: two high lands, and volcanoes everywhere.',
    kind: 'volcanoes', height: 1, color: '#c98844', water: 0, pale: '#f0c98a', stain: [0.6, 0.46, 0.38], rust: 1,
    marks: [
      ['rise', 68, 15, 20, 0.16, 0.2], ['rise', 65, 3, 6, 0.16, 0.5], ['rise', 66, -30, 11, 0.09, 0.1],
      ['rise', -4, 84, 17, 0.17, 0.2], ['rise', -9, 105, 13, 0.1, 0.1], ['rise', -9, 131, 15, 0.16, 0.2], ['rise', 4, 160, 12, 0.08, 0.1],
      ['rise', 25, -77, 13, 0.12, 0.2], ['shield', 26, -80, 6, 0.16, 0.7], ['rise', 2, -162, 13, 0.1, 0.1], ['plume', 0.5, -165.5, 5, 0.12, -0.2],
      ['shield', 0.5, -165.5, 6, 0.2, 0.3], ['shield', 9, -161, 5, 0.15, 0.3], ['shield', 21, -5, 5, 0.12, 0.4], ['shield', 25, -8, 4, 0.1, 0.4],
      ['rise', -25, 3, 8, 0.09, 0.3], ['rise', -62, 15, 18, 0.09, 0.1], ['rays', -30, -20, 9, 0.05, 1.2], ['rays', 12, 57, 10, 0.06, 1.2],
    ],
    rifts: [[-14, 155, -6, 172, 1.6, 0.1], [16, -78, 35, -74, 1.6, 0.1]],
  },
  earth: {
    label: 'Earth', blurb: 'Home. Seven continents and one ocean, all joined up. Seed life to turn it green.',
    kind: 'mountains', height: 1, color: '#93895f', water: 0.71, pale: '#ffffff', stain: [1.95, 1.62, 1.2], rust: 0.8, marks: [],
  },
  moon: {
    label: 'Moon', blurb: 'The dark plains are old lava. People once took them for seas, and they still have the names.',
    kind: 'craters', height: 1, color: '#a39e96', water: 0, pale: '#e4e1da', stain: [0.56, 0.57, 0.6], rust: 0,
    marks: [
      ['basin', -53, -169, 36, -0.1, 0.16],
      ['basin', 33, -16, 18.5, -0.15, -0.55], ['basin', 28, 18, 11, -0.15, -0.5], ['basin', 9, 31, 13.5, -0.14, -0.62], ['basin', 17, 59, 8, -0.16, -0.55],
      ['basin', -8, 51, 11, -0.13, -0.42], ['basin', -15, 35, 5.8, -0.14, -0.4], ['basin', -21, -16, 11, -0.12, -0.42], ['basin', -24, -39, 7, -0.14, -0.55],
      ['basin', 19, -57, 20, -0.13, -0.6], ['basin', 1, -47, 14, -0.12, -0.5], ['basin', 43, -57, 12, -0.12, -0.45], ['basin', -9, -26, 9, -0.12, -0.42], ['basin', 12, 4, 4.5, -0.1, -0.35],
      ['basin', 57, -28, 7, -0.1, -0.35], ['basin', 59, -8, 6, -0.1, -0.35], ['basin', 57, 11, 6, -0.1, -0.35], ['basin', 55, 28, 6, -0.1, -0.3],
      ['basin', -19, -95, 6, -0.15, -0.35], ['basin', 27, 148, 5, -0.15, -0.5], ['basin', -2, 87, 6.5, -0.12, -0.3], ['basin', 13, 86, 6, -0.1, -0.25], ['patch', -39, 93, 11, -0.03, -0.2],
      ['rays', -43, -11, 44, 0.12, 1.55], ['rays', 9.6, -20, 15, 0.11, 1.5], ['rays', 8, -38, 10, 0.08, 1.5], ['rays', 23.7, -47.5, 7, 0.08, 1.7], ['rays', 36, 103, 22, 0.08, 1.5],
      ['rays', 16, 47, 7, 0.06, 1.5], ['rays', -9, 61, 7, 0.1, 1.2], ['rays', 4, 157, 9, 0.08, 1.4],
    ],
  },
  mars: {
    label: 'Mars', blurb: 'Find Olympus Mons, the tallest volcano there is, and a canyon as long as a continent.',
    kind: 'canyons', height: 1.1, color: '#bd6a3f', water: 0, pale: '#f3ece4', stain: [0.52, 0.47, 0.5], rust: 1,
    marks: [
      ['rise', 2, -108, 42, 0.1, 0.12], ['basin', 46, 117, 22, -0.13, 0.5], ['basin', -42.4, 70.5, 19, -0.27, 0.95], ['basin', -49.7, -43, 9, -0.2, 0.9], ['basin', 13, 88, 10, -0.15, 0.45],
      ['patch', 9, 69, 9, 0, -0.75], ['patch', 0, 66, 6, 0, -0.7], ['patch', -24, -42, 17, 0, -0.4], ['patch', -20, 128, 15, 0, -0.45], ['patch', -14, 102, 13, 0, -0.45], ['patch', -32, 160, 14, 0, -0.4],
      ['patch', -31, -155, 14, 0, -0.4], ['patch', -3, -4, 6, 0, -0.6], ['patch', -9, 16, 7, 0, -0.55], ['patch', -8, 32, 7, 0, -0.5], ['patch', 47, -30, 15, 0, -0.5], ['patch', -26, -88, 6, 0, -0.4], ['patch', 58, 100, 16, 0, -0.3],
      ['patch', 22, 22, 20, 0, 0.95], ['rise', 25, 147, 17, 0.1, 0.1],
      ['shield', 18.6, -134, 8, 0.46, 0.72], ['shield', -8.4, -120.5, 5.6, 0.32, 0.6], ['shield', 1.5, -113, 5, 0.3, 0.6], ['shield', 11.9, -104.5, 5.6, 0.34, 0.6], ['rise', 40, -110, 13, 0.1, 0.1], ['shield', 25, 147, 6, 0.32, 0.6],
    ],
    rifts: [[-7, -101, -7, -88, 1.7, 0.18], [-8, -89, -11, -68, 3.4, 0.3], [-5, -78, -6, -70, 2.4, 0.24], [-11, -69, -14, -56, 3, 0.3], [-14, -57, -12, -42, 2.6, 0.24], [-12, -42, 2, -33, 2.8, 0.15], [2, -33, 18, -36, 3.4, 0.08]],
  },
  io: {
    label: 'Io', blurb: 'A moon of Jupiter, yellow with sulphur. Nowhere has as many volcanoes as this.',
    kind: 'volcanoes', height: 0.8, color: '#e2b04c', water: 0, pale: '#f6f0d6', stain: [0.46, 0.2, 0.12], rust: 0.9,
    marks: [
      ['plume', -18.7, 104.7, 19, -0.1, -0.75], ['plume', -1.5, -153.9, 8, -0.08, 1.8], ['basin', 13, 51, 6, -0.16, -1.1], ['plume', 63, -123, 9, -0.1, -0.6],
      ['plume', -8, 35, 6, -0.08, 1.6], ['plume', -40, -80, 8, -0.08, -0.5], ['plume', 18, -160, 6, -0.08, 1.7], ['rise', -10, 78, 5, 0.2, 0.1], ['rise', 31, 5, 4, 0.2, 0.1],
    ],
  },
  europa: {
    label: 'Europa', blurb: 'A moon of Jupiter. Cracked ice, with a whole ocean hidden under it.',
    kind: 'natural', height: 0.7, color: '#d6cbb8', water: 0, pale: '#f4f3ee', stain: [0.58, 0.37, 0.26], rust: 0.55,
    marks: [['rays', -25.2, 89, 24, 0.05, 1.7], ['patch', 3, -76, 13, 0, -0.45], ['patch', -30, 178, 12, 0, -0.4], ['patch', 10, 85, 15, 0, -0.35], ['patch', 12, -140, 14, 0, -0.35], ['patch', 5, -10, 13, 0, -0.3]],
  },
  titan: {
    label: 'Titan', blurb: 'A moon of Saturn, with dunes like tar and lakes of liquid gas near its north pole.',
    kind: 'dunes', height: 0.9, color: '#c58d42', water: 0.05, sea: '#4a3016', pale: '#e8c48a', stain: [0.4, 0.31, 0.26], rust: 0.8,
    marks: [
      ['patch', -9, -165, 21, -0.02, -0.6], ['patch', -7, 104, 23, -0.02, -0.6], ['patch', 6, -38, 17, -0.02, -0.5], ['patch', -5, 38, 16, -0.02, -0.5], ['patch', 14, 68, 13, -0.02, -0.4],
      ['patch', -12, -100, 21, 0.05, 1.35], ['patch', -25, -5, 16, 0.02, 1.1],
      ['basin', 68, 50, 9, -0.31, 0.3], ['basin', 60, 42, 5, -0.31, 0.3], ['basin', 79, 112, 6, -0.32, 0.3], ['basin', 85, 21, 4, -0.32, 0.3], ['basin', 74, 75, 5, -0.31, 0.3], ['basin', -72, 177, 3.6, -0.3, 0.3],
    ],
  },
  pluto: {
    label: 'Pluto', blurb: 'Its heart is a plain of frozen nitrogen, as wide as a country.',
    kind: 'natural', height: 1, color: '#c3a382', water: 0, pale: '#f6e9d6', stain: [0.42, 0.26, 0.21], rust: 0.85,
    marks: [
      ['patch', -8, 62, 17, 0.02, -0.75], ['patch', -9, 88, 19, 0.02, -0.85], ['patch', -5, 114, 18, 0.02, -0.85], ['patch', -10, 137, 11, 0.02, -0.7], ['patch', -12, -120, 13, 0.02, -0.6], ['patch', -14, -80, 14, 0.02, -0.6], ['patch', -10, -40, 13, 0.02, -0.55], ['patch', -12, 10, 12, 0.02, -0.5],
      ['basin', 40, 142, 6, -0.08, 0.5], ['rays', 30, 100, 9, 0.06, 1.25],
    ],
  },
};
export const LIKENESSES = Object.keys(REAL) as Likeness[];

/** A direction from the middle of a world, in its own turning space. Its map reads the usual way round, with east to the right. */
export function placeOn(lat: number, east: number) {
  const [a, b] = [(lat * Math.PI) / 180, (east * Math.PI) / 180];
  return { x: Math.cos(a) * Math.cos(b), y: Math.sin(a), z: -Math.cos(a) * Math.sin(b) };
}

/**
 * What changes when a world takes after a real one. Whatever has been shaped by hand still lies on top, and a world
 * with somebody living on it keeps the sea they need.
 */
export function takeAfter(p: Planet, like: Likeness): Partial<Planet> {
  const { kind, height, color, water, sea } = REAL[like];
  const land = { ...p.land, kind, height, detail: 1, like };
  const keep = p.lifeSeeded && water < p.water;
  return { land, color, ...(!keep && { water, waterTarget: water, sea }) };
}
