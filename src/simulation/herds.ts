/**
 * Everyone who lives on the world being visited: where they are, where they
 * are going, and what they are up to. Only one world is ever lived out at a
 * time; the rest wait exactly as they were left.
 */
import type { Creature, Nest, Planet } from '../types/planet';
import { clamp, damp, easeOutBack, lerp, seeded, smoothstep } from '../utils/math';
import { apart, between, level, plus, towards, turn, turnTo, unit, walk, type Point } from '../utils/sphere';
import { KINDS, clearWay, findRefuge, livesOn, placeOf, seedOf, wayHome } from './creatures';
import type { Ground } from './ground';
import { supportsLife } from './terraforming';

/** Seconds from the first crack to standing there blinking, and for curling up again. */
export const HATCH_SECONDS = 3.4;
const CURL_SECONDS = 2.2;
/** How long somebody stops for when they have been said hello to. */
export const HELLO_SECONDS = 2.6;
/** How long an egg rocks for after a tap. */
export const ROCK_SECONDS = 1.5;
/** A little one waits for anybody who falls further behind than this. */
const LAGGING = 0.17;
/** Seconds a little one looks about it before it sets off for home, unless somebody says hello. */
const SHY = 9;
/** How close to its family a little one has to come before they wake. */
const HOME = 0.045;
/** Seconds without getting any further before a little one goes straight on, whatever is there. */
const PATIENCE = 5;
/** Nobody stands closer to the camera than this: they step aside to let the player see. */
const POLITE = 0.07;
/** The size of a little one next to a grown one. */
export const YOUNG = 0.6;
/** How high a flock flies, in world radii. */
const ALOFT = 0.052;
/** How long a whale is out of the water, and how long between leaps. */
const LEAP = 2.5;
const BETWEEN_LEAPS = [4.5, 11] as const;

export interface Animal {
  kind: Creature;
  /** Which of its world's nests it comes from, and its place in the family. The little one is always first. */
  nest: number;
  index: number;
  young: boolean;
  /** Size next to an ordinary grown one. */
  size: number;
  seed: number;
  tint: [number, number, number];
  at: Point;
  heading: Point;
  /** How briskly it walks, and how far its head is down; below 0 it is looking up. */
  walk: number;
  graze: number;
  mood: 'walk' | 'graze' | 'rest';
  /** Seconds until it thinks of something else to do. */
  until: number;
  /** 1 = curled up in its egg, 0 = out and about. */
  asleep: number;
  /** On its way out of its egg, rather than in. */
  waking: boolean;
  /** Seconds before it follows the others in or out of its egg. */
  dawdle: number;
  /** Seconds since its egg was tapped, and since somebody said hello. */
  rocked: number;
  greeted: number;
  /** Seconds before it sets off for home. */
  shy: number;
  /** Grows from 0 when it first appears, so that nobody pops into view. */
  grown: number;
  /** Height above the ground or sea in world radii, nose up, and lean to the right. */
  up: number;
  pitch: number;
  bank: number;
  /** Seconds since a whale last left the water. */
  leapt: number;
  nextLeap: number;
}

export interface Family {
  kind: Creature;
  nest: number;
  stage: Nest['stage'];
  place: Point;
  home: Point;
  /** The way there for the little one, a few steps at a time, and how far along it they are. */
  way: Point[];
  along: number;
  /** Seconds since they last got any further. */
  held: number;
  /** Where the middle of the family is, and which way they are all heading. */
  middle: Point;
  heading: Point;
  /** How sharply they are turning. */
  turning: number;
  members: Animal[];
  /** What the looks of its members are drawn from. */
  seed: number;
}

export type Happening =
  | { kind: 'hatched' | 'home' | 'woke'; animal: Animal }
  | { kind: 'splash'; animal: Animal; leaving: boolean }
  | { kind: 'call'; animal: Animal; quiet: boolean };

/** Where everybody keeps to, across and along, in body lengths. */
const POD = [[1.05, -0.55], [0, 0], [-2.5, -1.9]] as const;
const FLOCK = [[0.05, -2.6], [0, 0], [-1.9, -1.5], [2, -1.6], [-3.8, -3.1], [3.9, -3.2], [-5.7, -4.8]] as const;

