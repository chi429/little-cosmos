/** How each kind gets about: on foot, in slow hops, through water, on the wing, or down in the clouds of a giant. */
import type { Creature } from '../types/planet';
import { clamp, damp, lerp, seeded, smoothstep } from '../utils/math';
import { apart, between, dot, level, plus, towards, turn, turnTo, unit, walk, type Point } from '../utils/sphere';
import { HELLO_SECONDS, hop, type Animal, type Family, type Happening } from './animals';
import { KINDS, clearWay, livesOn } from './creatures';
import type { Ground } from './ground';

/** How sky whales keep out of sight, until somebody has sung back to them often enough. */
export interface Hush {
  /** Whoever has found them, whom they are swimming round, and how closely. */
  round: Point | null;
  far: number;
}

/** A moment in the life of a world. */
export interface Now {
  /** In seconds of their own time. */
  dt: number;
  time: number;
  ground: Ground;
  /** Where somebody is standing among them, if anybody is, and where they are looking from. */
  viewer: Point | null;
  camera: Point | null;
  /** The way to the star, if it matters. */
  sun: Point | null;
  hush: Hush | null;
  /** Where somebody belongs in the formation. */
  slot: (f: Family, index: number) => Point;
  say: (h: Happening) => void;
}

/** A little one waits for anybody who falls further behind than this. */
const LAGGING = 0.17;
/** Seconds without getting any further before a little one goes straight on, whatever is there. */
const PATIENCE = 5;
/** Nobody stands closer to the camera than this: they step aside to let the player see. */
const POLITE = 0.07;
/** How high a flock flies, in world radii. */
const ALOFT = 0.052;
/** How long each is out of the water, how high it gets, and how long it waits before the next leap. */
const LEAPS: Partial<Record<Creature, { seconds: number; high: number; between: readonly [number, number] }>> = {
  whale: { seconds: 2.5, high: 0.064, between: [4.5, 11] },
  ray: { seconds: 1.5, high: 0.034, between: [5, 14] },
};
/** Somebody carrying an island doesn't leap. It comes up for a look round, slowly, and goes down again. */
const RISE = { seconds: 6, high: 0.02, between: [9, 18] } as const;
/** The same for a sky whale, which is in no hurry at all. */
const BREACH = { seconds: 7, high: 0.17, between: [10, 24] } as const;
/** How near somebody has to be for one of them to stay up and have a look. */
const NOSY = 0.3;
/** Seconds the light of one phrase of its song takes to go out again. */
const PHRASE = 5.5;
/** How deep they stay while they would rather not be seen, and how many seconds there are then between one verse and the next. */
const HIDDEN = -0.052;
const VERSES_APART = [6.5, 8.5] as const;

const random = Math.random;
const isTrek = (a: Animal, f: Family) => a.young && f.stage === 'out';
const isMeeting = (a: Animal) => a.greeted >= 0 && a.greeted < HELLO_SECONDS;
/** How dark it is where somebody is, 0–1. */
const dusk = (a: Animal, { sun }: Now) => (sun ? smoothstep(0.14, -0.1, dot(a.at, sun)) : 0);

/** Where a little one on its way home should make for next. */
function onward(a: Animal, f: Family, { dt, ground }: Now): Point {
  const { way } = f;
  f.held += dt;
  for (let i = Math.min(way.length - 1, f.along + 4); i >= f.along; i--)
    if (apart(a.at, way[i]!) < 0.028) { f.along = i + 1; f.held = 0; break; }
  const next = way[f.along] ?? f.middle;
  const further = way[f.along + 3];
  return further && clearWay(ground, a.at, further, a.kind) ? further : next;
}

