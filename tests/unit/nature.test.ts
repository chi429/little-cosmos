import { beforeEach, describe, expect, it } from 'vitest';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import type { Happening } from '../../src/simulation/animals';
import {
  CREATURES, KINDS, belongs, createNest, dwellers, expected, isWarm, layEggs, layNear, layingAgain, placeOf, thrives,
} from '../../src/simulation/creatures';
import { FACES, KNOCKS, facesOf, gemGround, outlines, ringing } from '../../src/simulation/crystal';
import { PAGES, countMet, knows, metId, pageOf } from '../../src/simulation/fieldGuide';
import { cloudTops, type Ground } from '../../src/simulation/ground';
import { distanceForTemperature, surfaceTemperature } from '../../src/simulation/habitability';
import { herds } from '../../src/simulation/herds';
import { natureOf, sortOf, unlike, upbringing } from '../../src/simulation/nature';
import { createPlanet } from '../../src/simulation/planetFactory';
import { createStar } from '../../src/simulation/stars';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Creature, Planet, PlanetType, Upbringing } from '../../src/types/planet';
import { apart, dot, unit, type Point } from '../../src/utils/sphere';

const MILD: Upbringing = { size: 1, warm: 19, air: 0.45, water: 0.6, light: 0 };
const like = (more: Partial<Upbringing>): Upbringing => ({ ...MILD, ...more });
const view = unit({ x: 0.7, y: 0.2, z: 0.6 });
const world: Ground = (p) => ({ above: Math.sin(p.x * 3.1 + 1) * 0.12 + Math.sin(p.z * 4.3 + p.y * 2) * 0.1, icy: Math.abs(p.y) > 0.86, lift: 0, cloud: 0 });
/** The same, frozen over from pole to pole. */
const frozen: Ground = (p) => ({ ...world(p), icy: true });
const living = (more: Partial<Planet> = {}, type: PlanetType = 'ocean') =>
  createPlanet(type, { id: 'here', distance: 1.2, life: 1, lifeSeeded: true, stability: 1, lights: 0.4, seed: 91, ...more });

function live(planet: Planet, ground: Ground, seconds: number, { sun = null as Point | null, viewer = null as Point | null, each = () => {} } = {}) {
  const all: Happening[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    herds.visit(planet, ground, 1);
    herds.advance(1 / 30, t, planet, 1, viewer, null, sun);
    all.push(...herds.happenings.splice(0));
    each();
  }
  return all;
}
beforeEach(() => { herds.leave(); ringing.reset(); });

describe('who hatches', () => {
  it('depends on the world, for the reasons in the plan', () => {
    expect(sortOf('grazer', like({}))).toBe('lanternhorn');
    expect(sortOf('grazer', like({ size: 0.4 }))).toBe('moonhopper');
    expect(sortOf('grazer', like({ size: 1.8 }))).toBe('trundler');
    expect(sortOf('grazer', like({ warm: 3 }))).toBe('humfluff');
    expect(sortOf('grazer', like({ warm: 41 }))).toBe('fan-ear');
    expect(sortOf('grazer', like({ light: -1 }))).toBe('duskeye');
    expect(sortOf('grazer', like({ light: 1 }))).toBe('parasol-tail');
    expect(sortOf('whale', like({ water: 0.97 }))).toBe('island-whale');
    expect(sortOf('flyer', like({ air: 0.95 }))).toBe('cloudsail');
    expect(sortOf('ray', like({ warm: -40 }))).toBe('underglow');
    expect(sortOf('ray', like({ warm: 26 }))).toBe('reef-kite');
  });

  it('is somebody plain if they were laid before anybody wrote down what it was like', () => {
    for (const kind of CREATURES) expect(unlike(natureOf(kind, undefined), natureOf(kind, MILD))).toBeLessThan(0.05);
    expect(sortOf('grazer', undefined)).toBe('lanternhorn');
  });

  it('changes little by little as a world does', () => {
    let last = 0;
    for (let warm = 20; warm >= 1; warm--) {
      const { fur } = natureOf('grazer', like({ warm }));
      expect(fur).toBeGreaterThanOrEqual(last);
      expect(fur - last).toBeLessThan(0.2);
      last = fur;
    }
    expect(last).toBe(1);
  });

  it('goes by the world as it is, and its star', () => {
    const p = living({ radius: 0.43, water: 0.9, atmosphere: 0.7 });
    expect(upbringing(p, createStar('red-dwarf'))).toMatchObject({ size: 0.43, water: 0.9, air: 0.7, light: -1 });
    expect(upbringing(p, createStar('blue-giant')).light).toBe(1);
    expect(upbringing(p, createStar('yellow')).warm).toBe(Math.round(surfaceTemperature(p, 1)));
  });
});