const random = Math.random;

class Herds {
  planetId: string | null = null;
  families: Family[] = [];
  animals: Animal[] = [];
  /** What has happened since anybody last asked. */
  happenings: Happening[] = [];
  /** Counts up each time somebody comes or goes. */
  version = 0;
  private nests: readonly Nest[] | undefined;
  private ground: Ground | null = null;
  private time = 0;

  /** Brings a world to life for a visit, or follows what has changed on it since. */
  visit(planet: Planet, ground: Ground, warmth: number) {
    const moved = this.ground !== ground;
    this.ground = ground;
    if (this.planetId !== planet.id) this.leave();
    if (this.nests === planet.nests && this.planetId === planet.id) {
      if (moved) this.resettle();
      return;
    }
    const nests = planet.nests ?? [];
    const fresh = this.planetId !== planet.id;
    this.planetId = planet.id;
    this.nests = planet.nests;
    // A list that isn't just the old one and more is somebody else's.
    if (nests.length < this.families.length || this.families.some((f, i) => f.kind !== nests[i]!.kind || apart(f.place, placeOf(nests[i]!)) > 1e-3)) {
      this.families = [];
      this.animals = [];
    }
    const awake = supportsLife(planet, warmth);
    nests.forEach((n, i) => {
      const known = this.families[i];
      if (!known) this.families.push(this.settle(n, i, ground, awake, planet.seed));
      else if (known.stage !== n.stage) this.move(known, n.stage);
    });
    this.count();
    if (fresh) this.happenings = [];
  }

  leave() {
    this.planetId = null;
    this.nests = undefined;
    this.families = [];
    this.animals = [];
    this.happenings = [];
    this.version++;
  }

  private count() {
    this.animals = this.families.flatMap((f) => f.members);
    this.version++;
  }

  private settle(n: Nest, nest: number, ground: Ground, awake: boolean, seed: number): Family {
    const place = placeOf(n);
    const way = wayHome(ground, place, n.kind);
    const home = way.at(-1) ?? place;
    const heading = turn(towards(home, place), home, (seedOf(n) - 0.5) * 2);
    const family: Family = { kind: n.kind, nest, stage: n.stage, place, home, way, along: 0, held: 0, middle: home, heading, turning: 0, members: [], seed: seed + nest * 17 };
    family.members.push(this.create(family, 0));
    const little = family.members[0]!;
    if (n.stage !== 'home') { little.at = place; little.heading = towards(place, home); }
    little.asleep = n.stage === 'egg' || !awake ? 1 : 0;
    if (n.stage !== 'egg') this.gather(family, n.stage === 'home' && awake ? 0 : 1);
    return family;
  }

  /** The rest of the family, asleep in their eggs or already about. */
  private gather(f: Family, asleep: number) {
    for (let i = 1; i < KINDS[f.kind].many; i++) {
      const a = this.create(f, i);
      a.asleep = asleep;
      f.members.push(a);
    }
  }

  private create(f: Family, index: number): Animal {
    const own = (channel: number) => seeded(f.seed + index * 5.3, channel);
    const warm = (own(1) - 0.5) * 0.24;
    const light = 1 + (own(2) - 0.5) * 0.26;
    const young = index === 0;
    const { size } = KINDS[f.kind];
    return {
      kind: f.kind, nest: f.nest, index, young, seed: own(3), size: young ? YOUNG : 0.92 + own(4) * 0.24,
      tint: [light * (1 + warm), light, light * (1 - warm)],
      at: this.seat(f, index, size), heading: turn(f.heading, f.home, (own(5) - 0.5) * (f.kind === 'grazer' ? 5 : 0)),
      walk: 0, graze: 0, mood: 'rest', until: own(6) * 4, asleep: 0, waking: true, dawdle: 0, rocked: Infinity, greeted: Infinity, shy: 0, grown: -own(7) * 0.5,
      up: 0, pitch: 0, bank: 0, leapt: Infinity, nextLeap: 1 + own(8) * 8,
    };
  }