/** Takes somebody a step of the way, unless there is something in the way. */
function step(a: Animal, far: number, ground: Ground, trek = false, goal: Point | null = null) {
  if (goal) { const next = walk(a.at, towards(a.at, goal), far); a.at = next.at; a.heading = level(next.heading, a.at); return true; }
  if (far > 0) {
    const next = walk(a.at, a.heading, far);
    const open = (ahead: number) => livesOn(a.kind, ground(walk(a.at, a.heading, far + ahead).at));
    const reach = trek ? 0.012 : KINDS[a.kind].size * 0.7;
    // Somebody on foot may step over a brook, but nobody swims over a sandbank.
    const clear = open(reach) && (trek || (a.kind !== 'whale' && a.kind !== 'ray') || open(reach / 2));
    if (clear || !livesOn(a.kind, ground(a.at))) { a.at = next.at; a.heading = next.heading; } else return false;
  }
  a.heading = level(a.heading, a.at);
  return true;
}

/** Keeps a little room between somebody and everybody else in the family. */
function giveRoom(a: Animal, f: Family, near: (o: Animal) => number, push: number, { dt, ground }: Now) {
  for (const o of f.members) {
    if (o === a) continue;
    const gap = apart(a.at, o.at), want = near(o);
    if (gap > want || gap < 1e-6) continue;
    const pushed = walk(a.at, turn(towards(a.at, o.at), a.at, Math.PI), (want - gap) * push * dt).at;
    if (livesOn(a.kind, ground(pushed))) a.at = pushed;
  }
}

/** From here on somebody is light enough on their feet to hop rather than walk. */
const SPRINGY = 0.2;
/** How long they gather themselves for between hops, next to the time they are in the air. */
const CROUCH = 0.28;
export const isSpringy = (a: Animal) => a.kind === 'grazer' && a.form[0] > SPRINGY;
/** Which way the legs of a hopper swing: 1 as it kicks off, -1 as it reaches for the ground. */
export const kick = (a: Animal) => (isSpringy(a) && a.stride < 1 ? Math.cos(a.stride * Math.PI) : 0);

