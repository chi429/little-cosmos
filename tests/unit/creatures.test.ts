import { beforeEach, describe, expect, it } from 'vitest';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import {
  EGG_WARM_C, KINDS, MAX_FAMILIES, canLay, createNest, dwellers, expected, findHome, hatchingRange, isWarm, layEggs, livesOn, placeOf, settleEgg,
} from '../../src/simulation/creatures';
import { plant } from '../../src/scene/creatures/grass';
import type { Ground } from '../../src/simulation/ground';
import { surfaceTemperature } from '../../src/simulation/habitability';
import { CRACKS_AT, HATCHING_SECONDS, hatching, spinAt, viewAt } from '../../src/simulation/hatching';
import { HATCH_SECONDS, herds, showing, type Happening } from '../../src/simulation/herds';
import { createPlanet } from '../../src/simulation/planetFactory';
import { stroll } from '../../src/simulation/stroll';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Creature, Nest, Planet } from '../../src/types/planet';
import { apart, between, dot, level, spinForSun, towards, turn, turned, unit, walk } from '../../src/utils/sphere';

/** Broad continents and deep seas, with ice at the poles. */
const world: Ground = (p) => ({ above: Math.sin(p.x * 3.1 + 1) * 0.12 + Math.sin(p.z * 4.3 + p.y * 2) * 0.1, icy: Math.abs(p.y) > 0.86, lift: 0, cloud: 0 });
const allSea: Ground = () => ({ above: -0.2, icy: false, lift: 0, cloud: 0 });
const allLand: Ground = () => ({ above: 0.08, icy: false, lift: 0, cloud: 0 });
const view = unit({ x: 0.7, y: 0.2, z: 0.6 });
const living = (more: Partial<Planet> = {}) =>
  createPlanet('ocean', { id: 'here', distance: 1.2, life: 1, lifeSeeded: true, stability: 1, lights: 0.4, seed: 91, ...more });

/** Lets them get on with it, as the scene would, and says all that happened. */
function live(planet: Planet, ground: Ground, seconds: number, { warmth = 1, viewer = null as Parameters<typeof herds.advance>[4], each = () => {} } = {}) {
  const all: Happening[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    herds.visit(planet, ground, warmth);
    herds.advance(1 / 30, t, planet, warmth, viewer);
    for (const h of herds.happenings.splice(0)) {
      all.push(h);
      if (h.kind === 'home') planet = { ...planet, nests: planet.nests!.map((n, i) => (i === h.animal.nest ? { ...n, stage: 'home' } : n)) };
    }
    each();
  }
  return { planet, all };
}
const family = (kind: Creature, stage: Nest['stage'], ground: Ground = world) =>
  living({ nests: [createNest(kind, placeOf(layEggs(ground, view, [kind])[0]!), stage)] });
/** Everybody who can live on a world with land and sea. */
const SETTLERS: readonly Creature[] = ['grazer', 'whale', 'flyer', 'ray', 'petal', 'firefly'];

beforeEach(() => { herds.leave(); hatching.reset(); stroll.leave(); });

describe('getting about on a ball', () => {
  it('walks as far as it is told to, and back again', () => {
    const at = view;
    const heading = towards(at, { x: 0, y: 1, z: 0 });
    const there = walk(at, heading, 0.7);
    expect(apart(at, there.at)).toBeCloseTo(0.7, 6);
    const back = walk(there.at, turn(there.heading, there.at, Math.PI), 0.7);
    expect(apart(at, back.at)).toBeLessThan(1e-6);
  });

  it('turns by the angle asked for', () => {
    const heading = level({ x: 0, y: 1, z: 0 }, view);
    expect(between(heading, turn(heading, view, 0.6), view)).toBeCloseTo(0.6, 6);
    expect(dot(turn(heading, view, 0.6), view)).toBeCloseTo(0, 6);
  });

  it('finds when the sun rises over a place, however the world leans', () => {
    const sun = unit({ x: -0.4, y: 0, z: 0.9 });
    for (const lean of [0, 0.4, -0.9]) for (const high of [-0.13, 0.24]) {
      const place = unit({ x: 0.5, y: 0.3, z: -0.6 });
      const spin = spinForSun(place, sun, { spin: 0, lean, roll: 0.2 }, high);
      const height = (a: number) => Math.asin(dot(turned(place, { spin: a, lean, roll: 0.2 }, 'scene'), sun));
      expect(height(spin)).toBeCloseTo(high, 4);
      expect(height(spin + 0.01)).toBeGreaterThan(height(spin));
    }
  });
});

