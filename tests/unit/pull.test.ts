import { beforeEach, describe, expect, it } from 'vitest';
import { bringBack, letStarPull, moveToSafety } from '../../src/app/actions';
import { captureSave, exportJson, importJson } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { NEAREST } from '../../src/simulation/orbitalPhysics';
import { LIMITS, MAX_PLANETS, TYPE_INFO, createPlanet, findOpenDistance } from '../../src/simulation/planetFactory';
import {
  MAX_DUST, PULL_LIMIT, SCRATCHED, dustEdges, dustOf, dustShares, dustiness, grips, lostWorlds, madeWhole, pullLimit, pullOn, pullWorlds,
} from '../../src/simulation/pull';
import { FAMILIAR_DISTANCES } from '../../src/simulation/farAway';
import { STAR_INFO, createStar, placingWarmth, type StarType } from '../../src/simulation/stars';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { useUi } from '../../src/store/uiStore';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Dust, Planet, PlanetType } from '../../src/types/planet';

const rocky = (over: Partial<Planet> = {}) => createPlanet('rocky', { id: 'r', name: 'Pip', distance: 0.02, radius: 1, atmosphere: 0.4, ...over });
/** Lets the star pull for this long, a tenth of a second at a time, as the game does. */
const run = (planets: Planet[], seconds: number, dust: Dust[] = []) => {
  const seen = { caught: [] as string[], lost: [] as string[] };
  for (let t = 0; t < seconds; t += 0.1) {
    const next = pullWorlds(planets, dust, 0.1);
    if (!next) break;
    ({ planets, dust } = next);
    seen.caught.push(...next.caught.map((p) => p.id));
    seen.lost.push(...next.lost.map((p) => p.id));
  }
  return { planets, dust, ...seen };
};
const u = () => useUniverse.getState();
const ember = () => u().planets.find((p) => p.id === 'ember');

beforeEach(() => {
  u().replace(initialUniverse());
  useMissions.getState().replace(initialMissions());
  useUi.setState({ view: 'system', toasts: [], down: false, sculpting: false, spectacle: false, photo: false, dialog: null, tuningOrbit: false });
});