describe('the field guide', () => {
  it('has a page for every sort there is, and says how to find each', () => {
    expect(new Set(PAGES.map((p) => p.id)).size).toBe(PAGES.length);
    for (const p of PAGES) {
      expect(sortOf(p.kind, p.raised)).toBe(p.id); // its portrait is of the right one
      expect(belongs(p.kind, p.type)).toBe(true);
      expect(pageOf(p.kind, p.raised)).toBe(p);
      for (const text of [p.hint, p.why]) { expect(text).toMatch(/\.$/); expect(text).not.toContain("'"); }
      expect(p.hint.length).toBeLessThan(60);
    }
    for (const kind of CREATURES) expect(PAGES.some((p) => p.kind === kind)).toBe(true);
  });

  it('knows who has been met', () => {
    const met = [metId('humfluff'), 'moonrise', metId('underglow')];
    expect(countMet(met)).toBe(2);
    expect([knows('grazer', met), knows('ray', met), knows('beetle', met)]).toEqual([true, true, false]);
  });
});

describe('life where there was none', () => {
  it('waits for a song on giants, and for a knock on crystals', () => {
    for (const type of ['gas', 'hot-jupiter', 'super-saturn', 'ice-giant', 'pearl'] as const) {
      const p = createPlanet(type);
      expect(expected(p, 1)).toEqual([]);
      expect(expected(p, 1, { song: true, rung: false })).toEqual(['skywhale']);
      expect(expected({ ...p, nests: [createNest('skywhale', view, 'home')] }, 1, { song: true, rung: false })).toEqual([]);
      expect(thrives('skywhale', p, 1)).toBe(true);
    }
    const crystal = createPlanet('crystal', { distance: 40 });
    expect(expected(crystal, 1, { song: true, rung: false })).toEqual([]);
    expect(expected(crystal, 1, { song: false, rung: true })).toEqual(['beetle']);
    expect(isWarm(crystal, 1, { kind: 'beetle' })).toBe(true); // it is all the same to them
  });

  it('hears a hand, and not only music', () => {
    for (let face = 0; face < KNOCKS - 1; face++) { ringing.knock('gem', face); ringing.knock('gem', face); ringing.strike('gem', face + 20, 1); }
    expect(ringing.heard('gem')).toBe(false);
    ringing.knock('gem', KNOCKS);
    expect(ringing.heard('gem')).toBe(true);
  });

  it('is there under the ice of a frozen sea, if a moon keeps it from freezing right through', () => {
    const cold = living({ distance: 6, life: 0, lights: 0, moons: 1 }, 'ice');
    expect(expected(cold, 1)).toEqual(['ray']);
    expect(expected({ ...cold, moons: 0 }, 1)).toEqual([]);
    expect(expected({ ...cold, water: 0.05 }, 1)).toEqual([]);
    const [nest] = layEggs(frozen, view, ['ray'], [], upbringing(cold, createStar('yellow')));
    expect(frozen(placeOf(nest!)).above).toBeLessThan(-0.02);
    expect(isWarm(cold, 1, nest)).toBe(true);
    expect(sortOf('ray', nest!.raised)).toBe('underglow');
  });

  it('brings somebody special to special worlds, even if others live there already', () => {
    expect(dwellers('bloom')).toContain('petal');
    expect(dwellers('lantern')).toContain('firefly');
    expect(dwellers('reef')).toContain('ray');
    const nests = [createNest('grazer', view, 'home')];
    expect(expected(living({ nests }, 'bloom'), 1)).toEqual(['petal']);
    expect(expected(living({ nests }, 'ocean'), 1)).toEqual([]);
  });
});

