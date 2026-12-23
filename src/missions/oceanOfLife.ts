import { createNaia } from '../simulation/planetFactory';
import { FIRST_LIGHT, canSeedLife } from '../simulation/terraforming';
import { missionPlanet, type MissionContext, type MissionDefinition } from './missionEngine';

/** Deep enough that only islands are left, but not so deep that they go too. */
export const ISLAND_SEA = [0.8, 0.94] as const;
/** Seconds life takes to settle, and then the first light, for one progress bar across both. */
const SETTLING = 38;
const KINDLING = 7.5;

const water = (ctx: MissionContext) => missionPlanet(ctx)?.water ?? 0;

export const oceanOfLife: MissionDefinition = {
  id: 'ocean-of-life',
  title: 'Ocean of Life',
  summary: 'Naia is a mild, shallow water world with nobody home. Raise its sea, bring it to life, and stay until night falls.',
  teaser: 'Light up the night.',
  beginLabel: 'Begin mission',
  requires: 'ring-maker',
  createWorlds: (warmth) => [createNaia(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Find Naia',
      objective: 'Discover a water world called Naia.',
      hint: () => 'In the warm orbits, shallow seas lie waiting.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Naia' },
    },
    {
      id: 'select',
      label: 'Meet your world',
      objective: 'Select Naia.',
      hint: () => 'Tap Naia in the scene, or pick it from the list of worlds.',
      isComplete: (ctx) => ctx.selectedId !== null && ctx.selectedId === ctx.progress.planetId,
      action: { kind: 'select-world', label: 'Show me Naia' },
      latch: true,
    },
    {
      id: 'sea',
      label: 'Raise the sea',
      objective: 'Raise the sea until only islands are left.',
      hint: (ctx) =>
        water(ctx) > ISLAND_SEA[1] ? 'A little too deep. Leave some islands above the waves.' : 'Drag Water to the right and watch the coast move inland.',
      isComplete: (ctx) => water(ctx) >= ISLAND_SEA[0] && water(ctx) <= ISLAND_SEA[1],
      highlight: 'water',
      target: () => ISLAND_SEA,
      timeless: true,
    },
    {
      id: 'life',
      label: 'Seed life',
      objective: 'Seed life in the sea.',
      hint: (ctx) => {
        const naia = missionPlanet(ctx);
        if (!naia) return '';
        const life = canSeedLife(naia, ctx.warmth);
        return life.ok ? 'Warm water, steady air and islands to rest on.' : life.reason;
      },
      isComplete: (ctx) => missionPlanet(ctx)?.lifeSeeded ?? false,
      action: { kind: 'seed-life', label: 'Seed life' },
      highlight: 'terraform',
      timeless: true,
    },
    {
      id: 'light',
      label: 'Wait for the first light',
      objective: 'Wait for the first light.',
      hint: (ctx) =>
        (missionPlanet(ctx)?.life ?? 0) >= 1
          ? 'Life has settled. Something is stirring on the dark side.'
          : 'Life is spreading from island to island. You can speed up time.',
      progress: (ctx) => {
        const naia = missionPlanet(ctx);
        return naia ? (naia.life * SETTLING + Math.min(1, naia.lights / FIRST_LIGHT) * KINDLING) / (SETTLING + KINDLING) : 0;
      },
      isComplete: (ctx) => (missionPlanet(ctx)?.lights ?? 0) >= FIRST_LIGHT,
    },
    {
      id: 'glow',
      label: 'Draw on the sea',
      objective: 'Draw on the glowing sea.',
      hint: () => 'Move slowly over the dark water. Tiny sea creatures light up wherever you touch.',
      isComplete: (ctx) => ctx.progress.flags.includes('drew'),
      action: { kind: 'show-night', label: 'Show the night side' },
      timeless: true,
    },
  ],
  rewards: { unlocks: ['lantern'], discovery: 'ocean-of-life' },
  completion: {
    title: 'Somebody left a light on.',
    body: 'Naia was an empty sea when you found it. Now its islands shine in the dark, and the water shines back.',
    after: 'Naia is alight. Lantern worlds are yours to create, and every living world will light up in time.',
  },
};
