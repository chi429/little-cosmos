import { createAria } from '../simulation/planetFactory';
import { clamp } from '../utils/math';
import { missionPlanet, type MissionContext, type MissionDefinition, type MissionProgress } from './missionEngine';

export const DEEP_SKY = 'deep-sky';
/** How many times somebody has to sing back before anyone comes up to see who it is. */
export const VERSES = 3;
/** Written down each time they do. */
export const sungFlag = (n: number) => `sung-${n}`;

const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);
const name = (ctx: MissionContext) => missionPlanet(ctx)?.name ?? 'Aria';
export const versesSung = (flags: readonly string[]) => Array.from({ length: VERSES }, (_, i) => flags.includes(sungFlag(i + 1))).filter(Boolean).length;
/** Whoever sings on this world hasn't shown themselves yet, and nothing should give them away. */
export const isStillSecret = ({ missionId, status, planetId, flags }: MissionProgress, id: string | null) =>
  missionId === DEEP_SKY && status === 'active' && planetId === id && !flags.includes('risen');
const sung = (ctx: MissionContext) => versesSung(ctx.progress.flags);

export const deepSky: MissionDefinition = {
  id: DEEP_SKY,
  title: 'The Deep Sky',
  summary: 'Everyone says that nothing can live on a giant. It’s all cloud, with nowhere to stand. So who is that singing?',
  teaser: 'Follow a song down into the clouds.',
  beginLabel: 'Begin mission',
  requires: 'first-footprints',
  createWorlds: (warmth) => [createAria(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Find Aria',
      objective: 'Find a golden giant called Aria.',
      hint: () => 'It’s cloud all the way down. Nobody has ever thought of looking for anybody there.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Aria' },
      timeless: true,
    },
    {
      id: 'down',
      label: 'Go down and listen',
      objective: (ctx) => `Go down to ${name(ctx)}, and listen.`,
      hint: () => 'There’s nothing to stand on, but you can float.',
      isComplete: (ctx) => did(ctx, 'down'),
      action: { kind: 'go-down', label: 'Go down' },
      timeless: true,
      latch: true,
    },
    {
      id: 'follow',
      label: 'Follow the song',
      objective: 'Somebody is singing! Follow the light in the clouds.',
      hint: () => 'Drag to float along. It gets louder the closer you are.',
      isComplete: (ctx) => did(ctx, 'found'),
      action: { kind: 'follow-song', label: 'Follow it' },
      timeless: true,
      latch: true,
    },
    {
      id: 'sing',
      label: 'Sing back',
      objective: (ctx) => ['They’re somewhere below you. Sing back!', 'It’s coming closer. Sing again!', 'It’s right underneath you. Once more!'][sung(ctx)] ?? 'Listen.',
      hint: (ctx) => ['Nobody has ever answered them before.', 'That shadow is very, very big.', 'Hold on tight.'][sung(ctx)] ?? 'Something is coming up.',
      isComplete: (ctx) => did(ctx, 'risen'),
      progress: (ctx) => clamp(sung(ctx) / VERSES, 0, 1),
      // Down there after the last verse there is nothing left to do but listen, and up here there is somewhere to go to do it.
      action: (ctx) => ({ kind: 'sing-back', label: sung(ctx) < VERSES ? 'Sing back' : 'Listen' }),
      timeless: true,
      latch: true,
    },
    {
      id: 'hello',
      label: 'Say hello',
      objective: (ctx) => (did(ctx, 'greeted') ? 'Listen! It’s singing to you.' : 'So that’s who it was! Tap one to say hello.'),
      hint: () => 'They have wondered about you, too.',
      isComplete: (ctx) => did(ctx, 'hello'),
      action: (ctx) => (did(ctx, 'greeted') ? undefined : { kind: 'say-hello', label: 'Say hello' }),
      timeless: true,
      latch: true,
    },
  ],
  rewards: { unlocks: ['reef'], discovery: DEEP_SKY },
  completion: {
    title: 'Nobody had ever sung back.',
    body: 'Everyone was sure that nothing could live on a giant. They were singing down there all along.',
    after: 'There are sky whales on every giant now. And you can make reef worlds: warm, bright and full of colour.',
  },
  // It ends down among them, and the view stays there.
  wide: true,
};