/** On foot: a herd in the grass, or beetles on a crystal. */
export function roam(a: Animal, f: Family, now: Now) {
  const { dt, time, ground, viewer } = now;
  const { size, pace } = KINDS[a.kind];
  const meeting = isMeeting(a);
  const trek = isTrek(a, f);
  const [tall, wide, fur] = a.form;
  const springy = isSpringy(a);
  a.until -= dt;
  let turning = 1.5;
  let speed = pace * (1 - 0.25 * wide);
  let wants: Point | null = null;
  if (meeting) {
    a.mood = 'rest';
    if (viewer) { wants = towards(a.at, viewer); turning = 4; }
  } else if (trek && a.shy > 0) {
    a.mood = 'rest';
    if (viewer) wants = turn(towards(a.at, viewer), a.at, Math.sin(time * 0.8 + a.seed * 9) * 0.7);
  } else if (trek) {
    const behind = viewer ? apart(a.at, viewer) : 0;
    // It looks round every so often to see who is coming.
    if (behind > LAGGING) { a.mood = 'rest'; wants = towards(a.at, viewer!); if (a.until < 0) { a.until = 3.2; a.greeted = 1.4; now.say({ kind: 'call', animal: a, quiet: false }); } } else {
      a.mood = 'walk';
      wants = turn(towards(a.at, onward(a, f, now)), a.at, Math.sin(time * 0.7 + a.seed * 9) * 0.16);
      turning = 2.4;
      speed = pace * 1.55;
    }
  } else {
    // Those with thick fur like to stand close together.
    const strayed = apart(a.at, f.middle) > size * f.large * (2.2 + a.index * 0.35) * (1 - 0.25 * fur);
    if (a.until < 0) {
      const r = random();
      a.until = 2.5 + random() * 5;
      a.mood = strayed || r < (a.kind === 'beetle' ? 0.6 : 0.36) ? 'walk' : r > 0.62 && !a.young && a.kind === 'grazer' ? 'graze' : 'rest';
    }
    if (strayed) { wants = towards(a.at, f.middle); if (a.mood !== 'walk' && a.until > 1.5) a.until = 1.5; }
    if (a.young && a.mood === 'walk') speed *= 1.5;
  }
  a.walk = damp(a.walk, a.mood === 'walk' ? 1 : 0, springy ? 1.6 : 3, dt);
  const looksUp = meeting ? -0.32 * smoothstep(0, 0.3, a.greeted) * smoothstep(HELLO_SECONDS, HELLO_SECONDS - 0.5, a.greeted) : 0;
  a.graze = meeting ? damp(a.graze, looksUp, 9, dt) : damp(a.graze, a.mood === 'graze' ? 1 : 0, 2.2, dt);

  let far = speed * a.walk * dt;
  let high = hop(a.greeted) * 0.55;
  if (springy) {
    // Where there is little to hold it down it goes along in slow, high hops, and can only stop where it lands.
    const flying = a.stride < 1;
    if (flying || a.mood === 'walk' || (meeting && a.greeted < 0.3)) a.stride += dt / (1 + 0.8 * tall);
    if (a.stride >= 1 + CROUCH) a.stride = a.mood === 'walk' || (meeting && a.greeted < 0.3) ? 0 : 1;
    const s = Math.min(1, a.stride);
    high = (0.4 + 1.5 * tall) * 4 * s * (1 - s);
    far = flying ? far * (1.35 + 0.5 * tall) : 0;
    turning *= flying ? 0.5 : 2;
    a.pitch = damp(a.pitch, flying ? Math.cos(s * Math.PI) * 0.2 * tall : 0, 8, dt);
  }
  if (wants) a.heading = turnTo(a.heading, wants, a.at, turning * dt);
  else a.heading = turn(a.heading, a.at, Math.sin(time * 0.3 + a.seed * 40) * 0.12 * dt);
  // The land may have changed since it set off. It gets home all the same, paddling if it has to.
  if (!step(a, far, ground, trek, trek && f.held > PATIENCE ? f.way[f.along] ?? f.middle : null)) a.heading = turn(a.heading, a.at, (a.seed > 0.5 ? 1 : -1) * (trek ? 0.6 : 1.9) * dt);
  giveRoom(a, f, (o) => size * (a.size + o.size) * 0.62 * (1 + 0.3 * wide), 1.6, now);
  a.heading = level(a.heading, a.at);
  a.up = size * a.size * high;

  if (a.kind !== 'beetle') return;
  // Every face of a crystal has a note, and rings as they step onto it.
  const tile = ground(a.at).tile ?? -1;
  if (tile !== a.tile) {
    if (a.tile >= 0 && tile >= 0) { a.shine = 1; now.say({ kind: 'ring', animal: a, tile }); }
    a.tile = tile;
  }
  a.shine = damp(a.shine, 0, 1.3, dt);
}

/** Steps out from between the camera and what it is looking at. */
export function makeWay(a: Animal, { dt, ground, viewer, camera }: Now) {
  if (!viewer || !camera) return;
  const gap = apart(a.at, camera);
  if (gap > POLITE) return;
  const ahead = towards(camera, viewer);
  const aside = gap < 1e-5 ? 1 : between(ahead, towards(camera, a.at), camera) >= 0 ? 1 : -1;
  const pace = 0.05 * (1.15 - gap / POLITE);
  const next = walk(a.at, turn(level(ahead, a.at), a.at, aside * 1.75), pace * dt);
  if (!livesOn(a.kind, ground(next.at))) return;
  a.at = next.at;
  a.heading = turnTo(level(a.heading, a.at), level(next.heading, a.at), a.at, 3 * dt);
  a.walk = damp(a.walk, 1, 9, dt);
}

