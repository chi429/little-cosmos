export type PlanetType =
  | 'rocky' | 'ocean' | 'gas' | 'ice'
  | 'dwarf' | 'hot-jupiter' | 'super-saturn' | 'ice-giant'
  | 'bloom' | 'aurora' | 'pearl' | 'lantern' | 'crystal' | 'reef';

/** What a world plays on as it goes round. */
export type Voice = 'wood' | 'bell' | 'harp' | 'glass' | 'horn' | 'crystal';

export interface MoonLook {
  /** Radius as a fraction of the world it circles. */
  size: number;
  color: string;
  /** Given by the player. Without one it goes by its place in line. */
  name?: string;
}

/** A stretch of a world's rings, left by one broken moon. */
export interface RingBand {
  /** null is the pale ice a world's own rings are made of. */
  color: string | null;
  /** Radius of the moon it came from, as a fraction of the world's; bigger moons leave more. */
  size: number;
  /** What the moons that went into it were called, if they had names. */
  names?: string[];
}

export type LandKind = 'natural' | 'mountains' | 'canyons' | 'craters' | 'volcanoes' | 'dunes' | 'islands';

/** Real worlds whose land another can take after; see likeness.ts. */
export type Likeness = 'mercury' | 'venus' | 'earth' | 'moon' | 'mars' | 'io' | 'europa' | 'titan' | 'pluto';

export type SculptTool = 'mountain' | 'volcano' | 'crater' | 'dig' | 'smooth';

/** One touch of a sculpting tool, or everywhere it went in one go. */
export interface Stroke {
  tool: SculptTool;
  /** How far it reaches, in radians round the world. */
  size: number;
  /** Where it went, as directions from the world's centre in its own turning space: x, y, z, x, y, z… */
  path: readonly number[];
}

/** The lie of the land on a solid world. */
export interface Landscape {
  kind: LandKind;
  /** The real world it is laid out like, if it is. Its kind is then the one that comes nearest. */
  like?: Likeness;
  /** 0 = flat, 1 = as it formed, 2 = towering. */
  height: number;
  /** How finely the land is broken up: below 1 is broader, above 1 is busier. */
  detail: number;
  /** How many times the player has asked for a new arrangement. */
  shuffle: number;
  /** What the player has shaped by hand, oldest first. It lies on top, whatever the rest of the land does. */
  shaped?: readonly Stroke[];
}

/** Real giants whose clouds another can take after; see giants.ts. */
export type GiantLike = 'jupiter' | 'saturn' | 'uranus' | 'neptune' | 'blue-glass' | 'coal';

/** What is above a world. Anything left out is as it would be by itself; see skies.ts. */
export interface Skies {
  /** How much of it is under floating clouds, 0–1. */
  clouds?: number;
  /** How brightly auroras shine round its magnetic poles, 0–1. */
  aurora?: number;
  /** How strong its magnetic field is: 0 = none, 1 = like Jupiter's. */
  field?: number;
  /** The player would like to see that field, which nobody can by themselves. */
  lines?: boolean;
}

/** How the clouds of a giant are laid out. 1 is as it formed, for all four of its measures. */
export interface Clouds {
  /** How many stripes go round it: below 1 there are fewer, and broader; above 1 more, and narrower. */
  stripes: number;
  /** How far its dark stripes stand out from its light ones. At 0 they can't be told apart. */
  contrast: number;
  /** How far the wind has stirred one stripe into the next. At 0 they are as straight as if they had been ruled. */
  swirl: number;
  /** How stormy it is. At 0 there is not one storm on it, and the greatest of them is the last to go. */
  storms: number;
  /** Colours the player gave its dark stripes and its storms. Left out while they take after the rest of it. */
  belts?: string;
  spots?: string;
  /** How many times the player has asked for a new arrangement. */
  shuffle: number;
  /** The real giant they are laid out like, until they are shuffled. */
  like?: GiantLike;
}

/** Herds on land, whales in the sea and flocks in the sky; and those who only live on one sort of world. */
export type Creature = 'grazer' | 'whale' | 'flyer' | 'ray' | 'petal' | 'firefly' | 'beetle' | 'skywhale';

