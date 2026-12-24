import { canGrowOld } from '../simulation/ageing';
import { carrier, isMild, living, stranded } from '../simulation/carrying';
import { createKiri } from '../simulation/planetFactory';
import { isAlone } from '../simulation/stars';
import type { Planet } from '../types/planet';
import type { MissionContext, MissionDefinition, MissionProgress, MissionStep, StepAction } from './missionEngine';

const did = (ctx: MissionContext, flag: string) => ctx.progress.flags.includes(flag);

/** "Naia", "Naia and Nova", "Naia, Nova and 2 more": as many names as fit in a line. */
export function names(worlds: readonly Planet[]): string {
  const [a, b, c] = worlds.map((p) => p.name);
  if (worlds.length > 3) return `${a}, ${b} and ${worlds.length - 2} more`;
  return c ? `${a}, ${b} and ${c}` : b ? `${a} and ${b}` : (a ?? '');
}

/** After this many have been moved one by one, the rest can go together. */
const ONE_BY_ONE = 3;

const carry = (id: string, label: string, after: string, objective: (worlds: string) => string, hint: string): MissionStep => {
  const settled = ({ planets, warmth }: MissionContext) => !carrier.held && living(planets).length > 0 && !stranded(planets, warmth).length;
  return {
    id,
    label,
    objective: ({ planets, warmth }) => {
      const left = stranded(planets, warmth);
      return left.length ? objective(names(left)) : living(planets).length ? 'Everyone is safe.' : 'Nothing is alive here now. Find another world to look after.';
    },
    hint: ({ planets, warmth }) => {
      const left = stranded(planets, warmth).length;
      const safe = living(planets).length - left;
      if (safe && !left) return 'They are settling in.';
      if (!safe) return living(planets).length ? hint : 'Something small is still out there.';
      return `${safe === 1 ? 'One world is' : `${safe} worlds are`} safe. Time waits while you carry the others.`;
    },
    // The way home ends when everyone has settled in; the others as soon as the last one is let go.
    isComplete: (ctx) => did(ctx, after) && (id === 'home' ? did(ctx, 'home') : settled(ctx)),
    progress: ({ planets, warmth }) => {
      const all = living(planets);
      return all.length ? all.filter((p) => isMild(p, warmth)).length / all.length : 0;
    },
    action: ({ planets, warmth }): StepAction | undefined => {
      const left = stranded(planets, warmth);
      if (!living(planets).length) return { kind: 'create-world', label: 'Find one' };
      if (!left.length) return undefined;
      const rest = left.length > 1 && living(planets).length - left.length >= ONE_BY_ONE;
      return { kind: 'carry-world', label: rest ? 'Carry the rest' : `Carry ${left[0]!.name}`, all: rest };
    },
    timeless: true,
    latch: true,
  };
};

/** The step of The Red Giant that asks for worlds to be moved, if that is the one being played. */
export function carryingStep({ mode }: { mode: string }, { missionId, status, flags }: MissionProgress): 'out' | 'further' | 'home' | null {
  if (mode !== 'discovery' || missionId !== 'red-giant' || status !== 'active') return null;
  if (flags.includes('cloud')) return flags.includes('home') ? null : 'home';
  if (flags.includes('red')) return flags.includes('further') ? null : 'further';
  return flags.includes('amber') && !flags.includes('out') ? 'out' : null;
}

const INTO_RING = 'Drag each one into the glowing ring. There is no hurry: time waits for you.';

export const redGiant: MissionDefinition = {
  id: 'red-giant',
  title: 'The Red Giant',
  summary: 'Every star grows old. Watch yours turn red and swell, carry your living worlds ahead of it, and see what it leaves behind.',
  teaser: 'Keep life safe as a star grows old.',
  beginLabel: 'Begin mission',
  requires: 'stable-system',
  createWorlds: (warmth) => [createKiri(warmth)],
  steps: [
    {
      id: 'ready',
      label: 'Look after someone',
      objective: ({ planets, star }) => (!living(planets).length ? 'Find a living world to look after.' : isAlone(star) ? 'Begin with a star like our Sun.' : 'Begin with a single star like our Sun.'),
      hint: ({ planets }) => (living(planets).length ? 'Our Sun will do this one day. Your worlds will move so that each stays just as warm.' : 'A small one, with its lights on, is not far away.'),
      isComplete: ({ planets, star }) => living(planets).length > 0 && canGrowOld(star),
      action: ({ planets }) => (living(planets).length ? { kind: 'young-star', label: 'Change the star' } : { kind: 'create-world', label: 'Find one' }),
      timeless: true,
      latch: true,
    },
    {
      id: 'amber',
      label: 'Let the star grow old',
      objective: 'Let the star grow old.',
      hint: () => 'Billions of years will go by in a moment. Your system as it is now is kept, under Load.',
      isComplete: (ctx) => did(ctx, 'amber'),
      action: { kind: 'age-star', label: 'Let it grow old' },
      timeless: true,
    },
    carry('out', 'Carry everyone out', 'amber', (w) => `The warm zone has moved. Carry ${w} out to it.`, INTO_RING),
    {
      id: 'red',
      label: 'Let it swell again',
      objective: 'The star isn’t finished. Let it swell again.',
      hint: () => 'It will grow larger and redder still, and the warm zone will go much further out.',
      isComplete: (ctx) => did(ctx, 'red'),
      action: { kind: 'age-star', label: 'Let it swell' },
      timeless: true,
    },
    carry('further', 'Carry everyone further', 'red', (w) => `Carry ${w} even further out.`, INTO_RING),
    {
      id: 'cloud',
      label: 'Watch it breathe out',
      objective: 'Everyone is safe. Let the star breathe out.',
      hint: () => 'Its outer layers will drift away as a glowing cloud. Out here that is as gentle as mist.',
      isComplete: (ctx) => did(ctx, 'cloud'),
      action: { kind: 'age-star', label: 'Let it breathe out' },
      timeless: true,
    },
    carry('home', 'Bring everyone home', 'cloud', (w) => `Bring ${w} in close to the little white star.`,
      'It is only as big as a planet, so its warmth doesn’t reach far. Drag each one right up to it.'),
  ],
  rewards: { unlocks: [], gift: 'sky', discovery: 'red-giant' },
  completion: {
    title: 'Life carries on.',
    body: 'Your star is a white dwarf now, no bigger than the Earth. It will go on glowing for billions of years, with your living worlds gathered round it.',
    after: 'The cloud is in your sky for good. To see your system as it was, open Load and restore the previous universe. You keep what you have earned.',
  },
  wide: true,
};