/** Swims to its place among the others, and keeps in step once it is there. */
function keepUp(a: Animal, f: Family, now: Now, trekTurn: number, turning: number) {
  const { dt, ground, viewer } = now;
  const { size, pace } = KINDS[a.kind];
  const span = size * f.large;
  const trek = isTrek(a, f);
  const waits = trek && viewer && apart(a.at, viewer) > LAGGING * (a.kind === 'skywhale' ? 3 : 1.3);
  // Whoever is caught among coral or on a sandbank makes straight for open water.
  const caught = !trek && !livesOn(a.kind, ground(a.at));
  const goal = trek ? (waits ? f.way[f.along] ?? f.middle : onward(a, f, now)) : caught ? f.middle : now.slot(f, a.index);
  const gap = apart(a.at, goal);
  // In step with the others once it is among them, and hurrying until then.
  const wants = caught || gap > span * 1.2 ? towards(a.at, goal) : unit(plus(level(f.heading, a.at), towards(a.at, goal), gap / span));
  const behind = Math.sign(1.2 - Math.abs(between(level(f.heading, a.at), towards(a.at, goal), a.at)));
  // Alone, it swims slowly round the corners.
  const ahead = Math.max(0.12, Math.cos(between(a.heading, towards(a.at, goal), a.at)));
  const speed = waits ? 0 : pace * (trek || caught ? 1.25 * ahead : clamp(1 + (behind * gap) / span * 0.7, 0.5, 1.9));
  a.heading = turnTo(a.heading, level(wants, a.at), a.at, (trek || caught ? trekTurn : turning) * dt);
  a.walk = damp(a.walk, speed / pace, 2, dt);
  if (!step(a, a.walk * pace * dt, ground, trek, trek && f.held > PATIENCE ? goal : null)) a.heading = turn(a.heading, a.at, (a.seed > 0.5 ? 1 : -1) * (trek ? 0.5 : 1.2) * dt);
}

/** Through the water: whales, and rays just under it. */
export function swim(a: Animal, f: Family, now: Now) {
  const { dt, time } = now;
  keepUp(a, f, now, 1.8, a.kind === 'ray' ? 1.3 : 0.9);
  const spot = now.ground(a.at);
  const islanded = a.kind === 'whale' && a.light[0] > 0.3;
  const { seconds, high, between: pause } = islanded ? RISE : LEAPS[a.kind]!;
  a.leapt += dt;
  // Nobody comes up through ice.
  if (!spot.icy) a.nextLeap -= dt;
  if (a.nextLeap <= 0 && a.leapt > seconds + 0.4) {
    a.leapt = 0;
    a.nextLeap = seconds + lerp(pause[0], pause[1], random()) * (a.young ? 0.6 : 1);
    if (!islanded) now.say({ kind: 'splash', animal: a, leaving: true });
  }
  const t = a.leapt / seconds;
  const wave = Math.sin(time * 0.9 + a.seed * 30);
  if (t < 1 && islanded) {
    a.up = damp(a.up, (-0.0055 + Math.sin(t * Math.PI) ** 2 * high) * a.size, 3, dt);
    a.pitch = damp(a.pitch, 0.16 * Math.sin(t * Math.PI * 2), 2, dt);
  } else if (t < 1) {
    const before = (a.leapt - dt) / seconds;
    if (before < 0.9 && t >= 0.9) now.say({ kind: 'splash', animal: a, leaving: false });
    const own = a.young ? 0.72 : 1;
    a.up = damp(a.up, (Math.sin(t * Math.PI) * high - 0.012 * (high / 0.064)) * own, 14, dt);
    a.pitch = damp(a.pitch, Math.cos(t * Math.PI) * 0.95, 14, dt);
  } else if (a.kind === 'ray') {
    a.up = damp(a.up, 0, 9, dt);
    a.pitch = damp(a.pitch, 0, 6, dt);
  } else {
    // Mostly under, with its back just showing.
    a.up = damp(a.up, (-0.0055 - 0.0045 * wave) * (islanded ? a.size * 0.8 : 1), 3, dt);
    a.pitch = damp(a.pitch, 0.06 * Math.cos(time * 0.9 + a.seed * 30), 3, dt);
  }
  a.bank = damp(a.bank, -f.turning * 0.5, 2, dt);
  if (a.kind !== 'ray') return;
  a.under = damp(a.under, t < 0.93 && a.up > 0.002 ? 0 : spot.icy ? 2 : 1, t < 1 ? 16 : 3, dt);
  a.shine = damp(a.shine, isMeeting(a) ? 1 : 0, isMeeting(a) ? 9 : 1.2, dt);
}