/** What a world was like on the day an egg was laid there; see nature.ts. */
export interface Upbringing {
  /** The world's radius, which says how hard it pulls. */
  size: number;
  /** In °C. */
  warm: number;
  air: number;
  water: number;
  /** The light of its star, from a dim red (-1) to a fierce blue (1). */
  light: number;
}

/** An egg, and the family it belongs to. */
export interface Nest {
  kind: Creature;
  /** Where it was laid, as a direction from the world's centre in its own turning space. */
  place: readonly [number, number, number];
  /** Still an egg, out and on its way to its family, or home with them. */
  stage: 'egg' | 'out' | 'home';
  /** What the family has grown up to suit. Those from before anybody kept note of it are as plain as can be. */
  raised?: Upbringing;
}

export interface Planet {
  id: string;
  name: string;
  type: PlanetType;
  /** Scene-scale radius; 1 is a mid-sized world. */
  radius: number;
  /** Semi-major axis in (stylised) astronomical units. */
  distance: number;
  eccentricity: number;
  /** Multiplier on the Kepler-derived orbital speed. */
  orbitSpeed: number;
  /** Radians of spin per simulation second. */
  rotationSpeed: number;
  /** Axial tilt in degrees, chosen by the player; null keeps the natural one. */
  tilt: number | null;
  /** How far the poles are pressed in, as a share of the radius. 0 is a perfect ball. */
  flattening: number;
  color: string;
  /** Kept, but unseen, while the world is a giant. */
  land: Landscape;
  /** How the player has arranged its clouds, for a giant. Left out while they are as they formed. */
  clouds?: Clouds;
  /** What the player has done with its clouds, its auroras and its magnetic field. Left out while they are all natural. */
  sky?: Skies;
  /** 0 = airless, 1 = dense. Near the very top it is hazy as well, and hides what is under it; see haze.ts. */
  atmosphere: number;
  /** Density the air is thickening towards. Nothing happens unless it's above atmosphere. */
  airTarget: number;
  /** Current surface water coverage, 0–1. */
  water: number;
  /** Coverage the world is filling (or draining) towards. */
  waterTarget: number;
  /** A colour the player gave its water. Left out while it is the colour that water is. */
  sea?: string;
  rings: boolean;
  /** What the rings are made of, from the inside out. Empty for rings a world formed by itself. */
  ringBands: RingBand[];
  moons: number;
  /** Moons the player has restyled, oldest first; null keeps the natural look. */
  moonLooks: (MoonLook | null)[];
  /** Instrument the player gave it; null keeps the one its kind plays. */
  voice: Voice | null;
  /** The eight notes of a lap, in steps from its home note, if the player drew them; null keeps the tune it formed with. */
  tune: number[] | null;
  /** Spread of living things, 0–1. */
  life: number;
  lifeSeeded: boolean;
  /** How far lights have spread across its night side, 0–1. They begin once life has settled. */
  lights: number;
  /** Who lives here. Left out until the first eggs are laid, as those come by themselves only once. */
  nests?: readonly Nest[];
  /** The player would rather have it to themselves: whoever lives here stays out of sight until they are asked back. */
  quiet?: boolean;
  /** It had a sea once that has gone, and left its salt behind. */
  flooded?: boolean;
  /** How settled the climate is, 0–1. Builds while conditions stay suitable. */
  stability: number;
  /** Drives procedural terrain, natural axial tilt and orbit orientation. */
  seed: number;
  /** Mean anomaly in radians. */
  phase: number;
}

/** What a star has pulled out of a world that came too close. */
export interface Dust {
  /** The world, as it was while it was whole. */
  world: Planet;
  /** How much of it the star has, 0–1. At 1 there is no world left. */
  taken: number;
}

export interface AsteroidBelt {
  id: string;
  name: string;
  /** Middle of the belt, in the same units as a planet's distance. */
  distance: number;
  /** How wide the belt is, as a share of its distance. */
  width: number;
  /** 0 = a few strays, 1 = crowded. */
  density: number;
  color: string;
  /** Drives where each rock sits. */
  seed: number;
}

export type EnvironmentState =
  | 'too-hot'
  | 'too-cold'
  | 'barren'
  | 'frozen'
  | 'potentially-habitable'
  | 'habitable'
  | 'life-detected'
  | 'thriving';

export type GameMode = 'free' | 'discovery';