  /** Where each of them starts out: a herd in a loose ring, the others in formation. */
  private seat(f: Family, index: number, size: number): Point {
    if (f.kind !== 'grazer') return this.slot(f, index);
    const way = index * 2.4;
    const { at } = walk(f.home, turn(f.heading, f.home, way), size * (1.1 + Math.sqrt(index) * 1.15));
    return this.ground && !livesOn('grazer', this.ground(at)) ? walk(f.home, turn(f.heading, f.home, way), size * 0.7).at : at;
  }

  private slot(f: Family, index: number): Point {
    const [across, along] = (f.kind === 'whale' ? POD : FLOCK)[index] ?? [0, 0];
    const { size } = KINDS[f.kind];
    const span = f.kind === 'whale' ? size : size * 1.7;
    // Birds never keep quite still in the air, and no two of them drift together.
    const [sway, drift] = f.kind === 'flyer' ? [0.42 * Math.sin(this.time * 0.31 + index * 2.1), 0.5 * Math.sin(this.time * 0.23 + index * 1.3)] : [0, 0];
    const place = (close: number) => {
      const { at, heading } = walk(f.middle, f.heading, (along + drift) * span * close);
      return walk(at, turn(heading, at, -Math.PI / 2), (across + sway) * span * close).at;
    };
    if (f.kind === 'flyer' || !this.ground) return place(1);
    // Where the sea is narrow they swim closer together.
    const { ground } = this;
    return place([1, 0.7, 0.45].find((k) => livesOn(f.kind, ground(place(k)))) ?? 0.2);
  }

  private move(f: Family, stage: Nest['stage']) {
    if (f.members.length === 1) this.gather(f, 1);
    f.stage = stage;
    if (stage === 'home') f.members.forEach((a, i) => { a.dawdle = i ? 0.5 + i * 0.42 : 0; });
  }

  /** The land has changed under everybody: anyone left somewhere they can't be goes to the nearest place they can. */
  private resettle() {
    const { ground } = this;
    if (!ground) return;
    for (const f of this.families) {
      if (!livesOn(f.kind, ground(f.home))) { f.home = findRefuge(ground, f.home, f.kind); if (f.stage !== 'home') f.way.push(f.home); }
      if (!livesOn(f.kind, ground(f.middle)) || f.stage !== 'home') f.middle = f.home;
    }
  }

  /** Somebody said hello. Whoever is asleep only stirs. */
  hello(a: Animal) {
    if (a.asleep > 0.5) { a.rocked = 0; return; }
    a.greeted = 0;
    a.shy = Math.min(a.shy, HELLO_SECONDS);
    if (a.kind === 'whale') a.nextLeap = Math.min(a.nextLeap, 0.15);
  }

  /** The whole family answers, one after another. */
  chorus(a: Animal) {
    const f = this.families[a.nest];
    f?.members.forEach((m, i) => { if (m !== a && m.asleep < 0.5) m.greeted = -0.25 - i * 0.16; });
    if (a.kind === 'whale') f?.members.forEach((m, i) => { m.nextLeap = Math.min(m.nextLeap, 0.15 + i * 0.35); });
  }

