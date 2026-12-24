import { FALL, RIM, WATCH } from '../simulation/falling';
import { hasGround, createCinder } from '../simulation/planetFactory';
import { towards, type Point } from '../utils/sphere';
import { missionPlanet, type MissionContext, type MissionDefinition, type MissionProgress } from './missionEngine';

export const FALLEN_STAR = 'fallen-star';

const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);
const name = (ctx: MissionContext) => missionPlanet(ctx)?.name ?? 'Cinder';
/** Something to stand on is all that this needs, and a player can take even that away. */
const solid = (ctx: MissionContext, hint: string) => { const p = missionPlanet(ctx); return !p || hasGround(p.type) ? hint : `${p.name} has nothing to land on now. Make it a Rocky world again.`; };

/** Whether this world is where The Fallen Star is being played, and what the star has done by now. */
export const starStory = ({ missionId, status, planetId, flags }: MissionProgress, id: string | null) =>
  missionId === FALLEN_STAR && status === 'active' && !!id && planetId === id
    ? { fallen: flags.includes('fallen'), found: flags.includes('found'), known: flags.includes('known'), kept: flags.includes('kept') } : null;
/** Where the story wants whoever comes down to be standing. */
export function standFor(progress: MissionProgress, id: string): { at: Point; facing: Point } | null {
  const s = starStory(progress, id);
  if (!s || s.kept) return null;
  const at = s.found ? RIM : WATCH;
  return { at, facing: towards(at, FALL) };
}

export const fallenStar: MissionDefinition = {
  id: FALLEN_STAR,
  title: 'The Fallen Star',
  summary: 'Cinder is bare and grey, and nobody ever goes there. But something is on its way to it tonight.',
  teaser: 'Find what fell out of the sky.',
  beginLabel: 'Begin mission',
  requires: 'deep-sky',
  createWorlds: (warmth, planets) => [createCinder(warmth, planets)],
  steps: [
    {
      id: 'create',
      label: 'Find Cinder',
      objective: 'Find a bare little world called Cinder.',
      hint: () => 'No sea, no trees and nobody home. Nobody has ever had a reason to go.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Cinder' },
      timeless: true,
    },
    {
      id: 'down',
      label: 'Go down after dark',
      objective: (ctx) => `Go down to ${name(ctx)} in the dark.`,
      hint: (ctx) => solid(ctx, 'It’s only rock and dust, but you can see every star there is.'),
      isComplete: (ctx) => did(ctx, 'down'),
      action: { kind: 'go-down', label: 'Go down' },
      timeless: true,
      latch: true,
    },
    {
      id: 'watch',
      label: 'Watch the sky',
      objective: 'Look up. Something is coming.',
      hint: (ctx) => solid(ctx, 'Most shooting stars burn up in the air. There’s hardly any here to stop one.'),
      isComplete: (ctx) => did(ctx, 'fallen'),
      action: { kind: 'watch-sky', label: 'Look up' },
      timeless: true,
      latch: true,
    },
    {
      id: 'find',
      label: 'Find where it fell',
      objective: 'It came down just over there. Go and find it!',
      hint: (ctx) => solid(ctx, 'Follow the glow. Listen, too.'),
      isComplete: (ctx) => did(ctx, 'found'),
      action: { kind: 'find-star', label: 'Go and see' },
      timeless: true,
      latch: true,
    },
    {
      id: 'look',
      label: 'Look closer',
      objective: (ctx) => (did(ctx, 'lifted') ? 'What is it made of? Look closer.' : 'There it is, and it’s humming. Pick it up!'),
      hint: (ctx) => solid(ctx, did(ctx, 'lifted') ? 'Press Made of, or give it a spark.' : 'It hit so hard that the ground melted.'),
      isComplete: (ctx) => did(ctx, 'known'),
      action: { kind: 'lift-star', label: 'Pick it up' },
      timeless: true,
      latch: true,
    },
    {
      id: 'keep',
      label: 'Keep it',
      objective: 'Iron and nickel! Keep it.',
      hint: () => 'The very middle of the Earth is a ball of the same two metals.',
      isComplete: (ctx) => did(ctx, 'kept'),
      action: { kind: 'keep-star', label: 'Keep it' },
      timeless: true,
      latch: true,
    },
  ],
  rewards: { unlocks: [], gift: 'pocket', discovery: FALLEN_STAR },
  completion: {
    title: 'It was the heart of a world.',
    body: 'A small one, that broke apart long ago. A piece of its middle came all this way, and you were there when it landed.',
    after: 'You have a pocket now. Every stone you have found is in it, wherever you go.',
  },
  // It ends beside the crater, and the view stays there.
  wide: true,
};