/** On the wing: a flock in formation. */
export function fly(a: Animal, f: Family, now: Now) {
  const { dt, time, viewer } = now;
  const { size, pace } = KINDS.flyer;
  const grand = a.light[0];
  const span = size * f.large;
  const trek = isTrek(a, f);
  const waits = trek && viewer && apart(a.at, viewer) > LAGGING * 1.2;
  const waking = f.stage === 'home' ? 1 : 0;
  // A little bird that has to wait goes round and round until somebody catches up.
  const goal = trek ? f.middle : now.slot(f, a.index);
  const gap = apart(a.at, goal);
  const wants = waits ? turn(a.heading, a.at, 1.4) : gap > span * 4 ? towards(a.at, goal) : unit(plus(level(f.heading, a.at), towards(a.at, goal), gap / (span * 1.6)));
  const ahead = Math.sign(1.3 - Math.abs(between(level(f.heading, a.at), towards(a.at, goal), a.at)));
  const speed = pace * (trek ? 0.85 : clamp(1 + ((ahead * gap) / span) * 0.4, 0.55, 2.2));
  const from = a.heading;
  a.heading = turnTo(a.heading, level(wants, a.at), a.at, (waits ? 1.1 : 1.6 - 0.6 * grand) * dt);
  const turned = dt > 0 ? between(from, a.heading, a.at) / dt : 0;
  a.walk = damp(a.walk, speed / pace, 2.4, dt);
  const next = walk(a.at, a.heading, a.walk * pace * dt);
  a.at = next.at;
  giveRoom(a, f, () => span * 2.3, 1.1, now);
  a.heading = level(next.heading, a.at);
  const cruise = (trek ? 0.55 : 1) * ALOFT * (1 + 0.35 * grand) * (0.86 + 0.34 * seeded(f.nest, 5)) * (0.94 + 0.12 * waking) + 0.0035 * Math.sin(time * 0.5 + a.seed * 20)
    + (trek ? 0 : span * [0, 0.25, -0.5, 0.75, -0.9, 0.5, -0.2][a.index % 7]!);
  const before = a.up;
  a.up = damp(a.up, cruise, 0.7, dt);
  a.pitch = damp(a.pitch, dt > 0 ? clamp(((a.up - before) / dt / pace) * 0.9, -0.5, 0.7) : 0, 3, dt);
  // Hello, in the language of birds, is all the way over and round again.
  const roll = a.greeted >= 0 && a.greeted < 1.3 ? smoothstep(0.1, 1.2, a.greeted) * Math.PI * 2 : 0;
  a.bank = roll || damp(a.bank > Math.PI ? 0 : a.bank, clamp(-turned * 0.75, -0.8, 0.8), 3, dt);
}