describe('a world too close to its star', () => {
  it('only comes apart inside the limit, and faster the closer it is', () => {
    expect(pullOn(rocky({ distance: PULL_LIMIT.solid }))).toBe(0);
    expect(pullOn(rocky({ distance: 1 }))).toBe(0);
    expect(pullOn(rocky({ distance: NEAREST }))).toBe(1);
    const [just, half] = [0.0299, 0.02].map((distance) => pullOn(rocky({ distance })));
    expect(just).toBeGreaterThan(0.1);
    expect(half).toBeGreaterThan(just!);
    expect(pullLimit({ type: 'gas' })).toBeGreaterThan(pullLimit({ type: 'rocky' }));
    expect(pullWorlds([rocky({ distance: 0.5 })], [], 1)).toBeNull();
  });

  it('never happens to a world anywhere the game itself puts it', () => {
    for (const p of initialUniverse().planets) expect(pullOn(p)).toBe(0);
    for (const type of Object.keys(TYPE_INFO) as PlanetType[])
      for (const star of Object.keys(STAR_INFO) as StarType[])
        expect(findOpenDistance(type, [], placingWarmth(createStar(star)))).toBeGreaterThan(pullLimit({ type }));
  });

  it('is a tap away, for anybody who would like to see it', () => {
    const { au } = FAMILIAR_DISTANCES[0];
    for (const type of ['rocky', 'gas'] as const) expect(pullOn({ type, distance: au })).toBeGreaterThan(0);
  });

  it('loses its rings, its moons and its air first, then itself', () => {
    const before = rocky({ rings: true, moons: 3 });
    const early = run([before], 6);
    const p = early.planets[0]!;
    expect(p.rings).toBe(false);
    expect(p.moons).toBeLessThan(3);
    expect(p.atmosphere).toBeLessThan(0.4);
    expect(p.radius).toBeGreaterThan(0.85);
    const later = run(early.planets, 15, early.dust).planets[0]!;
    expect(later.moons).toBe(0);
    expect(later.atmosphere).toBeCloseTo(0, 2);
    expect(later.radius).toBeLessThan(p.radius);
    expect(later.radius).toBeGreaterThanOrEqual(LIMITS.radius[0]);
    expect(later.distance).toBeLessThan(before.distance);
    expect(later.distance).toBeGreaterThanOrEqual(NEAREST);
  });

  it('is gone within a minute or so, and says so once', () => {
    for (const [distance, longest] of [[NEAREST, 30], [0.0299, 80]] as const) {
      const { planets, dust, caught, lost } = run([rocky({ distance })], longest);
      expect(planets).toEqual([]);
      expect(caught).toEqual(['r']);
      expect(lost).toEqual(['r']);
      expect(dust).toHaveLength(1);
      expect(dust[0]!.taken).toBe(1);
      expect(lostWorlds(dust, planets).map((d) => d.world.name)).toEqual(['Pip']);
    }
  });

  it('leaves everybody else alone', () => {
    const other = createPlanet('ocean', { id: 'o' });
    const { planets } = run([other, rocky()], 60);
    expect(planets).toEqual([other]);
    expect(planets[0]).toBe(other);
  });

  it('springs back if it was only a slip of the finger', () => {
    const before = rocky({ moons: 2, rings: true });
    const slipped = run([before], 0.5);
    expect(slipped.dust[0]!.taken).toBeLessThan(SCRATCHED);
    expect(slipped.caught).toEqual([]);
    const back = pullWorlds([{ ...slipped.planets[0]!, distance: 1 }], slipped.dust, 0.1)!;
    expect(back.dust).toEqual([]);
    expect(back.planets).toEqual([{ ...before, distance: 1 }]);
  });

  it('stays as small as it has become once it is out of reach', () => {
    const half = run([rocky()], 15);
    const out = { ...half.planets[0]!, distance: 1 };
    expect(pullWorlds([out], half.dust, 1)).toBeNull();
    expect(out.radius).toBeLessThan(1);
    // Going back in carries on from there.
    expect(run([{ ...out, distance: 0.02 }], 1, half.dust).dust[0]!.taken).toBeGreaterThan(half.dust[0]!.taken);
  });

  it('is made whole as it was, with whatever the player has done to it since', () => {
    const before = rocky({ moons: 2, life: 0.6, sea: '#12a5a0' });
    const { planets, dust } = run([before], 12);
    const { sea, ...plain } = planets[0]!;
    const whole = madeWhole(dust[0]!, { ...plain, name: 'Pippa', color: '#123456', distance: 2 });
    expect(whole).toEqual({ ...before, name: 'Pippa', color: '#123456', distance: 2, sea: undefined });
    expect('sea' in whole).toBe(false);
    expect(sea).toBe('#12a5a0');
  });
});

describe('the ring of dust', () => {
  const dust = (n: number, taken = 1): Dust[] => Array.from({ length: n }, (_, i) => ({ world: rocky({ id: `d${i}` }), taken }));
  it('grows thicker with every world, but never without end', () => {
    expect(dustiness([])).toBe(0);
    const some = [0.1, 0.5, 1].map((t) => dustiness(dust(1, t)));
    expect(some).toEqual([...some].sort((a, b) => a - b));
    expect(some[2]).toBeGreaterThan(0.6);
    expect(dustiness(dust(MAX_DUST))).toBeLessThanOrEqual(1.36);
    expect(dustShares(dust(4)).reduce((a, b) => a + b)).toBeCloseTo(1);
  });
  it('keeps clear of every star', () => {
    for (const reach of [0.2, 1, 2.15, 9, 30]) {
      const [inner, outer] = dustEdges(reach);
      expect(inner).toBeGreaterThan(reach);
      expect(outer).toBeGreaterThan(inner + 1);
    }
  });
  it('forgets the oldest once there are very many', () => {
    const next = pullWorlds([rocky()], dust(MAX_DUST), 1)!;
    expect(next.dust).toHaveLength(MAX_DUST);
    expect(dustOf(next.dust, 'r')).toBeTruthy();
    expect(dustOf(next.dust, 'd0')).toBeUndefined();
  });
});