  /**
   * `dt` is in seconds of their own time, and `viewer` is where somebody is standing among them, if anybody is.
   */
  advance(dt: number, time: number, planet: Planet, warmth: number, viewer: Point | null, camera: Point | null = null) {
    const { ground } = this;
    if (!ground || this.planetId !== planet.id) return;
    const mild = supportsLife(planet, warmth);
    this.time = time;
    for (const f of this.families) {
      const little = f.members[0]!;
      // Anyone on their way home gets there in the end, even if the warm weather doesn't last.
      if (f.stage === 'out' && little.asleep === 0 && apart(little.at, f.middle) < HOME + KINDS[f.kind].size)
        this.happenings.push({ kind: 'home', animal: little });
      this.lead(f, dt, time, ground);
      for (const a of f.members) {
        a.grown = Math.min(1, a.grown + dt * 1.1);
        a.rocked += dt;
        a.greeted += dt;
        a.shy -= dt;
        this.sleep(a, dt, mild, f);
        if (a.asleep > 0) { a.walk = damp(a.walk, 0, 6, dt); a.graze = damp(a.graze, 0, 6, dt); a.pitch = damp(a.pitch, 0, 4, dt); a.bank = damp(a.bank, 0, 4, dt); if (a.kind !== 'flyer') a.up = damp(a.up, 0, 4, dt); else a.up = Math.max(0, a.up - dt * 0.05); continue; }
        if (a.kind === 'grazer') { this.graze(a, f, dt, time, ground, viewer); if (camera && viewer) this.makeWay(a, dt, ground, viewer, camera); }
        else if (a.kind === 'whale') this.swim(a, f, dt, time, ground, viewer);
        else this.fly(a, f, dt, time, viewer);
      }
    }
  }

  private sleep(a: Animal, dt: number, mild: boolean, f: Family) {
    const wants = !mild || (a.young ? f.stage === 'egg' : f.stage !== 'home') ? 1 : 0;
    if (a.asleep === wants) {
      // Not all at the same moment, whichever way it goes next.
      if (a.dawdle <= 0) a.dawdle = a.young ? 0 : a.seed * 3.5;
      return;
    }
    if ((a.dawdle -= dt) > 0) return;
    const before = a.asleep;
    a.waking = !wants;
    a.asleep = clamp(a.asleep + (wants ? dt / CURL_SECONDS : -dt / HATCH_SECONDS), 0, 1);
    if (before === 1) this.happenings.push({ kind: 'hatched', animal: a });
    if (a.asleep === 0) { this.happenings.push({ kind: 'woke', animal: a }); a.greeted = a.young ? 0 : Infinity; a.shy = SHY; a.until = 1 + a.seed; }
  }

  /** The family as a whole wanders about its home, and turns away from wherever it can't go. */
  private lead(f: Family, dt: number, time: number, ground: Ground) {
    if (f.stage !== 'home' || f.members.some((a) => a.asleep > 0.5)) return;
    const { pace, size } = KINDS[f.kind];
    const range = f.kind === 'flyer' ? 0.42 : f.kind === 'whale' ? 0.3 : 0.2;
    const s = seeded(f.nest, 3) * 40;
    let wants = Math.sin(time * 0.11 + s) * 0.5 + Math.sin(time * 0.047 + s * 2) * 0.4;
    const away = apart(f.middle, f.home);
    if (away > range) wants = clamp(between(f.heading, towards(f.middle, f.home), f.middle) * 1.6, -1, 1);
    const ok = (angle: number, far: number) => livesOn(f.kind, ground(walk(f.middle, turn(f.heading, f.middle, angle), far).at));
    const ahead = f.kind === 'whale' ? 0.13 : 0.09;
    let slow = 1;
    if (f.kind !== 'flyer' && !(ok(0, ahead) && ok(0, ahead / 2))) {
      const left = [0.5, 1, 1.6].findIndex((a) => ok(a, ahead));
      const right = [0.5, 1, 1.6].findIndex((a) => ok(-a, ahead));
      wants = (left < 0 ? 9 : left) <= (right < 0 ? 9 : right) ? 1.6 : -1.6;
      slow = ok(0, size) ? 0.35 : 0;
    }
    const most = f.kind === 'flyer' ? 0.32 : f.kind === 'whale' ? 0.36 : 0.5;
    f.turning = damp(f.turning, wants * most, 1.4, dt);
    f.heading = turn(f.heading, f.middle, f.turning * dt);
    const next = walk(f.middle, f.heading, pace * (f.kind === 'grazer' ? 0.16 : 1) * slow * dt);
    f.middle = next.at;
    f.heading = level(next.heading, next.at);
  }

