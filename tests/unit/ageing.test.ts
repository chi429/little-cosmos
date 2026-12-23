import { beforeEach, describe, expect, it } from 'vitest';
import { carryWorld, endAgeing, finishHomecoming, followAgeing, runMissionAction } from '../../src/app/actions';
import { MISSIONS, nextMission } from '../../src/missions/catalog';
import { asOf, currentStepIndex, type MissionContext } from '../../src/missions/missionEngine';
import { carryingStep, names } from '../../src/missions/redGiant';
import type { PersistenceAdapter, Slot } from '../../src/persistence/adapter';
import { captureSave, restore, setPersistenceAdapter } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { LOOSER, ageing, canGrowOld, type Stage } from '../../src/simulation/ageing';
import { carrier, findShelter, isMild, isSnug, living, nearZone, stranded } from '../../src/simulation/carrying';
import { habitableZone, surfaceTemperature } from '../../src/simulation/habitability';
import { auToScene } from '../../src/simulation/orbitalPhysics';
import { createEira, createKiri, createNaia, createNova, createPlanet } from '../../src/simulation/planetFactory';
import { runtime } from '../../src/simulation/runtime';
import { PLAIN_SKY } from '../../src/simulation/sky';
import { createStar, heatStar, starRadius, starWarmth } from '../../src/simulation/stars';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { useUi } from '../../src/store/uiStore';
import { currentWarmth, initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Planet } from '../../src/types/planet';

const saves = new Map<Slot, unknown>();
const adapter: PersistenceAdapter = {
  read: async (slot) => (saves.has(slot) ? structuredClone(saves.get(slot)) : null),
  write: async (slot, d) => void saves.set(slot, structuredClone(d)),
  remove: async (slot) => void saves.delete(slot),
};
const u = () => useUniverse.getState();
const m = () => useMissions.getState();
const def = MISSIONS['red-giant']!;
const ctx = (): MissionContext => ({ planets: u().planets, selectedId: u().selectedId, progress: m().progress, warmth: currentWarmth(), star: u().star });
const evaluate = () => m().evaluate(u().planets, u().selectedId, true, currentWarmth(), u().star);
const step = () => def.steps[currentStepIndex(def, ctx())];
const world = (id: string) => u().planets.find((p) => p.id === id)!;
const alive = { life: 1, lifeSeeded: true, lights: 0.5, water: 0.6, waterTarget: 0.6, stability: 1 };

const DT = 1 / 30;
/** The same order of things as the scene's clock. */
const frame = () => {
  if (ageing.current) followAgeing(ageing.advance(DT));
  else ageing.share = null;
  const { planets, star } = u();
  carrier.advance(planets, runtime.bodies, DT * 0.15, DT);
  runtime.advance(planets, DT * 0.15, DT, star, false, carrier.led, false);
};
const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds; t += DT) { frame(); each?.(); } };
/** Sends everyone who is waiting, and gives them time to get there. */
const carryAll = () => {
  for (const p of stranded(u().planets, currentWarmth())) { carryWorld(p.id); run(0.3); }
  run(3);
  evaluate();
};
const grow = () => { runMissionAction('age-star'); run(30); evaluate(); };

beforeEach(() => {
  saves.clear();
  setPersistenceAdapter(adapter);
  u().replace(initialUniverse());
  m().replace(initialMissions());
  useUi.setState({ spectacle: false, view: 'system', dialog: null });
});