describe('a world that changes', () => {
  const yellow = createStar('yellow');
  const settled = (more: Partial<Planet> = {}) => {
    const p = living(more);
    return { ...p, nests: [createNest('grazer', view, 'home', upbringing(p, yellow))] };
  };
  it('gets somebody new, but only once it is different enough', () => {
    const p = settled();
    expect(layingAgain(p, 1, upbringing(p, yellow))).toBeUndefined();
    const nudged = { ...p, distance: 1.24 };
    expect(layingAgain(nudged, 1, upbringing(nudged, yellow))).toBeUndefined();
    const small = { ...p, radius: 0.5 };
    expect(layingAgain(small, 1, upbringing(small, yellow))).toBe(p.nests[0]);
    const colder = { ...p, distance: distanceForTemperature(5, p.atmosphere) };
    const now = upbringing(colder, yellow);
    expect(now.warm).toBe(5);
    expect(layingAgain(colder, 1, now)).toBe(p.nests[0]);
    // Those who hatch there are made for it, and nobody has to be laid twice.
    const added = { ...colder, nests: [...p.nests, createNest('grazer', view, 'egg', now)] };
    expect(isWarm(added, 1, added.nests[1])).toBe(true);
    expect(isWarm(added, 1, added.nests[0])).toBe(false);
    expect(layingAgain(added, 1, now)).toBeUndefined(); // not while there is an egg waiting
    expect(layingAgain({ ...added, nests: added.nests.map((n) => ({ ...n, stage: 'home' as const })) }, 1, now)).toBeUndefined();
  });

  it('makes each family a little furrier than the last as it cools', () => {
    let p: Planet = settled({ distance: 1.1 });
    const furs = [natureOf('grazer', p.nests![0]!.raised).fur];
    for (let distance = 1.1; distance < 1.66; distance += 0.01) {
      p = { ...p, distance };
      const now = upbringing(p, yellow);
      const from = layingAgain(p, 1, now);
      if (!from) continue;
      const at = layNear(world, placeOf(from), 'grazer', p.nests!)!;
      expect(apart(at, placeOf(from))).toBeLessThan(0.55);
      p = { ...p, nests: [...p.nests!, createNest('grazer', at, 'home', now)] };
      furs.push(natureOf('grazer', now).fur);
    }
    expect(furs.length).toBeGreaterThan(2);
    expect(furs).toEqual([...furs].sort((a, b) => a - b));
    expect(furs.at(-1)).toBeGreaterThan(0.6);
  });

  it('sends nobody away: whoever can’t be there waits until it is changed back', () => {
    const p = settled();
    live(p, world, 3);
    expect(herds.animals).toHaveLength(KINDS.grazer.many);
    const giant = { ...p, type: 'gas' as const };
    live(giant, cloudTops, 1);
    expect(herds.animals).toHaveLength(0);
    expect(herds.families).toHaveLength(1);
    live(p, world, 3);
    expect(herds.animals).toHaveLength(KINDS.grazer.many);
  });
});

describe('a gem underfoot', () => {
  const faces = facesOf(7);
  const ground = gemGround(7);
  it('is flat, and exactly as high as each face', () => {
    outlines(faces).forEach((corners, i) => {
      const f = faces[i]!;
      const middle = corners.reduce((m, c) => ({ x: m.x + c.x / corners.length, y: m.y + c.y / corners.length, z: m.z + c.z / corners.length }), { x: 0, y: 0, z: 0 });
      const at = unit(middle);
      const spot = ground(at);
      expect(spot.tile).toBe(i);
      expect(1 + spot.lift).toBeCloseTo(Math.hypot(middle.x, middle.y, middle.z), 5);
      expect(dot(spot.faces!, f)).toBeGreaterThan(0.98);
    });
    expect(faces).toHaveLength(FACES);
  });
  it('never tips anybody over suddenly', () => {
    let last = ground(view).faces!;
    for (let a = 0; a < 3; a += 0.002) {
      const { faces: up } = ground(unit({ x: Math.cos(a), y: 0.2, z: Math.sin(a) }));
      if (a) expect(Math.acos(Math.min(1, dot(up!, last)))).toBeLessThan(0.2);
      last = up!;
    }
  });
});