  /** Where a little one on its way home should make for next. */
  private onward(a: Animal, f: Family, dt: number, ground: Ground): Point {
    const { way } = f;
    f.held += dt;
    for (let i = Math.min(way.length - 1, f.along + 4); i >= f.along; i--)
      if (apart(a.at, way[i]!) < 0.028) { f.along = i + 1; f.held = 0; break; }
    const next = way[f.along] ?? f.middle;
    const further = way[f.along + 3];
    return further && clearWay(ground, a.at, further, a.kind) ? further : next;
  }
  /** Takes somebody a step of the way, unless there is something in the way. */
  private step(a: Animal, far: number, ground: Ground, trek = false, goal: Point | null = null) {
    if (goal) { const next = walk(a.at, towards(a.at, goal), far); a.at = next.at; a.heading = level(next.heading, a.at); return true; }
    if (far > 0) {
      const next = walk(a.at, a.heading, far);
      const ahead = walk(a.at, a.heading, far + (trek ? 0.012 : KINDS[a.kind].size * 0.7));
      if (livesOn(a.kind, ground(ahead.at)) || !livesOn(a.kind, ground(a.at))) { a.at = next.at; a.heading = next.heading; } else return false;
    }
    a.heading = level(a.heading, a.at);
    return true;
  }

  private graze(a: Animal, f: Family, dt: number, time: number, ground: Ground, viewer: Point | null) {
    const { size, pace } = KINDS.grazer;
    const meeting = a.greeted >= 0 && a.greeted < HELLO_SECONDS;
    const trek = a.young && f.stage === 'out';
    a.until -= dt;
    let turning = 1.5;
    let speed = pace;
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
      if (behind > LAGGING) { a.mood = 'rest'; wants = towards(a.at, viewer!); if (a.until < 0) { a.until = 3.2; a.greeted = 1.4; this.happenings.push({ kind: 'call', animal: a, quiet: false }); } } else {
        a.mood = 'walk';
        wants = turn(towards(a.at, this.onward(a, f, dt, ground)), a.at, Math.sin(time * 0.7 + a.seed * 9) * 0.16);
        turning = 2.4;
        speed = pace * 1.55;
      }
    } else {
      const strayed = apart(a.at, f.middle) > size * (2.2 + a.index * 0.35);
      if (a.until < 0) {
        const r = random();
        a.until = 2.5 + random() * 5;
        a.mood = strayed || r < 0.36 ? 'walk' : r > 0.62 && !a.young ? 'graze' : 'rest';
      }
      if (strayed) { wants = towards(a.at, f.middle); if (a.mood !== 'walk' && a.until > 1.5) a.until = 1.5; }
      if (a.young && a.mood === 'walk') speed = pace * 1.5;
    }
    a.walk = damp(a.walk, a.mood === 'walk' ? 1 : 0, 3, dt);
    const looksUp = meeting ? -0.32 * smoothstep(0, 0.3, a.greeted) * smoothstep(HELLO_SECONDS, HELLO_SECONDS - 0.5, a.greeted) : 0;
    a.graze = meeting ? damp(a.graze, looksUp, 9, dt) : damp(a.graze, a.mood === 'graze' ? 1 : 0, 2.2, dt);
    if (wants) a.heading = turnTo(a.heading, wants, a.at, turning * dt);
    else a.heading = turn(a.heading, a.at, Math.sin(time * 0.3 + a.seed * 40) * 0.12 * dt);
    // The land may have changed since it set off. It gets home all the same, paddling if it has to.
    if (!this.step(a, speed * a.walk * dt, ground, trek, trek && f.held > PATIENCE ? f.way[f.along] ?? f.middle : null)) a.heading = turn(a.heading, a.at, (a.seed > 0.5 ? 1 : -1) * (trek ? 0.6 : 1.9) * dt);
    for (const o of f.members) {
      if (o === a) continue;
      const gap = apart(a.at, o.at);
      const near = size * (a.size + o.size) * 0.62;
      if (gap > near || gap < 1e-6) continue;
      const pushed = walk(a.at, turn(towards(a.at, o.at), a.at, Math.PI), (near - gap) * 1.6 * dt).at;
      if (livesOn('grazer', ground(pushed))) a.at = pushed;
    }
    a.heading = level(a.heading, a.at);
    a.up = size * a.size * hop(a.greeted) * 0.55;
  }

  /** Steps out from between the camera and what it is looking at. */
  private makeWay(a: Animal, dt: number, ground: Ground, viewer: Point, camera: Point) {
    const gap = apart(a.at, camera);
    if (gap > POLITE) return;
    const ahead = towards(camera, viewer);
    const aside = gap < 1e-5 ? 1 : between(ahead, towards(camera, a.at), camera) >= 0 ? 1 : -1;
    const pace = 0.05 * (1.15 - gap / POLITE);
    const next = walk(a.at, turn(level(ahead, a.at), a.at, aside * 1.75), pace * dt);
    if (!livesOn('grazer', ground(next.at))) return;
    a.at = next.at;
    a.heading = turnTo(level(a.heading, a.at), level(next.heading, a.at), a.at, 3 * dt);
    a.walk = damp(a.walk, 1, 9, dt);
  }

  private swim(a: Animal, f: Family, dt: number, time: number, ground: Ground, viewer: Point | null) {
    const { size, pace } = KINDS.whale;
    const trek = a.young && f.stage === 'out';
    const waits = trek && viewer && apart(a.at, viewer) > LAGGING * 1.3;
    const goal = trek ? (waits ? f.way[f.along] ?? f.middle : this.onward(a, f, dt, ground)) : this.slot(f, a.index);
    const gap = apart(a.at, goal);
    // In step with the others once it is among them, and hurrying until then.
    const wants = gap > size * 1.2 ? towards(a.at, goal) : unit(plus(level(f.heading, a.at), towards(a.at, goal), gap / size));
    const behind = Math.sign(1.2 - Math.abs(between(level(f.heading, a.at), towards(a.at, goal), a.at)));
    // Alone, it swims slowly round the corners.
    const ahead = Math.max(0.12, Math.cos(between(a.heading, towards(a.at, goal), a.at)));
    const speed = waits ? 0 : pace * (trek ? 1.25 * ahead : clamp(1 + (behind * gap) / size * 0.7, 0.5, 1.9));
    a.heading = turnTo(a.heading, level(wants, a.at), a.at, (trek ? 1.8 : 0.9) * dt);
    a.walk = damp(a.walk, speed / pace, 2, dt);
    if (!this.step(a, a.walk * pace * dt, ground, trek, trek && f.held > PATIENCE ? goal : null)) a.heading = turn(a.heading, a.at, (a.seed > 0.5 ? 1 : -1) * (trek ? 0.5 : 1.2) * dt);
    a.leapt += dt;
    a.nextLeap -= dt;
    if (a.nextLeap <= 0 && a.leapt > LEAP + 0.4) {
      a.leapt = 0;
      a.nextLeap = LEAP + lerp(...BETWEEN_LEAPS, random()) * (a.young ? 0.6 : 1);
      this.happenings.push({ kind: 'splash', animal: a, leaving: true });
    }
    const t = a.leapt / LEAP;
    if (t < 1) {
      const before = (a.leapt - dt) / LEAP;
      if (before < 0.9 && t >= 0.9) this.happenings.push({ kind: 'splash', animal: a, leaving: false });
      const high = a.young ? 0.72 : 1;
      a.up = damp(a.up, (Math.sin(t * Math.PI) * 0.064 - 0.012) * high, 14, dt);
      a.pitch = damp(a.pitch, Math.cos(t * Math.PI) * 0.95, 14, dt);
    } else {
      // Mostly under, with its back just showing.
      a.up = damp(a.up, -0.0055 - 0.0045 * Math.sin(time * 0.9 + a.seed * 30), 3, dt);
      a.pitch = damp(a.pitch, 0.06 * Math.cos(time * 0.9 + a.seed * 30), 3, dt);
    }
    a.bank = damp(a.bank, -f.turning * 0.5, 2, dt);
  }

  private fly(a: Animal, f: Family, dt: number, time: number, viewer: Point | null) {
    const { size, pace } = KINDS.flyer;
    const trek = a.young && f.stage === 'out';
    const waits = trek && viewer && apart(a.at, viewer) > LAGGING * 1.2;
    const waking = f.stage === 'home' ? 1 : 0;
    // A little bird that has to wait goes round and round until somebody catches up.
    const goal = trek ? f.middle : this.slot(f, a.index);
    const gap = apart(a.at, goal);
    const wants = waits ? turn(a.heading, a.at, 1.4) : gap > size * 4 ? towards(a.at, goal) : unit(plus(level(f.heading, a.at), towards(a.at, goal), gap / (size * 1.6)));
    const ahead = Math.sign(1.3 - Math.abs(between(level(f.heading, a.at), towards(a.at, goal), a.at)));
    const speed = pace * (trek ? 0.85 : clamp(1 + ((ahead * gap) / size) * 0.4, 0.55, 2.2));
    const from = a.heading;
    a.heading = turnTo(a.heading, level(wants, a.at), a.at, (waits ? 1.1 : 1.6) * dt);
    const turned = dt > 0 ? between(from, a.heading, a.at) / dt : 0;
    a.walk = damp(a.walk, speed / pace, 2.4, dt);
    const next = walk(a.at, a.heading, a.walk * pace * dt);
    a.at = next.at;
    for (const o of f.members) {
      const close = apart(a.at, o.at);
      if (o === a || close > size * 2.3 || close < 1e-6) continue;
      a.at = walk(a.at, turn(towards(a.at, o.at), a.at, Math.PI), (size * 2.3 - close) * 1.1 * dt).at;
    }
    a.heading = level(next.heading, a.at);
    const cruise = (trek ? 0.55 : 1) * ALOFT * (0.86 + 0.34 * seeded(f.nest, 5)) * (0.94 + 0.12 * waking) + 0.0035 * Math.sin(time * 0.5 + a.seed * 20)
      + (trek ? 0 : size * [0, 0.25, -0.5, 0.75, -0.9, 0.5, -0.2][a.index % 7]!);
    const before = a.up;
    a.up = damp(a.up, cruise, 0.7, dt);
    a.pitch = damp(a.pitch, dt > 0 ? clamp(((a.up - before) / dt / pace) * 0.9, -0.5, 0.7) : 0, 3, dt);
    // Hello, in the language of birds, is all the way over and round again.
    const roll = a.greeted >= 0 && a.greeted < 1.3 ? smoothstep(0.1, 1.2, a.greeted) * Math.PI * 2 : 0;
    a.bank = roll || damp(a.bank > Math.PI ? 0 : a.bank, clamp(-turned * 0.75, -0.8, 0.8), 3, dt);
  }
}