describe('a star growing old', () => {
  const play = (stage: Stage, from = createStar('yellow')) => {
    ageing.begin(stage, from, null);
    let left = 1;
    let last = from;
    const warmths: number[] = [];
    const views: string[] = [];
    for (let t = 0; t < 40 && ageing.current; t += DT) {
      const cue = ageing.advance(DT);
      if (ageing.share !== null) left *= 1 - ageing.share;
      if (cue.star) { last = cue.star; warmths.push(starWarmth(cue.star)); }
      if (cue.view) views.push(cue.view);
      if (cue.over) ageing.finish();
    }
    return { left, last, warmths, views };
  };

  it('swells twice, and its warm zone only ever moves outwards', () => {
    const amber = play('amber');
    expect(amber.last).toEqual({ type: 'red-giant', size: 10 });
    const red = play('red', amber.last);
    expect(red.last.type).toBe('red-giant');
    expect(starRadius(red.last)).toBeGreaterThan(starRadius(amber.last));
    for (const { warmths } of [amber, red]) for (let i = 1; i < warmths.length; i++) expect(warmths[i]).toBeGreaterThanOrEqual(warmths[i - 1]!);
    // Each time far enough that nothing mild before is mild afterwards.
    expect(habitableZone(0.9, starWarmth(createStar('yellow'))).outer).toBeLessThan(habitableZone(0.15, starWarmth(amber.last)).inner);
    expect(habitableZone(0.9, starWarmth(amber.last)).outer).toBeLessThan(habitableZone(0.15, starWarmth(red.last)).inner);
  });

  it('ends as a white dwarf, seen from close by and then from far away', () => {
    const { last, views } = play('cloud', { type: 'red-giant', size: 90 });
    expect(last).toEqual(createStar('white-dwarf'));
    expect(views).toEqual(['close', 'back']);
  });

  it('brings everything that keeps step with it all the way there', () => {
    for (const stage of ['amber', 'red', 'cloud'] as const) expect(play(stage).left).toBeCloseTo(0, 6);
  });

  it('sends the cloud from the star to the worlds and on past them, and it never turns back', () => {
    ageing.begin('cloud', { type: 'red-giant', size: 90 }, null);
    let before = 0;
    let furthest = 0;
    while (ageing.current) {
      if (ageing.advance(DT).over) ageing.finish();
      if (!ageing.current) break;
      expect(ageing.rolled).toBeGreaterThanOrEqual(before);
      before = ageing.rolled;
      if (ageing.glowing > 0.5) furthest = ageing.rolled;
    }
    expect(furthest).toBeGreaterThan(1.2);
    expect(ageing.rolled).toBe(0);
    expect(ageing.settled).toBeNull();
  });

  it('only happens to stars like our Sun', () => {
    expect(canGrowOld(createStar('yellow'))).toBe(true);
    for (const type of ['red-giant', 'white-dwarf', 'pulsar', 'red-dwarf'] as const) expect(canGrowOld(createStar(type))).toBe(false);
    expect(canGrowOld(heatStar(createStar('yellow'), 50))).toBe(false);
  });
});

