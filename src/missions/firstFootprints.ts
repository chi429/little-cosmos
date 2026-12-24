import { EGG_WARM_C, hatchingRange } from '../simulation/creatures';
import { surfaceTemperature } from '../simulation/habitability';
import { createTansy } from '../simulation/planetFactory';
import { clamp } from '../utils/math';
import { missionPlanet, type MissionContext, type MissionDefinition } from './missionEngine';

export const FIRST_FOOTPRINTS = 'first-footprints';

const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);
const name = (ctx: MissionContext) => missionPlanet(ctx)?.name ?? 'Tansy';
const degrees = (ctx: MissionContext) => { const p = missionPlanet(ctx); return p ? surfaceTemperature(p, ctx.warmth) : 0; };
const isWarmEnough = (ctx: MissionContext) => { const t = degrees(ctx); return t >= EGG_WARM_C && t <= 38; };

export const firstFootprints: MissionDefinition = {
  id: FIRST_FOOTPRINTS,
  title: 'First Footprints',
  summary: 'Tansy is green from shore to shore, and there isn’t a sound on it. Go down and find out who is asleep.',
  teaser: 'Find out who is asleep on Tansy.',
  beginLabel: 'Begin mission',
  requires: 'red-giant',
  createWorlds: (warmth) => [createTansy(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Find Tansy',
      objective: 'Find a green and silent world called Tansy.',
      hint: () => 'Everything grows there, but nobody has ever answered.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Tansy' },
      timeless: true,
    },
    {
      id: 'down',
      label: 'Go down to it',
      objective: (ctx) => `Go down to ${name(ctx)}.`,
      hint: () => 'You can stand on worlds now, and walk right round them.',
      isComplete: (ctx) => did(ctx, 'down'),
      action: { kind: 'go-down', label: 'Go down' },
      timeless: true,
      latch: true,
    },
    {
      id: 'warm',
      label: 'Warm the egg',
      objective: (ctx) => `An egg! It’s ${Math.round(degrees(ctx))}° here. Bring ${name(ctx)} closer to the star.`,
      hint: (ctx) => (degrees(ctx) > 38 ? 'That is a little too hot for an egg. Ease it back out.' : 'Everybody is asleep in the cold. Slide its distance to the gold mark.'),
      isComplete: (ctx) => isWarmEnough(ctx) || did(ctx, 'hatched'),
      progress: (ctx) => clamp((degrees(ctx) - 2) / (EGG_WARM_C - 2), 0, 1),
      highlight: 'distance',
      target: (ctx) => hatchingRange(missionPlanet(ctx)?.atmosphere ?? 0.45, ctx.warmth),
      timeless: true,
    },
    {
      id: 'hatch',
      label: 'See who is in there',
      objective: 'It’s warm enough. Tap the egg, and tap it again.',
      hint: () => 'The first tap wakes them up. The second lets them know that you mean it.',
      isComplete: (ctx) => did(ctx, 'hatched'),
      action: { kind: 'tap-egg', label: 'Tap the egg' },
      timeless: true,
      latch: true,
    },
    {
      id: 'hello',
      label: 'Say hello',
      objective: 'Somebody is here! Tap them to say hello.',
      hint: () => 'They have never met anybody before.',
      isComplete: (ctx) => did(ctx, 'hello') || did(ctx, 'home'),
      action: { kind: 'say-hello', label: 'Say hello' },
      timeless: true,
      latch: true,
    },
    {
      id: 'home',
      label: 'Follow it home',
      objective: 'It knows where its herd is sleeping. Follow it home.',
      hint: () => 'It waits for you if you fall behind.',
      isComplete: (ctx) => did(ctx, 'home'),
      action: { kind: 'follow-home', label: 'Follow' },
      timeless: true,
      latch: true,
    },
  ],
  rewards: { unlocks: [], gift: 'eggs', discovery: FIRST_FOOTPRINTS },
  completion: {
    title: 'They’re all awake.',
    body: 'One little egg, and a whole herd was waiting for it. Tansy will never be quiet again.',
    after: 'The egg basket is yours. Go down to any living world and put an egg on land or in the sea.',
  },
  // It ends down among them, and the view stays there.
  wide: true,
};