/** From one blossom to the next, by no straight way, with a rest at each. After dark they fold up like the flowers do. */
export function flutter(a: Animal, f: Family, now: Now) {
  const { dt, time, ground, viewer } = now;
  const { size, pace } = KINDS[a.kind];
  const trek = isTrek(a, f), meeting = isMeeting(a);
  const dark = dusk(a, now);
  const waits = trek && !!viewer && apart(a.at, viewer) > LAGGING;
  a.until -= dt;
  if (trek) {
    a.mood = a.shy > 0 || waits ? 'rest' : 'walk';
    a.goal = onward(a, f, now);
  } else if (a.until < 0 || !a.goal || (a.mood === 'walk' && apart(a.at, a.goal) < size)) {
    a.mood = !a.goal || (a.mood === 'rest' && random() > dark * 0.9) || a.mood === 'graze' ? 'walk' : 'rest';
    a.until = a.mood === 'walk' ? 9 : 2.5 + random() * 5;
    // A blossom that nobody else is on, or on their way to.
    for (let i = 0; a.mood === 'walk' && i < 6; i++) {
      a.goal = walk(f.middle, turn(f.heading, f.middle, random() * Math.PI * 2), size * (1.5 + random() * 7)).at;
      if (livesOn(a.kind, ground(a.goal)) && f.members.every((o) => o === a || apart(o.mood === 'walk' ? o.goal ?? o.at : o.at, a.goal!) > size * 2.4)) break;
    }
  }
  const flying = meeting || waits || a.mood === 'walk';
  a.walk = damp(a.walk, flying ? 1 : 0, flying ? 5 : 2.2, dt);
  const weave = Math.sin(time * 2.3 + a.seed * 40) * 0.8 + Math.sin(time * 3.9 + a.seed * 71) * 0.4;
  // Hello is a turn or two round whoever said it, and anybody who has fallen behind is gone back for.
  const round = meeting || waits;
  const goal = round && viewer && (waits || apart(a.at, viewer) < 0.25) ? viewer : a.goal ?? f.middle;
  const wants = round ? turn(towards(a.at, goal), a.at, apart(a.at, goal) < size * 2.5 ? 1.5 : 0.5) : turn(towards(a.at, goal), a.at, weave * smoothstep(0, size * 4, apart(a.at, goal)));
  if (a.walk > 0.05) a.heading = turnTo(a.heading, wants, a.at, 3.2 * a.walk * dt);
  const next = walk(a.at, a.heading, pace * (trek ? 1.1 : 0.9 + 0.35 * Math.sin(time * 1.7 + a.seed * 23)) * a.walk * dt);
  a.at = next.at;
  a.heading = level(next.heading, a.at);
  if (flying) giveRoom(a, f, () => size * 1.8, 1.4, now);
  const high = size * (trek ? 1.5 : 1.9 + 1.1 * Math.sin(time * 0.8 + a.seed * 20) + 0.4 * Math.sin(time * 2.7 + a.seed * 33) + (meeting ? 1.2 : 0));
  const before = a.up;
  a.up = damp(a.up, flying ? high : size * 0.13, flying ? 1.6 : 2.4, dt);
  a.pitch = damp(a.pitch, dt > 0 ? clamp(((a.up - before) / dt / pace) * 0.6, -0.4, 0.5) * a.walk : 0, 4, dt);
  a.bank = damp(a.bank, weave * 0.22 * a.walk, 4, dt);
  a.shine = damp(a.shine, flying ? 0 : 0.25 + 0.75 * dark, 2, dt);
}

/** Seconds from one flash to the next. Everybody flashes together, or very nearly. */
const FLASH = 2.6;
/** Sparks over the grass: low and dim by day, and all alight as soon as it is dark. */
export function hover(a: Animal, f: Family, now: Now) {
  const { dt, time, viewer } = now;
  const { size, pace } = KINDS[a.kind];
  const own = (channel: number) => seeded(a.seed * 97, channel);
  const dark = dusk(a, now);
  const trek = isTrek(a, f), meeting = isMeeting(a);
  const waits = trek && (a.shy > 0 || (!!viewer && apart(a.at, viewer) > LAGGING));
  const far = size * (2 + 17 * Math.sqrt(own(1))) * (0.5 + 0.5 * dark) * (1 + 0.25 * Math.sin(time * 0.17 + a.seed * 31));
  const goal = trek ? (waits ? a.at : onward(a, f, now))
    : walk(f.middle, turn(f.heading, f.middle, own(2) * 6.283 + time * 0.05 * (own(3) - 0.5) + 0.7 * Math.sin(time * 0.21 + a.seed * 50)), far).at;
  const gap = apart(a.at, goal);
  a.walk = damp(a.walk, clamp(gap / (size * 3), 0, 1) * (trek ? 1.5 : 1), 3, dt);
  if (gap > 1e-5) a.heading = turnTo(a.heading, turn(towards(a.at, goal), a.at, Math.sin(time * 1.9 + a.seed * 60) * 0.6), a.at, 2.6 * dt);
  const next = walk(a.at, a.heading, pace * a.walk * dt);
  a.at = next.at;
  a.heading = level(next.heading, a.at);
  a.up = damp(a.up, size * (trek ? 3 : lerp(0.8, 1.8 + 7.5 * own(4), dark) + (0.5 + dark) * Math.sin(time * 0.8 + a.seed * 60)) + size * 3 * hop(a.greeted), 1.8, dt);
  a.pitch = 0;
  a.bank = damp(a.bank, 0.25 * Math.sin(time * 1.3 + a.seed * 40), 3, dt);
  const since = meeting ? a.greeted % 0.7 : (((time - a.seed * 0.3) % FLASH) + FLASH) % FLASH;
  const flash = smoothstep(0, 0.09, since) * Math.exp(-since * 2.6);
  a.shine = flash * (meeting || trek ? 1 : 0.15 + 0.85 * dark);
}

