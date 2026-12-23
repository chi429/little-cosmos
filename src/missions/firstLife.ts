import { MIN_WATER_FOR_LIFE, isTemperate, surfaceTemperature } from '../simulation/habitability';
import { createNova } from '../simulation/planetFactory';
import { missionPlanet, type MissionDefinition } from './missionEngine';

const LIFE_GOAL = 0.8;

export const firstLife: MissionDefinition = {
  id: 'first-life',
  title: 'First Life',
  summary:
    'Somewhere near the star a barren world is waiting. Find it a gentler orbit, fill its seas, and see what grows.',
  teaser: 'Bring a barren world to life.',
  beginLabel: 'Begin mission',
  createWorlds: (warmth) => [createNova(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Create Nova',
      objective: 'Create a new rocky world called Nova.',
      hint: () => 'Nova will form close to the star: dry, scorched and empty.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Create Nova' },
    },
    {
      id: 'select',
      label: 'Meet your world',
      objective: 'Select Nova.',
      hint: () => 'Tap Nova in the scene, or pick it from the list of worlds.',
      isComplete: (ctx) => ctx.selectedId !== null && ctx.selectedId === ctx.progress.planetId,
      action: { kind: 'select-world', label: 'Show me Nova' },
      latch: true,
    },
    {
      id: 'orbit',
      label: 'Find the habitable zone',
      objective: 'Move Nova to an orbit between 0 and 45°C.',
      hint: (ctx) => {
        const nova = missionPlanet(ctx);
        if (!nova) return '';
        const t = surfaceTemperature(nova, ctx.warmth);
        if (t > 45) return `${Math.round(t)}°C is too hot. Drag orbital distance outwards.`;
        if (t < 0) return `${Math.round(t)}°C is too cold. Bring Nova back towards the star.`;
        return 'That feels right.';
      },
      isComplete: (ctx) => {
        const nova = missionPlanet(ctx);
        return !!nova && isTemperate(surfaceTemperature(nova, ctx.warmth));
      },
      highlight: 'distance',
    },
    {
      id: 'water',
      label: 'Add water',
      objective: 'Give Nova its first oceans.',
      hint: (ctx) => {
        const nova = missionPlanet(ctx);
        return nova && nova.waterTarget > 0
          ? 'Rain is falling. Basins are filling and clouds are gathering.'
          : 'The surface is mild enough now for water to stay liquid.';
      },
      progress: (ctx) => Math.min(1, (missionPlanet(ctx)?.water ?? 0) / MIN_WATER_FOR_LIFE),
      isComplete: (ctx) => (missionPlanet(ctx)?.water ?? 0) >= MIN_WATER_FOR_LIFE,
      action: { kind: 'add-water', label: 'Add water' },
      highlight: 'terraform',
    },
    {
      id: 'life',
      label: 'Seed life',
      objective: 'Seed life and let it spread.',
      hint: (ctx) =>
        missionPlanet(ctx)?.lifeSeeded
          ? 'Green is creeping inland from the shores. Keep the climate gentle.'
          : 'Oceans, air and warmth. Everything is ready for the first organisms.',
      progress: (ctx) => Math.min(1, (missionPlanet(ctx)?.life ?? 0) / LIFE_GOAL),
      isComplete: (ctx) => (missionPlanet(ctx)?.life ?? 0) >= LIFE_GOAL,
      action: { kind: 'seed-life', label: 'Seed life' },
      highlight: 'terraform',
    },
  ],
  rewards: { unlocks: ['bloom'], discovery: 'first-life' },
  completion: {
    title: 'Your world is alive.',
    body: 'Nova was dust when you found it. Now there are forests under its clouds.',
    after: 'Nova is thriving. Bloom worlds are yours to create.',
  },
};
