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
  ray: { back: '#123f6b', belly: '#e9f6ff', accent: '#5fd8ff', foot: '#bff6ff', lantern: '#7ff2ff', ground: '#2a8fb0', sky: '#a8d8ff' },
  petal: { back: '#ffa3c6', belly: '#fff3ea', accent: '#ff5f97', foot: '#a81e62', lantern: '#ffd45e', ground: '#d79aa8', sky: '#c6a6ff' },
  firefly: { back: '#4a3a5e', belly: '#ffe7a0', accent: '#ff9f86', foot: '#251c33', lantern: '#ffc23f', ground: '#2f6a80', sky: '#7fa8ff' },
  beetle: { back: '#a98cf0', belly: '#f6f0ff', accent: '#ff9ec2', foot: '#5b41a8', lantern: '#ffffff', ground: '#8f7ad8', sky: '#dccfff' },
  skywhale: { back: '#4a2a4e', belly: '#ffe6d0', accent: '#ff9270', foot: '#8a5a3a', lantern: '#ffd88a', ground: '#d8a878', sky: '#ffdcc0' },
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
  reef: {
    grazer: { back: '#e0935c', belly: '#fff2da', accent: '#ff8576', foot: '#8a5238', ground: '#cdbf86', sky: '#8fdcff' },
    whale: { back: '#0f6a88', belly: '#effaf2', accent: '#ff9a8a', lantern: '#7dffe0', ground: '#25b7ae', sky: '#8fdcff' },
    flyer: { back: '#fff0cf', accent: '#ff9a62', foot: '#e8475e', ground: '#4fc0b8', sky: '#8fdcff' },
    ray: { back: '#1a63d6', belly: '#fff6e6', accent: '#ff7a9c', foot: '#ffc93c', lantern: '#7dffe0', ground: '#25b7ae', sky: '#8fdcff' },
  },
  'hot-jupiter': { skywhale: { back: '#5a1f22', belly: '#ffb673', accent: '#ff7d3e', lantern: '#ffb13b', ground: '#c4502e', sky: '#ffb488' } },
  'super-saturn': { skywhale: { back: '#7d5030', belly: '#fff4d8', accent: '#ffc67e', lantern: '#ffe59c', ground: '#dcb684', sky: '#ffeccb' } },
  'ice-giant': { skywhale: { back: '#143f8c', belly: '#e2f7ff', accent: '#8cd2ff', lantern: '#9df6ff', ground: '#62aee6', sky: '#c4eaff' } },
  pearl: { skywhale: { back: '#8a6fb4', belly: '#fff8fc', accent: '#f6a8c8', lantern: '#ffd8f4', ground: '#e2d0e2', sky: '#f3e0ff' } },
  rocky: {
    grazer: { back: '#a85a38', belly: '#f7dcc0', accent: '#ef8a78', foot: '#5f3526', ground: '#8f7a4e' },
    flyer: { back: '#f0c890', accent: '#f08a5a', foot: '#b0403a' },
  },
};
/** One colour with some of another in it, the way paint mixes on a screen. */
const mixed = (a: string, b: string, much: number) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - much) + parseInt(b.slice(i, i + 2), 16) * much).toString(16).padStart(2, '0')).join('')}`;
/** Beetles are made of the crystal they live on, and sky whales hide among clouds of their own colour. */
export function lookFor(kind: Creature, type: PlanetType, color?: string): Look {
  const look = { ...USUAL[kind], ...LOCAL[type]?.[kind] };
  if (color && kind === 'beetle') return { ...look, back: color, ground: color, belly: mixed(color, '#ffffff', 0.8), foot: mixed(color, '#1a1030', 0.5), sky: mixed(color, '#ffffff', 0.6) };
  if (color && kind === 'skywhale') return { ...look, back: mixed(look.back, color, 0.12), ground: mixed(look.ground, color, 0.5) };
  return look;
}

/** Eggs show a little of who is inside. */
export const eggLook = (kind: Creature, type: PlanetType, color?: string): { shell: string; freckle: string; glow: string } => {
  const { back, belly, accent, foot, lantern } = lookFor(kind, type, color);
  const shells: Record<Creature, readonly [string, string]> = {
    grazer: [belly, back], whale: ['#5f9fc0', back], flyer: [accent, foot], ray: ['#7fd6e6', back], petal: ['#ffe2ea', accent],
    firefly: ['#4b3d68', belly], beetle: [back, belly], skywhale: [belly, back],
  };
  const [shell, freckle] = shells[kind];
  return { shell, freckle, glow: lantern };
};
