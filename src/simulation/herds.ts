/**
 * Everyone who lives on the world being visited: where they are, where they
 * are going, and what they are up to. Only one world is ever lived out at a
 * time; the rest wait exactly as they were left.
 */
import type { Nest, Planet, PlanetType } from '../types/planet';
import { clamp, damp, seeded } from '../utils/math';
import { apart, between, level, towards, turn, turnTo, walk, type Point } from '../utils/sphere';
import { CURL_SECONDS, FORMATION, HATCH_SECONDS, HELLO_SECONDS, WAYS, YOUNG, largeness, type Animal, type Family, type Happening } from './animals';
import { KINDS, belongs, findRefuge, livesOn, placeOf, seedOf, thrives, wayHome } from './creatures';
import type { Ground } from './ground';
import { MOVES, makeWay, type Hush, type Now } from './moves';
import { natureOf } from './nature';

export * from './animals';

/** Seconds a little one looks about it before it sets off for home, unless somebody says hello. */
const SHY = 9;
/** How close to its family a little one has to come before they wake. */
const HOME = 0.045;
/** How far down in the clouds a sky whale is, until it notices that somebody has come. */
const DEEP = -0.045;
/** Those who stay up in the air however sleepy they are, until they have come gently down. */
const FLOATS = new Set(['flyer', 'petal', 'firefly']);

/** Settling down to sleep, wherever they are. */
function rest(a: Animal, dt: number) {
  a.walk = damp(a.walk, 0, 6, dt);
  a.graze = damp(a.graze, 0, 6, dt);
  a.shine = damp(a.shine, 0, 4, dt);
  a.pitch = damp(a.pitch, 0, 4, dt);
  a.bank = damp(a.bank, 0, 4, dt);
  a.stride = 1;
  a.up = FLOATS.has(a.kind) ? Math.max(0, a.up - dt * 0.05) : damp(a.up, 0, 4, dt);
}

class Herds {
  planetId: string | null = null;
  families: Family[] = [];
  animals: Animal[] = [];
  /** What has happened since anybody last asked. */
  happenings: Happening[] = [];
  /** Counts up each time somebody comes or goes. */
  version = 0;
  /** Set while those in the clouds would rather not be seen. */
  hush: Hush | null = null;
  /** Says where somebody is while a big moment is telling them, and null for everybody else. */
  led: ((a: Animal) => Partial<Animal> | null) | null = null;
  private nests: readonly Nest[] | undefined;
  private type: PlanetType | null = null;
  private ground: Ground | null = null;
  private time = 0;

