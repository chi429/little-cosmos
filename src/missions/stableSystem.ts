import { HEART, fitDistance, keepsTime, ratioOf } from '../simulation/harmony';
import { TRIO, createTrio } from '../simulation/planetFactory';
import type { Planet } from '../types/planet';
import type { MissionContext, MissionDefinition, MissionProgress, MissionStep } from './missionEngine';

const [PIP, LYRA, BO] = TRIO;
const find = (planets: readonly Planet[], id: string) => planets.find((p) => p.id === id);
const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);

/** Whether `outer` goes round once while `inner` goes round twice. */
const inStep = (planets: readonly Planet[], inner: string, outer: string) => {
  const a = find(planets, inner);
  const b = find(planets, outer);
  return !!a && !!b && keepsTime(a, b);
};

/** The mission has everything it needs for its big moment. */
export const readyForHearts = (
  { mode, planets }: { mode: string; planets: readonly Planet[] }, { missionId, status, planetId, flags }: MissionProgress,
) =>
  mode === 'discovery' && missionId === 'stable-system' && status === 'active' && planetId !== null
  && flags.includes('music') && !flags.includes('hearts') && inStep(planets, PIP, LYRA) && inStep(planets, LYRA, BO);

/** How far either side of the right place counts as near it, on the slider and in the scene. */
const ROOM = 0.05;

const tune = (id: string, outer: string, outerName: string, inner: string, innerName: string): MissionStep => ({
  id,
  label: `Bring ${outerName} into time`,
  objective: `Move ${outerName} until ${innerName} goes round twice while ${outerName} goes round once.`,
  hint: ({ planets }) => {
    const a = find(planets, inner);
    const b = find(planets, outer);
    if (!a || !b) return '';
    return ratioOf(a, b) < 2 ? `${outerName} is too quick. Take it further out, to the gold ring.` : `${outerName} is too slow. Bring it closer in, to the gold ring.`;
  },
  isComplete: ({ planets }) => inStep(planets, inner, outer),
  action: { kind: 'tune-world', label: `Move ${outerName}` },
  highlight: 'distance',
  about: outer,
  partner: { id: inner, side: 'outside' },
  target: ({ planets }) => {
    const a = find(planets, inner);
    const b = find(planets, outer);
    const at = a && b ? fitDistance(b, a, HEART, 'outside') : 1;
    return [at * (1 - ROOM), at * (1 + ROOM)];
  },
  timeless: true,
});

export const stableSystem: MissionDefinition = {
  id: 'stable-system',
  title: 'A Stable Solar System',
  summary: 'Pip, Lyra and Bo go round close together, and never in time. Get them into step, and see what the light between them draws.',
  teaser: 'Get three worlds into step.',
  beginLabel: 'Begin mission',
  requires: 'two-moons',
  createWorlds: (_, planets) => createTrio(planets),
  mainWorld: LYRA,
  steps: [
    {
      id: 'create',
      label: 'Find the three worlds',
      objective: 'Discover three worlds called Pip, Lyra and Bo.',
      hint: () => 'They share a small space close to the star.',
      isComplete: ({ planets, progress }) => progress.planetId !== null && TRIO.every((id) => find(planets, id)),
      action: { kind: 'create-world', label: 'Find them' },
    },
    {
      id: 'listen',
      label: 'Hear them play',
      objective: 'Turn on the music.',
      hint: () => 'Every world plays as it goes round. Close ones are quick and high, far ones slow and deep.',
      isComplete: (ctx) => did(ctx, 'music'),
      action: { kind: 'play-music', label: 'Play the music' },
      timeless: true,
    },
    tune('lyra', LYRA, 'Lyra', PIP, 'Pip'),
    tune('bo', BO, 'Bo', LYRA, 'Lyra'),
    {
      id: 'hearts',
      label: 'Watch the light',
      objective: 'Watch what the light draws.',
      hint: () => 'All three are in step.',
      isComplete: (ctx) => did(ctx, 'hearts'),
      timeless: true,
    },
  ],
  rewards: { unlocks: ['crystal'], discovery: 'stable-system' },
  completion: {
    title: 'Right on time.',
    body: 'Pip goes round twice for every lap of Lyra, and Lyra twice for every lap of Bo. Three of Jupiter’s moons really do the same.',
    after: 'Pip, Lyra and Bo are in step. Crystal worlds are yours to create, and any two worlds that keep time will draw something.',
  },
  wide: true,
};
