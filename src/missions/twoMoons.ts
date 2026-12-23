import { createMira } from '../simulation/planetFactory';
import type { Planet } from '../types/planet';
import { missionPlanet, type MissionContext, type MissionDefinition, type MissionProgress } from './missionEngine';

/**
 * The world whose moons a player has been asked to line up, while they are
 * with it. Everything else gives way: no panel in front, and slower time.
 */
export function liningUp(
  { mode, selectedId, planets }: { mode: string; selectedId: string | null; planets: readonly Planet[] },
  { missionId, status, planetId }: MissionProgress,
): string | null {
  if (mode !== 'discovery' || missionId !== 'two-moons' || status !== 'active' || !selectedId || planetId !== selectedId) return null;
  return (planets.find((p) => p.id === selectedId)?.moons ?? 0) >= 2 ? selectedId : null;
}

const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);

export const twoMoons: MissionDefinition = {
  id: 'two-moons',
  title: 'A World with Two Moons',
  summary: 'Mira is a pale desert world with a single moon. Give it another, line them both up with the star, and catch two shadows at once.',
  teaser: 'Catch two shadows at once.',
  beginLabel: 'Begin mission',
  requires: 'ocean-of-life',
  createWorlds: (warmth) => [createMira(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Find Mira',
      objective: 'Discover a desert world called Mira.',
      hint: () => 'Past the warm orbits, pale sand lies waiting for some shade.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Mira' },
    },
    {
      id: 'select',
      label: 'Meet your world',
      objective: 'Select Mira.',
      hint: () => 'Tap Mira in the scene, or pick it from the list of worlds.',
      isComplete: (ctx) => ctx.selectedId !== null && ctx.selectedId === ctx.progress.planetId,
      action: { kind: 'select-world', label: 'Show me Mira' },
      latch: true,
    },
    {
      id: 'moon',
      label: 'Add a second moon',
      objective: 'Give Mira a second moon.',
      hint: (ctx) => (missionPlanet(ctx)?.moons ? 'One moon is company. Two can put on a show.' : 'Mira has no moons left. It needs two.'),
      isComplete: (ctx) => (missionPlanet(ctx)?.moons ?? 0) >= 2,
      action: { kind: 'add-moon', label: 'Add a moon' },
      highlight: 'moons',
      timeless: true,
    },
    {
      id: 'line-up',
      label: 'Line them up',
      objective: 'Drag both moons into the sunbeam.',
      hint: () => 'Each one drops a shadow, and stays where you leave it.',
      isComplete: (ctx) => did(ctx, 'lined-up'),
      action: { kind: 'cast-shadow', label: 'Show me how' },
      timeless: true,
    },
    {
      id: 'picture',
      label: 'Take a picture',
      objective: 'Take a picture of both shadows.',
      hint: () => 'If a shadow has slipped off Mira, drag its moon back into the beam first.',
      isComplete: (ctx) => did(ctx, 'pictured'),
      action: { kind: 'open-camera', label: 'Open the camera' },
      timeless: true,
    },
  ],
  rewards: { unlocks: [], gift: 'comets', discovery: 'two-moons' },
  completion: {
    title: 'One for the album.',
    body: 'Mira had bare sand and one small moon. Now two shadows cross it together, and you caught them both.',
    after: 'Mira’s picture is in your album. You can send comets of your own across the sky, from the Add button.',
  },
};
