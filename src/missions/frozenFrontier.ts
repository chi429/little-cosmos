import { LIFE_MIN_C, isTemperate, surfaceTemperature } from '../simulation/habitability';
import { createEira } from '../simulation/planetFactory';
import { AIR_TARGET, canSeedLife, canThickenAir } from '../simulation/terraforming';
import { formatSpan } from '../utils/math';
import { missionPlanet, type MissionContext, type MissionDefinition } from './missionEngine';

/**
 * Just past the warm zone, in AU, around a yellow star. Too cold for a thin
 * sky, but close enough that thick air alone can bring it above freezing.
 */
export const FRONTIER = [1.45, 1.65] as const;
const frontier = ({ warmth }: Pick<MissionContext, 'warmth'>) => [FRONTIER[0] * warmth, FRONTIER[1] * warmth] as const;
const ROUND_ORBIT = 0.1;
const LIFE_GOAL = 0.8;

export const frozenFrontier: MissionDefinition = {
  id: 'frozen-frontier',
  title: 'The Frozen Frontier',
  summary: 'Past the warm orbits, an ocean sleeps under ice. Wake it without bringing it in from the cold.',
  teaser: 'Wake an ocean under the ice.',
  beginLabel: 'Begin mission',
  requires: 'first-life',
  createWorlds: (warmth) => [createEira(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Find Eira',
      objective: 'Discover an ice world called Eira.',
      hint: () => 'Past the warm orbits, an ocean sleeps under ice.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Eira' },
    },
    {
      id: 'select',
      label: 'Meet your world',
      objective: 'Select Eira.',
      hint: () => 'Tap Eira in the scene, or pick it from the list of worlds.',
      isComplete: (ctx) => ctx.selectedId !== null && ctx.selectedId === ctx.progress.planetId,
      action: { kind: 'select-world', label: 'Show me Eira' },
      latch: true,
    },
    {
      id: 'orbit',
      label: 'Reach the frontier',
      objective: (ctx) => `Move Eira to between ${formatSpan(...frontier(ctx)).replace(' to ', ' and ')}.`,
      hint: (ctx) => {
        const d = missionPlanet(ctx)?.distance ?? 0;
        const [near, far] = frontier(ctx);
        if (d > far) return 'Too far out for any warmth to last. Drag orbital distance inwards.';
        if (d < near) return 'Too close. The frontier lies just outside the warm zone.';
        return 'Right on the edge.';
      },
      isComplete: (ctx) => {
        const d = missionPlanet(ctx)?.distance ?? 0;
        const [near, far] = frontier(ctx);
        return d >= near && d <= far;
      },
      highlight: 'distance',
      target: frontier,
    },
    {
      id: 'round',
      label: 'Steady the seasons',
      objective: 'Round out Eira’s orbit.',
      hint: () => 'A stretched orbit means long, deep winters. Bring eccentricity below 0.10.',
      isComplete: (ctx) => (missionPlanet(ctx)?.eccentricity ?? 1) <= ROUND_ORBIT,
      highlight: 'eccentricity',
      target: () => [0, ROUND_ORBIT],
    },
    {
      id: 'thaw',
      label: 'Thaw the ice',
      objective: 'Warm Eira above 0°C.',
      hint: (ctx) => {
        const eira = missionPlanet(ctx);
        if (!eira) return '';
        if (eira.airTarget > eira.atmosphere) return `${Math.round(surfaceTemperature(eira, ctx.warmth))}°C and rising. The ice is starting to crack.`;
        const air = canThickenAir(eira, ctx.warmth);
        return air.ok ? 'Thicker air holds in warmth, like a blanket.' : air.reason;
      },
      progress: (ctx) => {
        const eira = missionPlanet(ctx);
        if (!eira || eira.airTarget <= eira.atmosphere) return 0;
        // Measured against the air it would take at this distance.
        const cold = surfaceTemperature({ ...eira, atmosphere: 0 }, ctx.warmth);
        const full = surfaceTemperature({ ...eira, atmosphere: AIR_TARGET }, ctx.warmth);
        return Math.min(1, eira.atmosphere / (((LIFE_MIN_C - cold) / (full - cold)) * AIR_TARGET));
      },
      isComplete: (ctx) => {
        const eira = missionPlanet(ctx);
        return !!eira && isTemperate(surfaceTemperature(eira, ctx.warmth));
      },
      action: { kind: 'thicken-air', label: 'Thicken air' },
      highlight: 'terraform',
    },
    {
      id: 'life',
      label: 'Seed life',
      objective: 'Seed life and let it spread.',
      hint: (ctx) => {
        const eira = missionPlanet(ctx);
        if (!eira) return '';
        if (eira.lifeSeeded) return 'Life is following the meltwater. Watch the poles as it spreads.';
        const life = canSeedLife(eira, ctx.warmth);
        return life.ok ? 'Open water at last. Something could live here.' : life.reason;
      },
      progress: (ctx) => Math.min(1, (missionPlanet(ctx)?.life ?? 0) / LIFE_GOAL),
      isComplete: (ctx) => (missionPlanet(ctx)?.life ?? 0) >= LIFE_GOAL,
      action: { kind: 'seed-life', label: 'Seed life' },
      highlight: 'terraform',
    },
  ],
  rewards: { unlocks: ['aurora'], discovery: 'frozen-frontier' },
  completion: {
    title: 'The frontier is awake.',
    body: 'Eira was silent ice when you found it. Now its sky dances over open water.',
    after: 'Eira is awake. Aurora worlds are yours to create.',
  },
};