describe('eggs', () => {
  it('are laid along the shore, one for each kind that can live there', () => {
    const laid = layEggs(world, view);
    expect(laid.map((n) => n.kind)).toEqual(['grazer', 'whale', 'flyer']);
    for (const n of laid) {
      const spot = world(placeOf(n));
      expect(canLay(n.kind, spot)).toBe(true);
      expect(Math.abs(spot.above)).toBeLessThan(0.08);
      expect(dot(placeOf(n), view)).toBeGreaterThan(0.4); // where somebody will see them
    }
    for (const a of laid) for (const b of laid) if (a !== b) expect(apart(placeOf(a), placeOf(b))).toBeGreaterThan(0.2);
  });

  it('suit worlds that are all sea, or have hardly any', () => {
    expect(layEggs(allLand, view).map((n) => n.kind)).toEqual(['grazer', 'flyer']);
    expect(layEggs(allSea, view)).toEqual([]); // too deep everywhere for anyone to have come ashore
  });

  it('come once life has settled, and only once', () => {
    expect(expected(living(), 1)).toEqual(dwellers('ocean'));
    expect(expected(living({ life: 0.8 }), 1)).toEqual([]);
    expect(expected(living({ lights: 0 }), 1)).toEqual([]); // the first lights come first
    expect(expected(living({ lights: 0, water: 1, waterTarget: 1 }), 1)).toEqual(dwellers('ocean'));
    expect(expected(living({ nests: [] }), 1)).toEqual([]);
    expect(expected(living({ distance: 9 }), 1)).toEqual([]);
    expect(expected(createPlanet('gas', { life: 1 }), 1)).toEqual([]);
  });

  it('need to be warm, which is a little closer in than life itself does', () => {
    for (const warmth of [0.4, 1, 20]) {
      const [near, far] = hatchingRange(0.45, warmth);
      expect(near).toBeLessThan(far);
      for (const distance of [near, far]) expect(isWarm(living({ distance, atmosphere: 0.45 }), warmth)).toBe(true);
      expect(isWarm(living({ distance: far * 1.1, atmosphere: 0.45 }), warmth)).toBe(false);
      expect(surfaceTemperature({ distance: far, atmosphere: 0.45 }, warmth)).toBeGreaterThan(EGG_WARM_C);
    }
  });

  it('settle on the nearest place that suits them', () => {
    const sea = placeOf(layEggs(world, view).find((n) => n.kind === 'whale')!);
    expect(apart(settleEgg(world, sea, 'whale')!, sea)).toBeLessThan(1e-3);
    const land = settleEgg(world, sea, 'grazer', 0.5)!;
    expect(world(land).above).toBeGreaterThan(0);
    expect(settleEgg(allSea, sea, 'grazer')).toBeNull();
  });
});