  /** Brings a world to life for a visit, or follows what has changed on it since. */
  visit(planet: Planet, ground: Ground, warmth: number) {
    const moved = this.ground !== ground;
    this.ground = ground;
    if (this.planetId !== planet.id) this.leave();
    const changed = this.type !== planet.type;
    this.type = planet.type;
    if (this.nests === planet.nests && this.planetId === planet.id && !changed) {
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
    nests.forEach((n, i) => {
      const known = this.families[i];
      const here = belongs(n.kind, planet.type);
      // Nobody is out on a world of the wrong sort. They are all still there when it is changed back.
      if (!known || here !== known.members.length > 0) this.families[i] = this.settle(n, i, ground, here, thrives(n.kind, planet, warmth), planet.seed);
      else if (known.stage !== n.stage) this.move(known, n.stage);
    });
    if (moved && !fresh) this.resettle();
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

  private settle(n: Nest, nest: number, ground: Ground, here: boolean, awake: boolean, seed: number): Family {
    const place = placeOf(n);
    const way = here ? wayHome(ground, place, n.kind) : [];
    const nature = natureOf(n.kind, n.raised);
    const home = way.at(-1) ?? place;
    const heading = turn(towards(home, place), home, (seedOf(n) - 0.5) * 2);
    const family: Family = { kind: n.kind, nest, stage: n.stage, place, home, way, along: 0, held: 0, middle: home, heading, turning: 0, members: [], seed: seed + nest * 17, nature, large: largeness(n.kind, nature) };
    if (!here) return family;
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
    const { nature: n } = f;
    // No two of a family are shaped quite alike.
    const more = 0.9 + own(9) * 0.2;
    return {
      kind: f.kind, nest: f.nest, index, young, seed: own(3), size: (young ? YOUNG : 0.92 + own(4) * 0.24) * f.large,
      tint: [light * (1 + warm), light, light * (1 - warm)],
      form: [n.tall * more, n.wide * more, n.fur * more, n.ears * more], light: [n.grand, n.dark, n.pale],
      at: this.seat(f, index, size * f.large), heading: turn(f.heading, f.home, (own(5) - 0.5) * (FORMATION[f.kind] ? 0 : 5)),
      walk: 0, graze: 0, mood: 'rest', until: own(6) * 4, goal: null, asleep: 0, waking: true, dawdle: 0, rocked: Infinity, greeted: Infinity, sang: Infinity, shy: 0, grown: -own(7) * 0.5,
      up: f.kind === 'skywhale' ? DEEP : 0, pitch: 0, bank: 0, leapt: Infinity, nextLeap: 1 + own(8) * 8, stride: 1, shine: 0, under: f.kind === 'ray' ? 1 : 0, tile: -1,
    };
  }

  /** Where each of them starts out: a herd in a loose ring, and those with a formation in that. */
  private seat(f: Family, index: number, size: number): Point {
    if (FORMATION[f.kind]) return this.slot(f, index);
    const way = index * 2.4;
    const { at } = walk(f.home, turn(f.heading, f.home, way), size * (1.1 + Math.sqrt(index) * 1.15));
    return this.ground && !livesOn(f.kind, this.ground(at)) ? walk(f.home, turn(f.heading, f.home, way), size * 0.7).at : at;
  }

  private readonly slot = (f: Family, index: number): Point => {
    const { places, span: wide, sways } = FORMATION[f.kind]!;
    const [across, along] = places[index] ?? [0, 0];
    const span = KINDS[f.kind].size * f.large * wide;
    // Birds never keep quite still in the air, and no two of them drift together.
    const [sway, drift] = sways ? [0.42 * Math.sin(this.time * 0.31 + index * 2.1), 0.5 * Math.sin(this.time * 0.23 + index * 1.3)] : [0, 0];
    const place = (close: number) => {
      const { at, heading } = walk(f.middle, f.heading, (along + drift) * span * close);
      return walk(at, turn(heading, at, -Math.PI / 2), (across + sway) * span * close).at;
    };
    const { ground } = this;
    if (f.kind === 'flyer' || !ground) return place(1);
    // Where the sea is narrow they swim closer together.
    return place([1, 0.7, 0.45, 0.2].find((k) => livesOn(f.kind, ground(place(k)))) ?? 0);
  };

  private move(f: Family, stage: Nest['stage']) {
    f.stage = stage;
    if (!f.members.length) return;
    if (f.members.length === 1) this.gather(f, 1);
    if (stage === 'home') f.members.forEach((a, i) => { a.dawdle = i ? 0.5 + i * 0.42 : 0; });
  }

  /** The land has changed under everybody: anyone left somewhere they can't be goes to the nearest place they can. */
  private resettle() {
    const { ground } = this;
    if (!ground) return;
    for (const f of this.families) {
      if (!f.members.length) continue;
      if (!livesOn(f.kind, ground(f.home))) { f.home = findRefuge(ground, f.home, f.kind); if (f.stage !== 'home') f.way.push(f.home); }
      if (!livesOn(f.kind, ground(f.middle)) || f.stage !== 'home') f.middle = f.home;
    }
  }

  /** The largest of those who sing in the clouds here, if anybody does. */
  get singer(): Animal | undefined { return this.families.find((f) => f.kind === 'skywhale')?.members[1]; }
  /** Sings now, whoever's turn it was. */
  sing(a: Animal) {
    a.sang = 0;
    a.until = 7;
    this.happenings.push({ kind: 'call', animal: a, quiet: false });
  }
  /** Whoever is in a picture that is being looked at stays in it. */
  keepStill(all: readonly Animal[]) { for (const a of all) if (a.leapt > 9) a.nextLeap = Math.max(a.nextLeap, 1.5); }
  /** Nobody is telling a family where to be any more, and they go on from where they are. */
  goOn(nest: number) {
    const f = this.families[nest];
    const first = f?.members[1] ?? f?.members[0];
    if (!f || !first) return;
    f.middle = first.at;
    f.heading = level(first.heading, first.at);
    f.turning = 0;
    f.members.forEach((a, i) => { a.leapt = Infinity; a.nextLeap = 9 + i * 5; a.until = 5 + i * 5; });
  }

  /** Somebody said hello. Whoever is asleep only stirs. */
  hello(a: Animal) {
    if (a.asleep > 0.5) { a.rocked = 0; return; }
    a.greeted = 0;
    a.shy = Math.min(a.shy, HELLO_SECONDS);
    this.answer(a, 0);
  }

  /** The whole family answers, one after another. */
  chorus(a: Animal) {
    this.families[a.nest]?.members.forEach((m, i) => {
      if (m === a || m.asleep >= 0.5) return;
      m.greeted = -0.25 - i * 0.16;
      this.answer(m, i);
    });
  }

  /** What each of them does about a hello, besides turning round to look. */
  private answer(a: Animal, turn: number) {
    if (a.kind === 'whale' || a.kind === 'ray') a.nextLeap = Math.min(a.nextLeap, 0.15 + turn * 0.35);
    else if (a.kind === 'skywhale') { a.sang = -turn * 1.4; a.until = Math.max(a.until, 8); a.nextLeap = Math.min(a.nextLeap, 1.6 + turn * 2.2); }
    else if (a.kind === 'beetle' && a.tile >= 0) { a.shine = 1; this.happenings.push({ kind: 'ring', animal: a, tile: a.tile }); }
  }

  /**
   * `dt` is in seconds of their own time, `viewer` is where somebody is standing among them, if anybody is, and
   * `sun` is the way to the star.
   */
  advance(dt: number, time: number, planet: Planet, warmth: number, viewer: Point | null, camera: Point | null = null, sun: Point | null = null) {
    const { ground } = this;
    if (!ground || this.planetId !== planet.id) return;
    this.time = time;
    const now: Now = { dt, time, ground, viewer, camera, sun, hush: this.hush, slot: this.slot, say: (h) => this.happenings.push(h) };
    for (const f of this.families) {
      const little = f.members[0];
      if (!little) continue;
      const mild = thrives(f.kind, planet, warmth);
      // Anyone on their way home gets there in the end, even if the warm weather doesn't last.
      if (f.stage === 'out' && little.asleep === 0 && apart(little.at, f.middle) < HOME + KINDS[f.kind].size)
        this.happenings.push({ kind: 'home', animal: little });
      this.lead(f, dt, time, ground);
      for (const a of f.members) {
        const told = this.led?.(a);
        if (told) { Object.assign(a, told, { walk: 1, grown: 1, asleep: 0 }); a.greeted += dt; continue; }
        a.grown = Math.min(1, a.grown + dt * 1.1);
        a.rocked += dt;
        a.greeted += dt;
        a.shy -= dt;
        this.sleep(a, dt, mild, f);
        if (a.asleep > 0) { rest(a, dt); continue; }
        MOVES[a.kind](a, f, now);
        if (a.kind === 'grazer' || a.kind === 'beetle') makeWay(a, now);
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
    if (a.asleep === 0) { this.happenings.push({ kind: 'woke', animal: a }); a.greeted = a.young ? 0 : Infinity; a.shy = SHY; a.until = 1 + a.seed; a.goal = null; }
  }

  /** The family as a whole wanders about its home, and turns away from wherever it can't go. */
  private lead(f: Family, dt: number, time: number, ground: Ground) {
    if (f.stage !== 'home' || f.members.some((a) => a.asleep > 0.5)) return;
    const { pace, size } = KINDS[f.kind];
    if (this.hush?.round && f.kind === 'skywhale') {
      // Round and round whoever has found them, and a little closer each time they are sung to.
      const { round, far } = this.hush;
      const off = clamp((apart(f.middle, round) - far) / (far * 0.6), -1, 1);
      f.heading = turnTo(f.heading, turn(towards(f.middle, round), f.middle, (Math.PI / 2) * (off - 1)), f.middle, 0.9 * dt);
      const next = walk(f.middle, f.heading, pace * (1 + 1.6 * Math.abs(off)) * dt);
      f.middle = next.at;
      f.heading = level(next.heading, next.at);
      return;
    }
    const { range, turns, drift, ahead } = WAYS[f.kind];
    const s = seeded(f.nest, 3) * 40;
    let wants = Math.sin(time * 0.11 + s) * 0.5 + Math.sin(time * 0.047 + s * 2) * 0.4;
    const away = apart(f.middle, f.home);
    if (away > range) wants = clamp(between(f.heading, towards(f.middle, f.home), f.middle) * 1.6, -1, 1);
    // Whales look for water that is wide enough for all of them.
    const broad = f.kind === 'whale' ? size * f.large * 0.8 : 0;
    const ok = (angle: number, far: number, wide = broad) => {
      const { at, heading } = walk(f.middle, turn(f.heading, f.middle, angle), far);
      return [0, ...(wide ? [wide, -wide] : [])].every((aside) => livesOn(f.kind, ground(aside ? walk(at, turn(heading, at, (Math.PI / 2) * Math.sign(aside)), Math.abs(aside)).at : at)));
    };
    let slow = 1;
    if (ahead && !(ok(0, ahead) && ok(0, ahead / 2))) {
      const left = [0.5, 1, 1.6].findIndex((a) => ok(a, ahead));
      const right = [0.5, 1, 1.6].findIndex((a) => ok(-a, ahead));
      wants = (left < 0 ? 9 : left) <= (right < 0 ? 9 : right) ? 1.6 : -1.6;
      slow = ok(0, size, 0) ? 0.35 : 0;
    }
    f.turning = damp(f.turning, wants * turns, 1.4, dt);
    f.heading = turn(f.heading, f.middle, f.turning * dt);
    const next = walk(f.middle, f.heading, pace * drift * slow * dt);
    if (!livesOn(f.kind, ground(next.at))) {
      // It stays where it is until it has found a way round, or goes home if it can't be here either.
      if (!livesOn(f.kind, ground(f.middle))) f.middle = walk(f.middle, towards(f.middle, f.home), Math.min(away, pace * 2 * dt)).at;
      f.heading = level(f.heading, f.middle);
      return;
    }
    f.middle = next.at;
    f.heading = level(next.heading, next.at);
  }
}

export const herds = new Herds();
