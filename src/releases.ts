/** What a player is told about one publish. */
export interface Release {
  /** Never change it once published: browsers remember the last one they have shown. */
  id: string;
  /** The day it was published, in Hong Kong. */
  date: string;
  title: string;
  /** What changed, and where to find it, in words a child can read. */
  notes: string[];
}

/**
 * Newest first. Every publish that changes the game adds one at the top, or .github/workflows/pages.yml stops it.
 * It opens by itself the next time somebody comes back to their universe.
 */
export const RELEASES: Release[] = [
  {
    id: 'whole-screen', date: '2026-12-30', title: 'Room for more sky',
    notes: [
      'Play without the browser’s bars. On a phone or tablet, open the menu and tap Full screen.',
      'If your phone can’t do that by itself, Full screen shows you how to put Little Cosmos on your home screen. It opens like an app.',
      'Before you move to the home screen, tap Save, so you can bring your worlds along with Load.',
    ],
  },
  {
    id: 'skies-and-fields', date: '2026-12-30', title: 'Giants, skies and magnets',
    notes: [
      'Make a giant look like a real one. Tap a giant planet, find Clouds and choose Jupiter, Saturn, Uranus, Neptune or one of two giants from other stars.',
      'Clouds now float above the ground. Every world has a Sky part, where you can add clouds and auroras.',
      'Switch on See its magnetic field to look at the invisible lines round a world.',
      'In Real sizes, the star now looks as small from a world as it really would.',
    ],
  },
  {
    id: 'vanishing-star', date: '2026-12-28', title: 'The Vanishing Star',
    notes: [
      'A new mission: a giant star goes out without a sound, and you find out what is still there.',
      'Open Discoveries to play it, once you have finished The Red Giant.',
      'Your own system is kept safe while you are away, and there is a button to go home at the end.',
    ],
  },
  {
    id: 'clouds-and-haze', date: '2026-12-28', title: 'Clouds of your own',
    notes: [
      'Choose how a giant planet looks. Tap one and find Clouds to change its stripes, swirls, storms and colours.',
      'Push the Atmosphere slider past 90% and thick haze hides the world. It is cream near the star and orange far away.',
      'Go down to a hazy world and see how far-off things fade away.',
    ],
  },
  {
    id: 'whats-new', date: '2026-12-28', title: 'News from the cosmos',
    notes: ['When the game has something new, a note like this one tells you about it. To read it again, choose What’s new in the menu.'],
  },
  {
    id: 'glowing-black-holes', date: '2026-12-28', title: 'Black holes glow',
    notes: ['Every new black hole has a ring of glowing gas. Tap the black hole and turn Glowing ring off to see what most real ones look like.'],
  },
  {
    id: 'black-holes', date: '2026-12-28', title: 'Black holes',
    notes: [
      'Tap your star and change it into a black hole. It is dark and cold, and it bends the light of things behind it.',
      'Let it pull a world apart, and watch what is left shine.',
      'Read the cards about what people really know about black holes.',
    ],
  },
  {
    id: 'star-pull', date: '2026-12-28', title: 'The star’s pull',
    notes: [
      'Move a world too close to its star and it gets pulled apart. You can bring it back from the star’s panel.',
      'Send a world as far as Pluto, the next star, Andromeda, or on for ever.',
      'Seas can be any colour, and land can be laid out like nine real worlds.',
    ],
  },
  {
    id: 'go-in', date: '2026-12-26', title: 'Go inside a world',
    notes: ['Open a world, then ride a little round ship all the way down to its middle. Hold Down to sink, and let go to stop.'],
  },
  {
    id: 'look-inside', date: '2026-12-25', title: 'Open a world',
    notes: [
      'Every world opens like a fruit, so you can see its layers. Tap one to hear it and read about it.',
      'Knock on a world and watch the ripple go through.',
      'Giant planets look much sharper, from space and down in their clouds.',
    ],
  },
  {
    id: 'fallen-star', date: '2026-12-25', title: 'The Fallen Star',
    notes: [
      'A new mission: something falls out of the sky, and you find out what it is made of.',
      'Pick up fourteen kinds of stone, zap them, and shine a violet torch on them.',
      'Any world can be a quiet one, with no animals.',
    ],
  },
  {
    id: 'deep-sky', date: '2026-12-25', title: 'The Deep Sky, and three stars',
    notes: [
      'A new mission: follow a song down into the clouds of a giant planet.',
      'Every world has animals of its own. Fill in the field guide as you say hello to them.',
      'A system can have up to three stars.',
    ],
  },
  {
    id: 'first-footprints', date: '2026-12-24', title: 'First Footprints',
    notes: [
      'A new mission: warm an egg, and follow the little one home.',
      'Go down to a living world, walk about, and meet its animals.',
      'You can make thirty worlds, and the distances between them are to scale.',
    ],
  },
  {
    id: 'red-giant', date: '2026-12-24', title: 'The Red Giant',
    notes: [
      'A new mission: your star grows old, and you keep your living worlds safe.',
      'Make wallpapers for a phone, tablet or computer with the camera.',
      'Shape the land by hand: mountains, volcanoes, craters and seas.',
    ],
  },
  {
    id: 'moon-names', date: '2026-12-23', title: 'Names and music',
    notes: [
      'Give your moons names.',
      'Give every world an instrument and a tune of its own.',
      'Drag the warm zone closer to the star or further away.',
      'A new mission: A Stable Solar System.',
    ],
  },
  {
    id: 'two-moons', date: '2026-12-23', title: 'Rings, seas and moons',
    notes: [
      'Three new missions: The Ring Maker, Ocean of Life, and A World with Two Moons.',
      'Swap your star for another kind.',
      'Line your worlds up at their real sizes.',
    ],
  },
  {
    id: 'first-day', date: '2026-12-22', title: 'Little Cosmos begins',
    notes: ['The first missions, the first worlds, moons to dress up, and belts of tumbling rock.'],
  },
];

const KEY = 'little-cosmos:news';

/** How many of the newest releases somebody hasn't seen. Only the last one, if we never told them anything. */
export function countNew(seen: string | null, releases: Pick<Release, 'id'>[] = RELEASES) {
  const at = releases.findIndex((r) => r.id === seen);
  return at < 0 ? Math.min(1, releases.length) : at;
}

/** Both are safe in a browser that keeps nothing: no note opens by itself there, or it would do so every time. */
export function unseen() {
  try { return countNew(localStorage.getItem(KEY)); } catch { return 0; }
}
export function markSeen() {
  try { localStorage.setItem(KEY, RELEASES[0]!.id); } catch { /* Nothing to remember it with. */ }
}