describe('families', () => {
  it('live over the horizon from the egg, with a clear way there', () => {
    for (const { kind, place } of layEggs(world, view)) {
      const at = { x: place[0], y: place[1], z: place[2] };
      const home = findHome(world, at, kind);
      expect(livesOn(kind, world(home))).toBe(true);
      expect(apart(at, home)).toBeGreaterThan(0.2);
    }
  });

  it('can always be walked or swum to, however broken up the land is', () => {
    let trips = 0;
    const lost: string[] = [];
    for (let n = 1; n <= 40; n++) {
      const [a, b, c] = [n * 1.7, n * 2.9, n * 0.61];
      // Islands, lagoons and spits of sand, different on every world.
      const broken: Ground = (p) => ({
        above: 0.05 * Math.sin(p.x * 7 + a) + 0.05 * Math.sin(p.z * 9 + b + p.y * 3) + 0.045 * Math.sin(p.y * 15 + c + p.x * 6) + 0.03 * Math.sin(p.x * 27 - p.z * 21 + a), icy: Math.abs(p.y) > 0.86, lift: 0, cloud: 0,
      });
      for (const nest of layEggs(broken, view, ['grazer', 'whale'])) {
        herds.leave();
        const planet = living({ nests: [{ ...nest, stage: 'out' }] });
        // Now and then somebody cuts a corner, but never for long.
        let wet = 0;
        const { planet: after } = live(planet, broken, 60, { each: () => { const f = herds.families[0]!; if (f.stage === 'out' && f.held > 5) wet++; } });
        if (after.nests![0]!.stage !== 'home' || wet > 45) lost.push(`${nest.kind} on world ${n}: ${after.nests![0]!.stage}, straight through for ${wet}`);
        trips++;
      }
    }
    expect(lost).toEqual([]);
    expect(trips).toBeGreaterThan(60);
  }, 30_000);

  it('are still come home to when the sea has risen in between', () => {
    herds.leave();
    let sea = 0;
    const rising: Ground = (p) => { const s = world(p); return { ...s, above: s.above - sea }; };
    const planet = family('grazer', 'out', rising);
    live(planet, rising, 14);
    sea = 0.07;
    expect(live(planet, rising, 120).planet.nests![0]!.stage).toBe('home');
  });

  it('are not there until the egg hatches, and sleep until their little one comes home', () => {
    for (const kind of SETTLERS) {
      herds.leave();
      const egg = family(kind, 'egg');
      live(egg, world, 3);
      expect(herds.animals).toHaveLength(1);
      expect(herds.animals[0]!.asleep).toBe(1);
      const out = { ...egg, nests: egg.nests!.map((n) => ({ ...n, stage: 'out' as const })) };
      live(out, world, 2);
      expect(herds.animals).toHaveLength(KINDS[kind].many);
      expect(herds.animals.slice(1).every((a) => a.asleep === 1)).toBe(true);
      const { planet, all } = live(out, world, 90);
      expect(planet.nests![0]!.stage).toBe('home');
      expect(all.filter((h) => h.kind === 'home').length).toBeGreaterThan(0);
      expect(herds.animals.every((a) => a.asleep === 0)).toBe(true);
    }
  });

  it('wait for anybody who falls behind', () => {
    for (const kind of SETTLERS) {
      herds.leave();
      const out = family(kind, 'out');
      const start = placeOf(out.nests![0]!);
      const { planet } = live(out, world, 60, { viewer: start });
      expect(planet.nests![0]!.stage).toBe('out');
      expect(apart(herds.animals[0]!.at, start)).toBeLessThan(0.3);
    }
  });

  it('keep to where they can live, and never bump into each other', () => {
    for (const kind of SETTLERS) {
      herds.leave();
      let lost = 0;
      let bumps = 0;
      let checks = 0;
      const { size } = KINDS[kind];
      const settled = family(kind, 'home');
      live(settled, world, 12);
      live(settled, world, 90, { each: () => {
        for (const a of herds.animals) {
          checks++;
          if (!livesOn(kind, world(a.at))) lost++;
          // Those in the air can pass over one another.
          for (const o of herds.animals) if (o.index < a.index && Math.hypot(apart(a.at, o.at), a.up - o.up) < size * (kind === 'grazer' ? 0.7 : kind === 'firefly' ? 0.4 : 1)) bumps++;
        }
      } });
      const middle = herds.families[0]!.middle;
      expect([kind, lost / checks < 0.03, bumps / checks < 0.03]).toEqual([kind, true, true]);
      expect(Math.max(...herds.animals.map((a) => apart(a.at, middle)))).toBeLessThan(0.3);
    }
  });

  it('curl up in their eggs when it is too cold, and come out again when it is not', () => {
    const warm = family('grazer', 'home');
    live(warm, world, 4);
    const cold = { ...warm, distance: 6 };
    live(cold, world, 12);
    expect(herds.animals.every((a) => a.asleep === 1)).toBe(true);
    expect(herds.animals).toHaveLength(KINDS.grazer.many);
    live(warm, world, 14);
    expect(herds.animals.every((a) => a.asleep === 0)).toBe(true);
  });

  it('look up and hop when somebody says hello, and stop what they were doing', () => {
    const planet = family('grazer', 'home');
    live(planet, world, 5);
    const [little] = herds.animals;
    herds.hello(little!);
    let high = 0;
    let highest = 0;
    live(planet, world, 1.6, { viewer: view, each: () => { high = Math.max(high, little!.up); highest = Math.min(highest, little!.graze); } });
    expect(high).toBeGreaterThan(0.004);
    expect(highest).toBeLessThan(-0.2);
  });

  it('leap when a whale is greeted, and splash both ways', () => {
    const planet = family('whale', 'home');
    live(planet, world, 20);
    const whale = herds.animals[1]!;
    herds.hello(whale);
    let high = 0;
    const { all } = live(planet, world, 4, { each: () => { high = Math.max(high, whale.up); } });
    expect(high).toBeGreaterThan(0.04);
    expect(all.filter((h) => h.kind === 'splash' && h.animal === whale).map((h) => h.kind === 'splash' && h.leaving)).toEqual(expect.arrayContaining([true, false]));
  });

  it('always show either the egg or whoever was in it', () => {
    for (const waking of [true, false]) for (let asleep = 0; asleep <= 1; asleep += 0.02) {
      const { body, egg } = showing({ asleep, grown: 1, waking });
      expect(Math.max(body, egg)).toBeGreaterThan(0.45);
    }
  });
});

