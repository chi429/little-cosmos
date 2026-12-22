import type { Planet } from '../types/planet';
import { firstLife } from './firstLife';
import type { MissionDefinition } from './missionEngine';

/** Playable missions. Add a definition here and the engine and UI pick it up. */
export const MISSIONS: Record<string, MissionDefinition> = { [firstLife.id]: firstLife };

export const UPCOMING_MISSIONS = [
  'The Frozen Frontier',
  'A World with Two Moons',
  'The Ring Maker',
  'Ocean of Life',
  'A Stable Solar System',
  'The Red Giant',
] as const;

export interface Achievement {
  id: string;
  title: string;
  description: string;
  test: (planets: readonly Planet[]) => boolean;
}

const STARTERS = new Set(['ember', 'maris', 'solace', 'lumi']);

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'world-maker',
    title: 'World maker',
    description: 'Create a world of your own.',
    test: (ps) => ps.some((p) => !STARTERS.has(p.id)),
  },
  {
    id: 'moonrise',
    title: 'Moonrise',
    description: 'Give one world three moons.',
    test: (ps) => ps.some((p) => p.moons === 3),
  },
  {
    id: 'garden-pair',
    title: 'Not alone',
    description: 'Have two thriving worlds at once.',
    test: (ps) => ps.filter((p) => p.life >= 0.8).length >= 2,
  },
  {
    id: 'full-sky',
    title: 'Full sky',
    description: 'Fill the system with twelve worlds.',
    test: (ps) => ps.length >= 12,
  },
];