describe('carrying worlds', () => {
  const warmths = [1, 4, starWarmth({ type: 'red-giant', size: 90 }), 0.4];
  const p = (id: string, atmosphere: number, distance: number, more: Partial<Planet> = {}): Planet => ({ ...createPlanet('ocean', { ...alive, ...more, atmosphere, distance }), id });
  const nowhere = () => 0;

  it('finds somewhere mild for every kind of air, wherever it was let go', () => {
    for (const warmth of warmths)
      for (const air of [0.15, 0.3, 0.45, 0.7, 1])
        for (const near of [undefined, 0.4, warmth, warmth * 1.3, warmth * 9]) {
          const w = p('a', air, 1);
          const { distance } = findShelter(w, [w], warmth, nowhere, near);
          expect(isMild({ ...w, distance }, warmth), `${warmth} ${air} ${near}`).toBe(true);
        }
  });

  it('leaves a world where it was let go if that is mild already', () => {
    const w = p('a', 0.45, 5);
    expect(findShelter(w, [w], 4, nowhere, 5).distance).toBe(5);
  });

  it('keeps clear of the worlds already there', () => {
    const worlds = ['a', 'b'].map((id) => p(id, 0.45, 1));
    for (const w of worlds) w.distance = findShelter(w, worlds, 22, nowhere).distance;
    expect(Math.abs(auToScene(worlds[0]!.distance) - auToScene(worlds[1]!.distance))).toBeGreaterThan(2);
  });

  it('spreads everyone round one orbit when there is no room for more', () => {
    expect(isSnug(0.4)).toBe(true);
    expect(isSnug(4)).toBe(false);
    const worlds = ['a', 'b', 'c', 'd'].map((id) => p(id, 0.45, 30));
    const angles = new Map(worlds.map((w, i) => [w.id, i * 0.2]));
    for (const w of worlds) {
      const { distance, turn } = findShelter(w, worlds, 0.4, (id) => angles.get(id)!);
      w.distance = distance;
      angles.set(w.id, angles.get(w.id)! + turn);
    }
    expect(new Set(worlds.map((w) => w.distance)).size).toBe(1);
    const all = [...angles.values()].map((a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
    all.forEach((a, i) => expect((i ? a - all[i - 1]! : a + 2 * Math.PI - all.at(-1)!)).toBeGreaterThan(Math.PI / 4 - 0.01));
  });

  it('knows a near miss from a world left on the other side of the system', () => {
    const { outer } = habitableZone(0.45, 4);
    expect(nearZone(p('a', 0.45, outer * 1.05), 4, 0, 2)).toBe(true);
    expect(nearZone(p('a', 0.45, 1), 4, 0, 2)).toBe(false);
  });

  it('looks after worlds with something living on them, and no others', () => {
    const worlds = [p('dim', 0.45, 9, { lights: 0 }), p('bright', 0.45, 9, { lights: 1 }), p('bare', 0.45, 9, { lifeSeeded: false, life: 0 }), { ...p('gas', 0.45, 9), type: 'gas' as const }];
    expect(living(worlds).map((w) => w.id)).toEqual(['bright', 'dim']);
    expect(stranded(worlds, 9)).toEqual([]);
    expect(stranded(worlds, 1)).toHaveLength(2);
  });
});

describe('The Red Giant', () => {
  const populate = () => {
    u().addWorlds([
      { ...createNova(), ...alive, distance: 1.1 }, { ...createEira(), ...alive, distance: 1.3 }, { ...createNaia(), ...alive, distance: 1.45 },
    ]);
    return living(u().planets).map((p) => p.id);
  };

  it('follows A Stable Solar System', () => {
    expect(nextMission(['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system'])?.id).toBe('red-giant');
  });

  it('plays from start to finish, and nobody is lost', () => {
    const ids = populate();
    const lives = ids.map((id) => world(id).life);
    m().start('red-giant');
    run(1);
    evaluate();
    expect(step()?.id).toBe('amber');

    grow();
    expect(u().star).toEqual({ type: 'red-giant', size: 10 });
    expect(step()?.id).toBe('out');
    expect(stranded(u().planets, currentWarmth())).toHaveLength(ids.length);
    expect(asOf(step()!.objective, ctx())).toContain('and');
    carryAll();
    expect(step()?.id).toBe('red');

    grow();
    expect(step()?.id).toBe('further');
    carryAll();
    expect(step()?.id).toBe('cloud');
    const far = ids.map((id) => world(id).distance);

    grow();
    expect(u().star).toEqual(createStar('white-dwarf'));
    expect(u().sky.cloud).toBe(true);
    ids.forEach((id, i) => expect(world(id).distance / far[i]!).toBeCloseTo(LOOSER, 2));
    expect(step()?.id).toBe('home');
    carryAll();
    expect(step()?.id).toBe('home'); // until the view has come in to gather them
    expect(carrier.still).toBe(true);
    finishHomecoming();
    evaluate();

    expect(m().progress.status).toBe('complete');
    expect(m().completed).toContain('red-giant');
    ids.forEach((id, i) => { expect(world(id).life).toBe(lives[i]); expect(isMild(world(id), currentWarmth())).toBe(true); });
    // Side by side, each with room of its own.
    const at = ids.map((id) => runtime.bodies.get(id)!);
    for (const a of at) for (const b of at) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.radius + b.radius);
  });

  it('finds somebody to look after when nothing is alive', () => {
    m().start('red-giant');
    expect(asOf(step()!.action, ctx())).toEqual({ kind: 'create-world', label: 'Find one' });
    runMissionAction('create-world');
    evaluate();
    expect(step()?.id).toBe('amber');
    expect(isMild(createKiri(4), 4)).toBe(true);
  });

  it('starts from a star like our Sun, and moves every world so that it stays just as warm', () => {
    u().setStar(createStar('blue-giant'));
    const warmth = currentWarmth();
    u().addWorlds([{ ...createNova(warmth), ...alive, distance: 1.2 * warmth }]);
    u().setSky({ cloud: true });
    const before = u().planets.map((p) => surfaceTemperature(p, warmth));
    m().start('red-giant');
    expect(asOf(step()!.action, ctx())?.kind).toBe('young-star');
    runMissionAction('young-star');
    evaluate();
    expect(step()?.id).toBe('amber');
    expect(u().sky.cloud).toBe(false);
    u().planets.forEach((p, i) => { if (p.lifeSeeded) expect(surfaceTemperature(p, currentWarmth())).toBeCloseTo(before[i]!, 0); });
  });

  it('comes to the same end when it is skipped', () => {
    populate();
    m().start('red-giant');
    run(0.5);
    evaluate();
    for (const _ of [1, 2]) { runMissionAction('age-star'); run(0.5); endAgeing(); evaluate(); carryAll(); }
    const far = living(u().planets).map((p) => p.distance);
    runMissionAction('age-star');
    run(5.5);
    endAgeing();
    expect(u().star).toEqual(createStar('white-dwarf'));
    expect(u().sky.cloud).toBe(true);
    living(u().planets).forEach((p, i) => expect(p.distance / far[i]!).toBeCloseTo(LOOSER, 2));
    expect(useUi.getState().spectacle).toBe(false);
  });

  it('lets several be sent together once a few have been carried', () => {
    u().addWorlds(Array.from({ length: 5 }, (_, i) => ({ ...createPlanet('ocean', { ...alive, distance: 1 + i * 0.08 }), id: `w${i}`, name: `World ${i}` })));
    m().start('red-giant');
    evaluate();
    grow();
    expect(asOf(step()!.action, ctx())).toMatchObject({ label: 'Carry World 0', all: false });
    ['w0', 'w1', 'w2'].forEach((id) => { carryWorld(id); evaluate(); });
    expect(asOf(step()!.action, ctx())).toMatchObject({ label: 'Carry the rest', all: true });
  });

  it('only holds the climate while there is somebody to carry', () => {
    const at = (...flags: string[]) => carryingStep({ mode: 'discovery' }, { missionId: 'red-giant', status: 'active', planetId: null, flags });
    expect([at(), at('amber'), at('amber', 'out'), at('amber', 'out', 'red'), at('amber', 'out', 'red', 'further'), at('amber', 'out', 'red', 'further', 'cloud'), at('cloud', 'home')])
      .toEqual([null, 'out', null, 'further', null, 'home', null]);
    expect(carryingStep({ mode: 'free' }, { missionId: 'red-giant', status: 'active', planetId: null, flags: ['amber'] })).toBeNull();
  });

  it('names as many worlds as fit', () => {
    const n = (count: number) => names(Array.from({ length: count }, (_, i) => ({ name: 'ABCDE'[i] }) as Planet));
    expect([1, 2, 3, 4, 5].map(n)).toEqual(['A', 'A and B', 'A, B and C', 'A, B and 2 more', 'A, B and 3 more']);
  });

  it('can put the system back as it was, without taking the reward away', async () => {
    populate();
    const { planets, star } = u();
    m().start('red-giant');
    run(1);
    evaluate();
    grow(); carryAll(); grow(); carryAll(); grow(); carryAll(); finishHomecoming(); evaluate();
    expect(m().completed).toContain('red-giant');
    expect(await restore('previous')).toBe(true);
    expect(u().star).toEqual(star);
    expect(u().sky.cloud).toBe(false);
    expect(u().planets.map((p) => p.distance)).toEqual(planets.map((p) => p.distance));
    expect(m().completed).toContain('red-giant');
    expect(m().discoveries).toContain('red-giant');
    expect(m().progress.status).toBe('complete'); // so it is not played again by surprise
  });
});

describe('the night sky', () => {
  it('is kept with the universe', () => {
    u().setSky({ tint: 'rose', cloud: true });
    expect(parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.sky).toEqual({ tint: 'rose', cloud: true });
  });
  it('is as it always was in older saves, and when it makes no sense', () => {
    const s = JSON.parse(JSON.stringify(captureSave()));
    for (const sky of [undefined, null, 'cheese', { tint: 'toString', cloud: 'yes' }]) expect(parseSave({ ...s, universe: { ...s.universe, sky } }).universe.sky).toEqual(PLAIN_SKY);
  });
});
