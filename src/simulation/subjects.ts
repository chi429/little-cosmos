/** What a picture is of. The album keeps an empty frame for each kind until there is one to put in it. */
export type Subject =
  | 'two-shadows' | 'comet' | 'shooting-stars' | 'lost-world' | 'night-lights' | 'rings' | 'living' | 'star' | 'animals'
  | 'bent-light' | 'world' | 'sizes' | 'system';

export interface Frame {
  subject: Subject;
  title: string;
  /** Says where to look, without giving it all away. */
  hint: string;
}

/** The frames in the album, in the order they hang. The other kinds of picture have no frame of their own. */
export const FRAMES: readonly Frame[] = [
  { subject: 'living', title: 'A living world', hint: 'Somewhere green, by daylight.' },
  { subject: 'animals', title: 'Somebody who lives there', hint: 'Go down somewhere green and look around.' },
  { subject: 'star', title: 'The star, up close', hint: 'Tap the brightest thing there is.' },
  { subject: 'bent-light', title: 'Bent starlight', hint: 'Look closely at where a star used to be.' },
  { subject: 'rings', title: 'A world with rings', hint: 'Some are born with them. Some are made.' },
  { subject: 'comet', title: 'A comet', hint: 'It has two tails, and comes by every so often.' },
  { subject: 'shooting-stars', title: 'Shooting stars', hint: 'Listen for bells, then look at the night side.' },
  { subject: 'lost-world', title: 'A lost world', hint: 'It drifts past in the dark, with no star of its own.' },
  { subject: 'night-lights', title: 'Lights in the night', hint: 'Life leaves a lamp on, if you wait.' },
  { subject: 'two-shadows', title: 'Two shadows', hint: 'One world, two moons, one moment.' },
];
const FRAMED = new Set(FRAMES.map((f) => f.subject));

export const isSubject = (v: unknown): v is Subject =>
  typeof v === 'string' && (FRAMED.has(v as Subject) || v === 'world' || v === 'sizes' || v === 'system');

/** Everything that decides what a picture is of. */
export interface Scene {
  view: 'system' | 'planet' | 'star' | 'sizes' | 'visitor';
  universe: string;
  planet: { name: string; rings: boolean; life: number; lit: boolean } | null;
  /** What whoever is in front of the camera belongs to, down on a world: a herd, a pod or a flock. */
  family?: string | null;
  dark: boolean;
  shadows: number;
  /** What is passing through, if it can be seen. */
  visitor: 'comet' | 'meteors' | 'lost-world' | null;
  /** How many stars the system has. */
  suns?: number;
  /** The one in front of the camera is a black hole. */
  hole?: boolean;
  /** A comet the player sent can be seen. */
  thrown: boolean;
}

/** The rarest thing in view gives a picture its name. */
export function subjectOf(s: Scene): { subject: Subject; title: string } {
  const p = s.view === 'planet' ? s.planet : null;
  if (p && s.shadows >= 2) return { subject: 'two-shadows', title: `Two shadows on ${p.name}` };
  if (s.visitor === 'comet') return { subject: 'comet', title: p ? `A comet over ${p.name}` : 'A comet, passing by' };
  if (s.visitor === 'lost-world') return { subject: 'lost-world', title: 'A world without a star' };
  if (s.visitor === 'meteors' && p) return { subject: 'shooting-stars', title: `Shooting stars over ${p.name}` };
  if (s.thrown) return { subject: 'comet', title: 'A comet of my own' };
  if (p && s.family) return { subject: 'animals', title: `A ${s.family} on ${p.name}` };
  if (p && s.dark && p.lit) return { subject: 'night-lights', title: `Lights on ${p.name}` };
  if (p?.rings) return { subject: 'rings', title: `The rings of ${p.name}` };
  if (p && !s.dark && p.life >= 0.4) return { subject: 'living', title: `Life on ${p.name}` };
  if (p) return { subject: 'world', title: s.dark ? `Night on ${p.name}` : p.name };
  if (s.view === 'star' && s.hole) return { subject: 'bent-light', title: 'Bent starlight' };
  if (s.view === 'star') return { subject: 'star', title: s.suns === 3 ? 'Three suns, up close' : s.suns === 2 ? 'Two suns, up close' : 'The star, up close' };
  if (s.view === 'sizes') return { subject: 'sizes', title: 'Worlds side by side' };
  return { subject: 'system', title: s.universe };
}