describe('the first egg to hatch', () => {
  const sun = unit({ x: -1, y: 0, z: 0.2 });
  const stance = { spin: 2.4, lean: 0.3, roll: 0.1 };
  it('waits for the sun, and never spins the world right round', () => {
    const place = unit({ x: 0.4, y: 0.3, z: 0.8 });
    hatching.begin('here', 0, place, walk(place, level({ x: 1, y: 0, z: 0 }, place), 0.4).at, sun, stance);
    const c = hatching.current!;
    const height = () => Math.asin(dot(turned(place, { ...stance, spin: spinAt(c) }, 'scene'), sun));
    expect(spinAt(c)).toBeCloseTo(stance.spin, 5);
    let cracked = 0;
    let last = spinAt(c);
    for (let t = 0; t < HATCHING_SECONDS + 0.1; t += 0.05) {
      if (hatching.advance(0.05).cracks) cracked = c.age;
      expect(Math.abs(spinAt(c) - last)).toBeLessThan(0.2);
      last = spinAt(c);
      if (c.age > 3.2 && c.age < 3.3) expect(height()).toBeLessThan(-0.08);
    }
    expect(cracked).toBeCloseTo(CRACKS_AT, 1);
    expect(height()).toBeGreaterThan(0.15);
    // It begins by looking towards the sun and ends well round to one side.
    expect(Math.abs(between(c.facing, viewAt(c).facing, place))).toBeGreaterThan(1);
  });
});

describe('going down to a world', () => {
  it('travels as it is dragged, and turns', () => {
    stroll.arrive('here', view, level({ x: 0, y: 1, z: 0 }, view));
    const { at, facing } = stroll;
    stroll.drag(0, 0.5, 0.016);
    expect(apart(at, stroll.at)).toBeGreaterThan(0.1);
    expect(dot(towards(at, stroll.at), facing)).toBeGreaterThan(0.99);
    const before = stroll.facing;
    stroll.drag(0.3, 0, 0.016);
    expect(Math.abs(between(before, stroll.facing, stroll.at))).toBeGreaterThan(0.3);
  });

  it('gets where it is going, facing the right way', () => {
    stroll.arrive('here', view, level({ x: 0, y: 1, z: 0 }, view));
    const to = walk(view, level({ x: 1, y: 0, z: 0 }, view), 1.2).at;
    const facing = level({ x: 0, y: 0, z: 1 }, to);
    stroll.go(to, facing);
    for (let t = 0; t < 5; t += 0.02) stroll.advance(0.02);
    expect(apart(stroll.at, to)).toBeLessThan(1e-4);
    expect(dot(stroll.facing, facing)).toBeGreaterThan(0.999);
  });

  it('steps back to fit the whole herd in the picture, and returns afterwards', () => {
    herds.visit(living({ nests: [createNest('grazer', view, 'home')] }), allLand, 1);
    const { members } = herds.families[0]!;
    expect(members).toHaveLength(KINDS.grazer.many);
    /** The furthest to one side that anybody is, as a slope from the middle of the view. */
    const widest = (tall: boolean) => {
      const { back, up } = stroll.stance(tall);
      const eye = walk(stroll.at, turn(stroll.facing, stroll.at, Math.PI), back).at;
      const right = turn(stroll.facing, stroll.at, -Math.PI / 2);
      return Math.max(...members.map((a) => {
        const to = [a.at.x - eye.x * (1 + up), a.at.y - eye.y * (1 + up), a.at.z - eye.z * (1 + up)] as const;
        const across = Math.abs(to[0] * right.x + to[1] * right.y + to[2] * right.z);
        return across / Math.sqrt(to[0] ** 2 + to[1] ** 2 + to[2] ** 2 - across ** 2);
      }));
    };
    for (const frame of [{ high: 0.2, wide: 0.55, tall: false }, { high: 0.25, wide: 0.22, tall: true }]) {
      stroll.arrive('here', members[0]!.at, level({ x: 0, y: 1, z: 0 }, members[0]!.at), 0.1);
      stroll.follow(members[0]!);
      expect(widest(frame.tall)).toBeGreaterThan(frame.wide);
      for (let t = 0; t < 6; t += 0.02) { stroll.behold(members, frame); stroll.advance(0.02); }
      expect(widest(frame.tall)).toBeLessThan(frame.wide);
      expect(stroll.reach).toBeLessThan(0.98);
      // Afterwards it goes back to whoever it was with, as close as before.
      for (let t = 0; t < 6; t += 0.02) { stroll.behold(null, frame); stroll.advance(0.02); }
      expect(stroll.reach).toBeCloseTo(0.1, 2);
      expect(apart(stroll.at, members[0]!.at)).toBeLessThan(1e-3);
    }
  });
});

