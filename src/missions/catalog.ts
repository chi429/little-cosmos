import { ringColors } from '../simulation/rings';
import { FIRST_LIGHT } from '../simulation/terraforming';
import type { Planet, PlanetType } from '../types/planet';
import { deepSky } from './deepSky';
import { fallenStar } from './fallenStar';
import { firstFootprints } from './firstFootprints';
import { firstLife } from './firstLife';
import { frozenFrontier } from './frozenFrontier';
import type { Gift, MissionDefinition, MissionProgress } from './missionEngine';
import { oceanOfLife } from './oceanOfLife';
import { redGiant } from './redGiant';
import { ringMaker } from './ringMaker';
import { stableSystem } from './stableSystem';
import { twoMoons } from './twoMoons';
import { vanishingStar } from './vanishingStar';

/** Playable missions, in order. Add a definition here and the engine and UI pick it up. */
export const MISSIONS: Record<string, MissionDefinition> = {
  [firstLife.id]: firstLife,
  [frozenFrontier.id]: frozenFrontier,
  [ringMaker.id]: ringMaker,
  [oceanOfLife.id]: oceanOfLife,
  [twoMoons.id]: twoMoons,
  [stableSystem.id]: stableSystem,
  [redGiant.id]: redGiant,
  [vanishingStar.id]: vanishingStar,
  [firstFootprints.id]: firstFootprints,
  [deepSky.id]: deepSky,
  [fallenStar.id]: fallenStar,
};

export const isAvailable = (m: MissionDefinition, completed: readonly string[]) =>
  !m.requires || completed.includes(m.requires);

/** The first mission the player can start and hasn't finished. */
export const nextMission = (completed: readonly string[]) =>
  Object.values(MISSIONS).find((m) => !completed.includes(m.id) && isAvailable(m, completed)) ?? null;

/** Title of the mission that unlocks a type of world. */
export const unlockedBy = (type: PlanetType) =>
  Object.values(MISSIONS).find((m) => m.rewards.unlocks.includes(type))?.title;

/** Whether a finished mission has given the player this. */
export const hasGift = (gift: Gift, completed: readonly string[]) =>
  completed.some((id) => MISSIONS[id]?.rewards.gift === gift);
/** Title of the mission that gives it. */
export const giftFrom = (gift: Gift) => Object.values(MISSIONS).find((m) => m.rewards.gift === gift)?.title;

/** Who this world is to be brought into time with, for as long as the mission that asks for it is being played. */
export const partnerWanted = (mode: string, { missionId, status }: MissionProgress, id: string) =>
  mode === 'discovery' && status === 'active' ? MISSIONS[missionId]?.steps.find((s) => s.about === id)?.partner : undefined;

export interface Achievement {
  id: string;
  title: string;
  description: string;
  /** Left out for something that has to be seen to happen. */
  test?: (planets: readonly Planet[]) => boolean;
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
    id: 'moonfall',
    title: 'Moonfall',
    description: 'Break a moon into rings.',
    // Pearl giants arrive with rings of this kind already made.
    test: (ps) => ps.some((p) => p.type !== 'pearl' && ringColors(p).length > 0),
  },
  {
    id: 'painted-rings',
    title: 'Painted rings',
    description: 'Make rings in four colours.',
    test: (ps) => ps.some((p) => ringColors(p).length >= 4),
  },
  {
    id: 'first-light',
    title: 'First light',
    description: 'Watch lights come on across a living world.',
    // Lantern worlds arrive with theirs already burning.
    test: (ps) => ps.some((p) => p.type !== 'lantern' && p.lights >= FIRST_LIGHT),
  },
  {
    id: 'hello-world',
    title: 'Hello, world',
    description: 'Be there when an egg opens.',
  },
  {
    id: 'whole-family',
    title: 'The whole family',
    description: 'Get everybody in one family to answer at once.',
  },
  {
    id: 'three-homes',
    title: 'Land, sea and sky',
    description: 'Have a herd, a pod and a flock at home on one world.',
    test: (ps) => ps.some((p) => new Set(p.nests?.filter((n) => n.stage === 'home').map((n) => n.kind)).size >= 3),
  },
  {
    id: 'every-stone',
    title: 'A world in your pocket',
    description: 'Find all 14 kinds of stone.',
  },
  {
    id: 'garden-pair',
    title: 'Not alone',
    description: 'Have two thriving worlds at once.',
    test: (ps) => ps.filter((p) => p.life >= 0.8).length >= 2,
  },
  {
    id: 'five-petals',
    title: 'Five petals',
    description: 'Let two worlds in step like Venus and Earth, 13 laps to 8, finish what they draw.',
  },
  {
    id: 'three-suns',
    title: 'Three suns',
    description: 'Give one system three stars.',
  },
  {
    id: 'star-ring',
    title: 'A ring for a star',
    description: 'Move a world so close to its star that nothing is left of it but dust.',
  },
  {
    id: 'dark-partner',
    title: 'Dancing with nobody',
    description: 'Have a star go round a black hole.',
  },
  {
    id: 'ring-of-light',
    title: 'A ring of light',
    description: 'See a world become part of the ring round a black hole.',
  },
  {
    id: 'full-sky',
    title: 'Full sky',
    description: 'Gather twelve worlds in one system.',
    test: (ps) => ps.length >= 12,
  },
];
