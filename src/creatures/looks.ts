/** What they wear, which goes with the world they live on. */
import type { Creature, PlanetType } from '../types/planet';

export interface Look {
  back: string;
  belly: string;
  accent: string;
  foot: string;
  /** What glows on them at night, and in their eggs. */
  lantern: string;
  /** The light that comes up from the ground and down from the sky. */
  ground: string;
  sky: string;
}

const USUAL: Record<Creature, Look> = {
  grazer: { back: '#c07a45', belly: '#fbe9cf', accent: '#f58c96', foot: '#7a4a35', lantern: '#ffd27a', ground: '#6f8f4e', sky: '#8fb8ff' },
  whale: { back: '#1f4a78', belly: '#e6f0ee', accent: '#f59aa0', foot: '#000000', lantern: '#7fe6ff', ground: '#1f7fa0', sky: '#8fc0ff' },
  flyer: { back: '#e9cda8', belly: '#e6ddd2', accent: '#ff9d86', foot: '#d1506f', lantern: '#ffd27a', ground: '#6fa0a8', sky: '#a5c8ff' },
};

type Wardrobe = Partial<Record<Creature, Partial<Look>>>;
const LOCAL: Partial<Record<PlanetType, Wardrobe>> = {
  bloom: {
    grazer: { back: '#a8668f', belly: '#fff0ea', accent: '#ff86a4', foot: '#5b3357', lantern: '#ffc6ec', ground: '#d79aa8', sky: '#c6a6ff' },
    whale: { back: '#4a3f86', accent: '#ff9ab8', lantern: '#e0b0ff', ground: '#3f8fa8', sky: '#c6a6ff' },
    flyer: { back: '#fff1f4', accent: '#c79bf2', foot: '#7a4fc4', lantern: '#ffc6ec', ground: '#d0a0b4', sky: '#c6a6ff' },
  },
  aurora: {
    grazer: { back: '#5f8f86', belly: '#eafaf0', accent: '#b18cff', foot: '#2f4f55', lantern: '#8dffc4', ground: '#5c9a86', sky: '#9be8d0' },
    whale: { back: '#1d5a5c', belly: '#e4f6ee', accent: '#b18cff', lantern: '#8dffc4', ground: '#2a8f8a', sky: '#9be8d0' },
    flyer: { back: '#dff5e6', accent: '#7fd8b4', foot: '#7a5fd0', lantern: '#8dffc4', ground: '#6fb0a0', sky: '#9be8d0' },
  },
  lantern: {
    grazer: { back: '#33557f', belly: '#cfe6f5', accent: '#6fd0e8', foot: '#1d2f4e', lantern: '#ffc56a', ground: '#2f6a80', sky: '#7fa8ff' },
    whale: { back: '#152a5a', belly: '#c8dcf2', accent: '#6fd0e8', lantern: '#ffc56a', ground: '#184a90', sky: '#7fa8ff' },
    flyer: { back: '#bcd4f0', belly: '#d6e2f0', accent: '#5f9fe8', foot: '#ffb060', lantern: '#ffc56a', ground: '#4f7fa8', sky: '#7fa8ff' },
  },
  ice: {
    grazer: { back: '#b9c6d6', belly: '#ffffff', accent: '#f2a3b4', foot: '#5f7388', lantern: '#a8ecff', ground: '#9fb8c8', sky: '#b0d4ff' },
    flyer: { back: '#f4f8ff', accent: '#8fc4f2', foot: '#4f7fc8', lantern: '#a8ecff', ground: '#9fb8c8', sky: '#b0d4ff' },
  },
  rocky: {
    grazer: { back: '#a85a38', belly: '#f7dcc0', accent: '#ef8a78', foot: '#5f3526', ground: '#8f7a4e' },
    flyer: { back: '#f0c890', accent: '#f08a5a', foot: '#b0403a' },
  },
};
export const lookFor = (kind: Creature, type: PlanetType): Look => ({ ...USUAL[kind], ...LOCAL[type]?.[kind] });

/** Eggs show a little of who is inside. */
export const eggLook = (kind: Creature, type: PlanetType) => {
  const { back, belly, accent, foot, lantern } = lookFor(kind, type);
  return { grazer: { shell: belly, freckle: back, glow: lantern }, whale: { shell: '#5f9fc0', freckle: back, glow: lantern }, flyer: { shell: accent, freckle: foot, glow: lantern } }[kind];
};
