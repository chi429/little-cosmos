export type PlanetType =
  | 'rocky' | 'ocean' | 'gas' | 'ice'
  | 'dwarf' | 'hot-jupiter' | 'super-saturn' | 'ice-giant'
  | 'bloom' | 'aurora';

export interface MoonLook {
  /** Radius as a fraction of the world it circles. */
  size: number;
  color: string;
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
  color: string;
  /** 0 = airless, 1 = dense. */
  atmosphere: number;
  /** Density the air is thickening towards. Nothing happens unless it's above atmosphere. */
  airTarget: number;
  /** Current surface water coverage, 0–1. */
  water: number;
  /** Coverage the world is filling (or draining) towards. */
  waterTarget: number;
  rings: boolean;
  moons: number;
  /** Moons the player has restyled, oldest first; null keeps the natural look. */
  moonLooks: (MoonLook | null)[];
  /** Spread of living things, 0–1. */
  life: number;
  lifeSeeded: boolean;
  /** How settled the climate is, 0–1. Builds while conditions stay suitable. */
  stability: number;
  /** Drives procedural terrain, natural axial tilt and orbit orientation. */
  seed: number;
  /** Mean anomaly in radians. */
  phase: number;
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