describe('saving', () => {
  const reopen = (planets: Planet[]) => {
    useUniverse.getState().replace({ ...initialUniverse(), planets });
    return parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.planets;
  };
  it('remembers every egg and family', () => {
    const nests = layEggs(world, view).map((n, i) => ({ ...n, stage: (['egg', 'out', 'home'] as const)[i]! }));
    const [saved] = reopen([living({ nests })]);
    expect(saved!.nests!.map((n) => [n.kind, n.stage])).toEqual(nests.map((n) => [n.kind, n.stage]));
    saved!.nests!.forEach((n, i) => expect(apart(placeOf(n), placeOf(nests[i]!))).toBeLessThan(1e-3));
  });

  it('opens older games, where nobody had laid any', () => {
    const [saved] = reopen([living()]);
    expect(saved).not.toHaveProperty('nests');
    expect(reopen([living({ nests: [] })])[0]!.nests).toEqual([]);
  });

  it('leaves out nests that make no sense, and any too many', () => {
    const good = createNest('whale', view);
    const bad = [{ kind: 'dragon', place: [1, 0, 0] }, { kind: 'whale', place: [0, 0, 0] }, { kind: 'whale', place: [1, null, 0] }, 7, null, { kind: 'flyer' }];
    const [saved] = reopen([living({ nests: [...bad, ...Array.from({ length: 9 }, () => good)] as Nest[] })]);
    expect(saved!.nests).toHaveLength(MAX_FAMILIES);
    expect(reopen([living({ nests: [{ ...good, stage: 'flown' as never }] })])[0]!.nests![0]!.stage).toBe('egg');
  });

  it('knows how long an egg takes', () => expect(HATCH_SECONDS).toBeLessThan(5));
});

describe('a meadow', () => {
  const places = [[0, 0, 1], [1, 1, 1], [1, 0.98, 0.2], [-0.7, 0.71, 0.01], [0.3, -1, 0.4]].map(([x, y, z]) => unit({ x: x!, y: y!, z: z! }));
  it('is as thick wherever on a world somebody stands, and never runs out', () => {
    for (const at of places) {
      const into = new Float32Array(17000 * 4);
      const n = plant(at, into);
      expect(n).toBeGreaterThan(14500);
      expect(n).toBeLessThan(17000);
      // The same share of it grows in each quarter, whichever way they look.
      const ahead = level({ x: 0.31, y: 0.93, z: 0.19 }, at);
      const quarters = [0, 0, 0, 0];
      for (let i = 0; i < n; i++) {
        const p = { x: into[i * 4]!, y: into[i * 4 + 1]!, z: into[i * 4 + 2]! };
        quarters[Math.floor((between(ahead, towards(at, p), at) + Math.PI) / (Math.PI / 2)) % 4]!++;
      }
      for (const q of quarters) expect(q / n).toBeCloseTo(0.25, 1);
    }
  });
  it('grows in the same places for somebody who comes by again', () => {
    const [a, b] = [new Float32Array(6200 * 4), new Float32Array(6200 * 4)];
    plant(places[1]!, a);
    plant(places[1]!, b);
    expect(a).toEqual(b);
  });
});