/** Through the clouds of a giant, sinking and rising again, and now and then right out of them. */
export function soar(a: Animal, f: Family, now: Now) {
  const { dt, time } = now;
  keepUp(a, f, now, 0.7, 0.34);
  a.leapt += dt;
  a.nextLeap -= dt;
  a.until -= dt;
  a.sang += dt;
  const { seconds, high, between: pause } = BREACH;
  if (now.hush) a.nextLeap = Math.max(a.nextLeap, 1 + a.index * 2);
  a.under = now.hush ? 1 : damp(a.under, 0, 1.5, dt);
  if (a.nextLeap <= 0 && a.leapt > seconds + 2) {
    a.leapt = 0;
    a.nextLeap = seconds + lerp(pause[0], pause[1], random()) * (a.young ? 0.7 : 1);
    now.say({ kind: 'splash', animal: a, leaving: true });
  }
  // They sing in turn, and never over one another.
  if (a.until < 0) {
    const others = f.members.some((o) => o !== a && o.sang < PHRASE * 0.7);
    // Only one of them sings to somebody they haven't met.
    const shy = !!now.hush && a.index !== 1;
    a.until = shy || others ? 1.5 + random() * 2 : now.hush ? lerp(...VERSES_APART, random()) : 9 + random() * 9;
    if (!shy && !others) { a.sang = 0; now.say({ kind: 'call', animal: a, quiet: !now.hush }); }
  }
  a.shine = a.sang < PHRASE ? smoothstep(0, 0.6, a.sang) * smoothstep(PHRASE, PHRASE * 0.4, a.sang) * (0.75 + 0.25 * Math.sin(a.sang * 5)) : 0;
  const t = a.leapt / seconds;
  const own = a.young ? 0.6 : 1;
  if (t < 1) {
    if ((a.leapt - dt) / seconds < 0.86 && t >= 0.86) now.say({ kind: 'splash', animal: a, leaving: false });
    a.up = damp(a.up, (Math.sin(t * Math.PI) * high - 0.02) * own, 5, dt);
    a.pitch = damp(a.pitch, Math.cos(t * Math.PI) * 0.62, 4, dt);
  } else if (now.hush) {
    a.up = damp(a.up, HIDDEN * (0.6 + 0.4 * own) + 0.004 * Math.sin(time * 0.3 + a.seed * 30), 0.9, dt);
    a.pitch = damp(a.pitch, 0, 0.9, dt);
  } else {
    // Mostly there is only a shape under the clouds, or a back that shows for a while. But they would like to know who has come.
    const slow = time * 0.2 + a.seed * 30;
    const curious = now.viewer ? smoothstep(NOSY * 2, NOSY, apart(a.at, now.viewer)) : 0;
    a.up = damp(a.up, lerp(-0.028 + 0.03 * Math.sin(slow), 0.014 + 0.016 * Math.sin(slow), curious) * own, 0.9, dt);
    a.pitch = damp(a.pitch, 0.13 * Math.cos(slow), 0.9, dt);
  }
  a.bank = damp(a.bank, -f.turning * 1.6, 1.2, dt);
}

/** Which of these each kind does. */
export const MOVES: Record<Creature, (a: Animal, f: Family, now: Now) => void> = {
  grazer: roam, beetle: roam, whale: swim, ray: swim, flyer: fly, petal: flutter, firefly: hover, skywhale: soar,
};
