import { createOona } from '../simulation/planetFactory';
import { ringColors } from '../simulation/rings';
import { missionPlanet, type MissionContext, type MissionDefinition } from './missionEngine';

const colours = (ctx: MissionContext) => {
  const oona = missionPlanet(ctx);
  return oona ? ringColors(oona).length : 0;
};
const needsMoon = 'Oona has no moons left. Add one in the inspector.';

export const ringMaker: MissionDefinition = {
  id: 'ring-maker',
  title: 'The Ring Maker',
  summary: 'Oona is a quiet giant with three moons and no rings. Bring a moon too close, and she can have both.',
  teaser: 'Turn a moon into rings.',
  beginLabel: 'Begin mission',
  requires: 'frozen-frontier',
  createWorlds: (warmth) => [createOona(warmth)],
  steps: [
    {
      id: 'create',
      label: 'Find Oona',
      objective: 'Discover a pale giant called Oona.',
      hint: () => 'Far from the star, a giant drifts with three bright moons.',
      isComplete: (ctx) => missionPlanet(ctx) !== null,
      action: { kind: 'create-world', label: 'Find Oona' },
    },
    {
      id: 'select',
      label: 'Meet your world',
      objective: 'Select Oona.',
      hint: () => 'Tap Oona in the scene, or pick it from the list of worlds.',
      isComplete: (ctx) => ctx.selectedId !== null && ctx.selectedId === ctx.progress.planetId,
      action: { kind: 'select-world', label: 'Show me Oona' },
      latch: true,
    },
    {
      id: 'break',
      label: 'Break a moon',
      objective: 'Drag a moon towards Oona until it breaks.',
      hint: (ctx) =>
        missionPlanet(ctx)?.moons ? 'Hold it inside the glowing line. Its colour becomes the colour of your rings.' : needsMoon,
      isComplete: (ctx) => colours(ctx) >= 1,
      action: { kind: 'show-moons', label: 'Show the moons' },
      highlight: 'moons',
      timeless: true,
    },
    {
      id: 'band',
      label: 'Add a second colour',
      objective: 'Break a moon of another colour.',
      hint: (ctx) =>
        missionPlanet(ctx)?.moons ? 'Each moon adds its own band. Bigger moons make wider ones.' : needsMoon,
      isComplete: (ctx) => colours(ctx) >= 2,
      action: { kind: 'show-moons', label: 'Show the moons' },
      highlight: 'moons',
      timeless: true,
    },
  ],
  rewards: { unlocks: ['pearl'], discovery: 'ring-maker' },
  completion: {
    title: 'Two moons, one crown.',
    body: 'Oona’s moons are gone, but every piece of them still circles her, catching the light.',
    after: 'Oona has her rings. Pearl giants are yours to create, and any moon can become a ring.',
  },
};