/** Two happy hops, the second a little lower. */
export const hop = (since: number) => (since < 0.25 || since > 1.35 ? 0 : Math.sin(((since - 0.25) / 0.55) * Math.PI % Math.PI) * (since < 0.8 ? 1 : 0.6));

/** What there is to see of somebody and their egg, from how deeply asleep they are. */
export interface Showing {
  /** Size of the animal and of its egg, 0–1. */
  body: number;
  egg: number;
  /** How far cracks have run, and how far the top has come off, 0–1. */
  crack: number;
  open: number;
}
export function showing(a: Pick<Animal, 'asleep' | 'grown' | 'waking'>): Showing {
  const grown = a.grown <= 0 ? 0 : easeOutBack(a.grown);
  if (a.asleep >= 1) return { body: 0, egg: grown, crack: 0, open: 0 };
  if (a.asleep <= 0) return { body: grown, egg: 0, crack: 0, open: 0 };
  if (!a.waking) return { body: 1 - smoothstep(0.3, 0.75, a.asleep), egg: smoothstep(0.1, 0.65, a.asleep), crack: 0, open: 0 };
  const t = 1 - a.asleep;
  return {
    body: t < 0.38 ? 0 : easeOutBack(clamp((t - 0.38) / 0.34, 0, 1)),
    egg: 1 - smoothstep(0.8, 1, t), crack: smoothstep(0.02, 0.4, t), open: smoothstep(0.36, 0.62, t),
  };
}

export const herds = new Herds();