describe('in the game', () => {
  const pullFor = (seconds: number) => { for (let t = 0; t < seconds; t += 0.1) letStarPull(0.1); };

  it('takes a world, tells the player, and gives it back whole', () => {
    const before = ember()!;
    u().select('ember');
    u().updatePlanet('ember', { distance: 0.012 });
    pullFor(2);
    expect(useUi.getState().toasts.map((t) => t.title)).toEqual([`The star has hold of ${before.name}`]);
    expect(useUi.getState().view).toBe('planet'); // to see it properly
    pullFor(30);
    expect(ember()).toBeUndefined();
    expect(u()).toMatchObject({ selectedId: null, starSelected: true });
    expect(useMissions.getState().discoveries).toContain('star-ring');
    bringBack('ember');
    const back = ember()!;
    expect(back).toMatchObject({ name: before.name, radius: before.radius, color: before.color, moons: before.moons });
    expect(back.distance).toBeGreaterThan(pullLimit(back));
    expect(u().dust).toEqual([]);
    expect(u().selectedId).toBe('ember');
  });

  it('can be stopped in time, and mended', () => {
    const { radius } = ember()!;
    u().updatePlanet('ember', { distance: 0.02 });
    pullFor(12);
    moveToSafety('ember');
    expect(pullOn(ember()!)).toBe(0);
    pullFor(5);
    expect(ember()!.radius).toBeLessThan(radius);
    const { distance } = ember()!;
    bringBack('ember');
    expect(ember()).toMatchObject({ radius, distance });
    expect(u().dust).toEqual([]);
  });

  it('waits for anybody who is busy on a world', () => {
    u().updatePlanet('ember', { distance: 0.012 });
    for (const busy of [{ down: true }, { sculpting: true }, { spectacle: true }, { photo: true }]) {
      useUi.setState(busy);
      pullFor(40);
      expect(u().dust).toEqual([]);
      useUi.setState({ down: false, sculpting: false, spectacle: false, photo: false });
    }
  });

  it('has no room for a world that is brought back to a full system', () => {
    u().updatePlanet('ember', { distance: 0.012 });
    pullFor(30);
    while (u().planets.length < MAX_PLANETS) u().addPlanet('rocky');
    expect(bringBack('ember')).toBeNull();
    expect(u().dust).toHaveLength(1);
    expect(u().planets).toHaveLength(MAX_PLANETS);
  });

  it('is swept away for good when the player asks', () => {
    u().updatePlanet('ember', { distance: 0.012 });
    pullFor(30);
    u().sweepDust();
    expect(u().dust).toEqual([]);
    expect(u().gatherDust('ember')).toBe(false);
  });

  it('holds on more and more firmly, and lets go', () => {
    grips.reset();
    const close = [rocky({ distance: NEAREST })];
    for (let i = 0; i < 300; i++) grips.advance(close, 1 / 60);
    expect(grips.of('r')).toBeGreaterThan(0.9);
    for (let i = 0; i < 600; i++) grips.advance([rocky({ distance: 1 })], 1 / 60);
    expect(grips.of('r')).toBe(0);
    grips.advance(close, 1 / 60);
    grips.advance([], 1 / 60);
    expect(grips.of('r')).toBe(0);
  });

  it('is saved, with every world that went into it', async () => {
    u().updatePlanet('ember', { distance: 0.012 });
    pullFor(30);
    u().updatePlanet('solace', { distance: 0.03 });
    pullFor(10);
    const before = captureSave();
    expect(before.universe.dust).toHaveLength(2);
    const { json } = exportJson();
    u().replace(initialUniverse());
    expect(u().dust).toEqual([]);
    await importJson(json);
    expect(captureSave().universe.dust).toEqual(before.universe.dust);
  });

  it('opens older saves without any, and damaged ones without the damage', () => {
    const save = JSON.parse(JSON.stringify(captureSave()));
    delete save.universe.dust;
    expect(parseSave(save).universe.dust).toEqual([]);
    const world = rocky();
    save.universe.dust = [{ world, taken: 0.5 }, { world, taken: 1 }, { world: { type: 'cheese' }, taken: 1 }, null, 7, { taken: 1 }, { world: rocky({ id: 'q' }), taken: 0 }, { world: rocky({ id: 's' }), taken: 90 }];
    expect(parseSave(save).universe.dust.map((d) => [d.world.id, d.taken])).toEqual([['r', 0.5], ['s', 1]]);
    save.universe.dust = 'dust';
    expect(parseSave(save).universe.dust).toEqual([]);
  });
});