describe('those who are new', () => {
  const at = (kind: Creature, type: PlanetType, ground: Ground, more: Partial<Planet> = {}) => {
    const p = living(more, type);
    return { ...p, nests: layEggs(ground, view, [kind], [], upbringing(p, createStar('yellow'))).map((n) => ({ ...n, stage: 'home' as const })) };
  };
  it('are always somewhere, and never anything that can’t be drawn', () => {
    const homes: Partial<Record<Creature, [PlanetType, Ground, Partial<Planet>?]>> = {
      ray: ['reef', world], petal: ['bloom', world], firefly: ['lantern', world], beetle: ['crystal', gemGround(91)], skywhale: ['gas', cloudTops],
    };
    for (const kind of CREATURES) {
      herds.leave();
      const [type, ground] = homes[kind] ?? ['ocean', world];
      const p = at(kind, type, ground);
      expect(p.nests).toHaveLength(1);
      live(p, ground, 40, { sun: { x: 1, y: 0, z: 0 }, viewer: placeOf(p.nests[0]!), each: () => {
        for (const a of herds.animals) {
          const drawn = [a.at.x, a.at.y, a.at.z, a.heading.x, a.heading.y, a.heading.z, a.up, a.pitch, a.bank, a.walk, a.graze, a.shine, a.under, a.stride, a.size, ...a.form, ...a.light, ...a.tint];
          if (!drawn.every(Number.isFinite)) throw new Error(`${kind}: ${drawn}`);
        }
      } });
      expect(herds.animals).toHaveLength(KINDS[kind].many);
    }
  });

  it('ring each face of a crystal that they step on to', () => {
    const p = at('beetle', 'crystal', gemGround(7), { seed: 7 });
    const all = live(p, gemGround(7), 120);
    const rung = all.filter((h) => h.kind === 'ring');
    expect(rung.length).toBeGreaterThan(8);
    expect(rung.length).toBeLessThan(400);
    expect(herds.animals).toHaveLength(KINDS.beetle.many);
    for (const a of herds.animals) expect(apart(a.at, herds.families[0]!.middle)).toBeLessThan(0.4);
  });

  it('sink and rise through the clouds, sing in turn, and now and then come right out', () => {
    const p = at('skywhale', 'gas', cloudTops);
    let high = -1, low = 1, together = 0, loud = 0;
    const all = live(p, cloudTops, 150, { each: () => {
      for (const a of herds.animals) { high = Math.max(high, a.up); low = Math.min(low, a.up); }
      const singing = herds.animals.filter((a) => a.shine > 0.2).length;
      if (singing) loud++;
      if (singing > 1) together++;
    } });
    expect(high).toBeGreaterThan(0.1);
    expect(low).toBeLessThan(-0.03);
    expect(all.filter((h) => h.kind === 'call').length).toBeGreaterThan(5);
    expect(loud).toBeGreaterThan(300);
    expect(together / loud).toBeLessThan(0.15);
  });

  it('flash all together after dark, and hardly at all by day', () => {
    const p = at('firefly', 'lantern', world);
    const place = placeOf(p.nests[0]!);
    const brightest = (sun: Point) => {
      herds.leave();
      live(p, world, 6, { sun });
      const each: number[] = [];
      live(p, world, 9, { sun, each: () => each.push(herds.animals.reduce((n, a) => n + a.shine, 0) / herds.animals.length) });
      return [Math.max(...each), Math.min(...each)] as const;
    };
    const [night, between] = brightest({ x: -place.x, y: -place.y, z: -place.z });
    expect(night).toBeGreaterThan(0.6);
    expect(between).toBeLessThan(0.1);
    expect(brightest(place)[0]).toBeLessThan(0.25);
  });

  it('stay down under the ice, and leap where the water is open', () => {
    const cold = at('ray', 'ice', frozen, { distance: 6, moons: 1, life: 0 });
    let high = -1;
    const all = live(cold, frozen, 60, { each: () => { high = Math.max(high, ...herds.animals.map((a) => a.up)); } });
    expect(high).toBeLessThan(0.002);
    expect(all.some((h) => h.kind === 'splash')).toBe(false);
    expect(herds.animals.every((a) => a.under > 1.8)).toBe(true);
    herds.leave();
    const reef = at('ray', 'reef', world);
    expect(live(reef, world, 60).filter((h) => h.kind === 'splash').length).toBeGreaterThan(3);
  });

  it('go from blossom to blossom, and settle on each', () => {
    const p = at('petal', 'bloom', world);
    let resting = 0, flying = 0;
    live(p, world, 80, { each: () => { for (const a of herds.animals) if (a.walk < 0.1) resting++; else if (a.up > 0.01) flying++; } });
    expect(resting).toBeGreaterThan(2000);
    expect(flying).toBeGreaterThan(2000);
  });

  it('hop slowly and high where there is little to hold them down', () => {
    const highest = (size: number) => {
      herds.leave();
      const p = living();
      const nests = layEggs(world, view, ['grazer'], [], like({ size })).map((n) => ({ ...n, stage: 'home' as const }));
      let high = 0;
      live({ ...p, nests }, world, 60, { each: () => { high = Math.max(high, ...herds.animals.map((a) => a.up)); } });
      return high;
    };
    expect(highest(1)).toBe(0);
    expect(highest(0.4)).toBeGreaterThan(KINDS.grazer.size);
  });
});

describe('saving what somebody was laid in', () => {
  it('keeps it, and leaves out anything that makes no sense', () => {
    const raised = like({ warm: -12, light: -1 });
    const nests = [createNest('ray', view, 'home', raised), createNest('grazer', view, 'egg'), { ...createNest('whale', view), raised: { size: 1 } as Upbringing }];
    useUniverse.getState().replace({ ...initialUniverse(), planets: [living({ nests })] });
    const [saved] = parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.planets;
    expect(saved!.nests!.map((n) => n.raised)).toEqual([raised, undefined, undefined]);
  });
});
