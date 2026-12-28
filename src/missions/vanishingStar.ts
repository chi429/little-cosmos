import { giantIs } from '../simulation/ageing';
import { createCrumb, createVesper } from '../simulation/planetFactory';
import { TAKEN, isHanded, type Star } from '../simulation/stars';
import { NEAREST } from '../simulation/orbitalPhysics';
import type { MissionContext, MissionDefinition, MissionProgress } from './missionEngine';

export const VANISHING_STAR = 'vanishing-star';
export const VESPER = 'vesper';
export const CRUMB = 'crumb';
/** Vesper and Crumb are only ever found in this story, so a system with either of them began as this one. */
export const isTheirs = (planets: readonly { id: string }[]) => planets.some((p) => p.id === VESPER || p.id === CRUMB);

const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);
const crumb = ({ planets }: MissionContext) => planets.find((p) => p.id === CRUMB);
const begun = (ctx: MissionContext) => did(ctx, 'pair') && giantIs(ctx.star) !== null;

/** Whether the story is being played, and how far it has got. */
export const vanishingStory = (mode: string, { missionId, status, flags }: MissionProgress) =>
  mode === 'discovery' && missionId === VANISHING_STAR && status === 'active'
    ? { gone: flags.includes('gone'), found: flags.includes('found'), pictured: flags.includes('pictured'), ring: flags.includes('ring') } : null;

/** The giant has gone, and nobody has found what it left. Until they do, nothing on the screen gives it away. */
export const stillHiding = (mode: string, progress: MissionProgress, star: Star) => {
  const story = vanishingStory(mode, progress);
  return !!story && !story.found && giantIs(star) === 'dark';
};

export const vanishingStar: MissionDefinition = {
  id: VANISHING_STAR,
  title: 'The Vanishing Star',
  summary: 'Far away, a giant star is about to go out, without a sound. Be there when it does, and find what is left.',
  teaser: 'Find a star that has gone out.',
  beginLabel: 'Begin mission',
  requires: 'red-giant',
  // Asked for again, only what is missing comes back.
  createWorlds: (_, planets) => [createCrumb(), createVesper()].filter((w) => w.id === CRUMB || !planets.some((p) => p.id === w.id)),
  mainWorld: CRUMB,
  steps: [
    {
      id: 'pair',
      label: 'Meet two stars',
      objective: (ctx) => (did(ctx, 'pair') ? 'The giant isn’t here any more. Begin again.' : 'Go and meet a giant star.'),
      hint: () => 'A blue giant, a small yellow star and two quiet worlds. Your own system is kept safe, under Load.',
      isComplete: begun,
      action: (ctx) => ({ kind: 'two-stars', label: did(ctx, 'pair') ? 'Begin again' : 'Go there' }),
      timeless: true,
    },
    {
      id: 'old',
      label: 'Let the giant grow old',
      objective: 'Let the giant grow old.',
      hint: () => 'Big stars burn fast. This one lasts millions of years, not billions, so nobody has had time to live here.',
      isComplete: (ctx) => did(ctx, 'swell'),
      action: { kind: 'age-star', label: 'Let it grow old' },
      timeless: true,
    },
    {
      id: 'out',
      label: 'Watch it go',
      objective: 'It is as large as it will ever be. Watch it go.',
      hint: () => 'Many giants end with an enormous bang. This one won’t.',
      isComplete: (ctx) => did(ctx, 'gone'),
      action: { kind: 'age-star', label: 'Watch it go' },
      timeless: true,
    },
    {
      id: 'find',
      label: 'Find what is left',
      objective: 'Something is still there. Find it.',
      hint: () => 'Both worlds still go round, and so does the yellow star. What is it going round? Tap there.',
      isComplete: (ctx) => did(ctx, 'found'),
      action: { kind: 'find-hole', label: 'Look there' },
      timeless: true,
    },
    {
      id: 'picture',
      label: 'Take its picture',
      objective: 'Take a picture of something you can’t see.',
      hint: () => 'A black hole gives no light, but it bends the starlight behind it into a thin ring.',
      isComplete: (ctx) => did(ctx, 'pictured'),
      action: { kind: 'open-camera', label: 'Open the camera' },
      timeless: true,
    },
    {
      id: 'give',
      label: 'Give it a world',
      objective: (ctx) => {
        const p = crumb(ctx);
        return !p ? 'Find Crumb again.' : isHanded(p.distance, ctx.star) ? `Stay and watch ${p.name}.` : `Give it ${p.name}.`;
      },
      hint: (ctx) => {
        const p = crumb(ctx);
        return !p ? 'It is only a bare little rock, but this needs one.'
          : isHanded(p.distance, ctx.star) ? 'It is streaming away into a ring. You can still move it to safety, if you change your mind.'
          : `It is dark because nothing is falling in. Move ${p.name} right up to it. The closer, the quicker.`;
      },
      isComplete: (ctx) => did(ctx, 'ring'),
      progress: (ctx) => {
        const p = crumb(ctx);
        return p && isHanded(p.distance, ctx.star) ? Math.max(0.02, Math.min(1, 1 - (p.radius / createCrumb().radius) ** 3)) : 0;
      },
      action: (ctx) => {
        const p = crumb(ctx);
        return !p ? { kind: 'create-world', label: 'Find Crumb' } : isHanded(p.distance, ctx.star) ? undefined : { kind: 'give-world', label: `Give it ${p.name}` };
      },
      about: CRUMB,
      highlight: 'distance',
      // Shown until there is something there to look at instead.
      target: (ctx) => { const p = crumb(ctx); return p && !isHanded(p.distance, ctx.star) ? [NEAREST, TAKEN] : undefined; },
    },
  ],
  rewards: { unlocks: [], discovery: VANISHING_STAR },
  completion: {
    title: 'It was there all along.',
    body: 'Your giant is a black hole now: as heavy as ten Suns, and about 60 km across, the size of a city. It pulls no harder than the star it was, and takes only what is handed to it.',
    after: 'Whatever you gave it can come back whenever you like, from the black hole’s panel. Your own system is under Load, just as you left it.',
  },
  wide: true,
};
