import { beforeEach, describe, expect, it } from 'vitest';
import { changeStar, endAgeing, followAgeing, letStarPull, noMoreStars, runMissionAction, seedLifeOn, startMission } from '../../src/app/actions';
import { endKindling, goHome, kindle, noticeFound } from '../../src/app/vanishingStar';
import { focusStar } from '../../src/hooks/useFocusPlanet';
import { MISSIONS, nextMission } from '../../src/missions/catalog';
import { currentStepIndex, type MissionContext } from '../../src/missions/missionEngine';
import { VANISHING_STAR, isTheirs, stillHiding } from '../../src/missions/vanishingStar';
import type { PersistenceAdapter, Slot } from '../../src/persistence/adapter';
import { awaitsAtHome, captureSave, peek, putBy, setPersistenceAdapter } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { ageing, giantIs, type Stage } from '../../src/simulation/ageing';
import { surfaceTemperature } from '../../src/simulation/habitability';
import { KINDLING_SECONDS, kindling } from '../../src/simulation/kindling';
import { NEAREST } from '../../src/simulation/orbitalPhysics';
import { createCrumb, createVesper } from '../../src/simulation/planetFactory';
import { gasGlow, pullOn, ringLight } from '../../src/simulation/pull';
import {
  GIANT_AT_ITS_LARGEST, addSun, createStar, danceOf, fallsDark, giantPair, isHanded, orbitSize, removeSun, resizeSun, restStar, setGas, starRadius, starWarmth, swapSun, type Star,
} from '../../src/simulation/stars';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { useUi } from '../../src/store/uiStore';
import { currentWarmth, initialUniverse, useUniverse } from '../../src/store/universeStore';

const saves = new Map<Slot, unknown>();
let full = false;
const adapter: PersistenceAdapter = {
  read: async (slot) => (saves.has(slot) ? structuredClone(saves.get(slot)) : null),
  write: async (slot, d) => { if (full) throw new Error('No room'); saves.set(slot, structuredClone(d)); },
  remove: async (slot) => void saves.delete(slot),
};
const u = () => useUniverse.getState();
const m = () => useMissions.getState();
const def = MISSIONS[VANISHING_STAR]!;
const ctx = (): MissionContext => ({ planets: u().planets, selectedId: u().selectedId, progress: m().progress, warmth: currentWarmth(), star: u().star });
const step = () => def.steps[currentStepIndex(def, ctx())]?.id;
const evaluate = () => m().evaluate(u().planets, u().selectedId, true, currentWarmth(), u().star);
const settle = () => new Promise((r) => setTimeout(r, 0));

const DT = 1 / 30;
const watch = (each?: () => void) => { for (let t = 0; t < 60 && ageing.current; t += DT) { followAgeing(ageing.advance(DT)); each?.(); } };
/** The giant as it is at each point of its life. */
const lives = (): Star[] => {
  const blue = giantPair();
  const all = [blue];
  for (const stage of ['swell', 'gone'] as Stage[]) { ageing.begin(stage, all.at(-1)!, null); all.push(ageing.current!.to); ageing.finish(); }
  return all;
};

beforeEach(() => {
  saves.clear();
  full = false;
  setPersistenceAdapter(adapter);
  u().replace(initialUniverse());
  m().replace(initialMissions());
  useUi.setState({ spectacle: false, view: 'system', dialog: null, toasts: [], photo: false });
});

describe('a giant and its company', () => {
  it('goes from blue to red to nothing at all, and is one of these throughout', () => {
    expect(lives().map(giantIs)).toEqual(['blue', 'red', 'dark']);
    expect(lives().map((s) => s.type)).toEqual(['blue-giant', 'red-giant', 'black-hole']);
    expect(lives()[1]).toMatchObject(GIANT_AT_ITS_LARGEST);
    expect(giantIs(createStar('blue-giant'))).toBeNull();
    expect(giantIs({ ...createStar('black-hole'), others: [createStar('yellow')] })).toBeNull();
  });

  it('never moves its partner or its worlds, whatever becomes of it', () => {
    const [blue, red, hole] = lives() as [Star, Star, Star];
    for (const p of [createVesper(), createCrumb()]) {
      expect(orbitSize(p, red)).toBe(orbitSize(p, blue));
      expect(orbitSize(p, hole)).toBe(orbitSize(p, blue));
    }
    expect(danceOf(hole)).toEqual(danceOf(blue));
    expect(danceOf(red)).toEqual(danceOf(blue));
    // Its partner keeps clear of it even when it is at its largest.
    expect(danceOf(red).reach).toBeGreaterThan(starRadius(red) + starRadius(createStar('yellow')));
  });

  it('is just as warm red as it was blue, and then its worlds have only the little star', () => {
    const [blue, red, hole] = lives() as [Star, Star, Star];
    expect(starWarmth(red)).toBeCloseTo(starWarmth(blue), 6);
    expect(starWarmth(hole)).toBeCloseTo(starWarmth(createStar('yellow')), 6);
    expect(surfaceTemperature(createVesper(), starWarmth(blue))).toBeGreaterThan(5);
    expect(surfaceTemperature(createVesper(), starWarmth(blue))).toBeLessThan(35);
    expect(surfaceTemperature(createVesper(), starWarmth(hole))).toBeLessThan(-20);
  });

  it('takes nothing by itself: a world has to be handed to it', () => {
    const hole = lives()[2]!;
    for (const p of [createVesper(), createCrumb()]) {
      expect(pullOn(p)).toBe(0);
      expect(isHanded(p.distance, hole)).toBe(false);
    }
    expect(isHanded(NEAREST, hole)).toBe(true);
    expect(isHanded(NEAREST, lives()[0]!)).toBe(false);
    // Handed over, it is inside the circle that the little star goes round in.
    expect(orbitSize({ ...createCrumb(), distance: NEAREST }, hole)).toBeLessThan(danceOf(hole).reach);
  });

  it('is dark until something falls in, and then gets all the light for itself', () => {
    const hole = lives()[2]!;
    expect(fallsDark(hole)).toBe(true);
    expect(gasGlow(hole, 0, 0)).toBe(0);
    expect(ringLight(hole, 0)).toBe(0);
    expect(gasGlow(hole, 0, 0.3)).toBeGreaterThan(0.2);
  });

  it('stops being this giant once somebody swaps it, and not when they change something else', () => {
    const [blue, , hole] = lives() as [Star, Star, Star];
    expect(swapSun(blue, 1, 'red-dwarf').vanishing).toBe(true);
    expect(resizeSun(hole, 1, 1.1).vanishing).toBe(true);
    expect(setGas(hole, 0, true).vanishing).toBe(true);
    expect(restStar(blue).vanishing).toBe(true);
    expect(swapSun(blue, 0, 'yellow').vanishing).toBeUndefined();
    expect(removeSun(blue, 1).vanishing).toBeUndefined();
    expect(addSun(blue).vanishing).toBeUndefined();
  });

  it('can be saved, and a save that makes no sense does no harm', () => {
    for (const star of lives()) {
      u().replace({ ...initialUniverse(), star });
      expect(parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.star).toEqual(star);
    }
    const odd = JSON.parse(JSON.stringify(captureSave()));
    odd.universe.star = { type: 'yellow', size: 1, vanishing: true };
    expect(parseSave(odd).universe.star.vanishing).toBeUndefined();
    odd.universe.star = { type: 'yellow', size: 1, vanishing: 'yes', others: [{ type: 'yellow', size: 1 }] };
    expect(parseSave(odd).universe.star.vanishing).toBeUndefined();
  });
});

describe('the giant going out', () => {
  const play = (stage: Stage, from: Star) => {
    ageing.begin(stage, from, 'vesper');
    const seen = { looks: new Set<string>(), out: [] as number[], calling: false, warm: [] as number[], views: [] as string[], glow: 0, last: from };
    for (let t = 0; t < 60 && ageing.current; t += DT) {
      const cue = ageing.advance(DT);
      if (ageing.colour) { seen.looks.add(ageing.colour.look); expect(ageing.colour.share).toBeGreaterThanOrEqual(0); expect(ageing.colour.share).toBeLessThanOrEqual(1); }
      if (ageing.out !== null) seen.out.push(ageing.out);
      seen.calling ||= ageing.calling;
      seen.warm.push(ageing.keptWarm(1));
      seen.glow = Math.max(seen.glow, ageing.glowing);
      if (cue.view) seen.views.push(cue.view);
      if (cue.star) seen.last = cue.star;
      if (cue.over) ageing.finish();
    }
    return seen;
  };

  it('cools from blue through white and gold to red, and nobody has to be moved', () => {
    const seen = play('swell', giantPair());
    expect([...seen.looks]).toEqual(['white', 'yellow', 'red-giant']);
    expect(seen).toMatchObject({ calling: false, views: [], glow: 0 });
    expect(giantIs(seen.last)).toBe('red');
  });

  it('goes out without a flash, a little at a time, and leaves next to nothing', () => {
    const seen = play('gone', lives()[1]!);
    expect([...seen.looks]).toEqual(['ember', 'black-hole']);
    expect(seen.out[0]).toBe(0);
    expect(seen.out.at(-1)).toBe(1);
    seen.out.forEach((x, i) => expect(x).toBeGreaterThanOrEqual(seen.out[i - 1] ?? 0));
    expect(seen.glow).toBeLessThan(0.25);
    expect(seen.views).toEqual(['close', 'back']);
    // Its world only ever cools, and has cooled right down by the time the view leaves it.
    seen.warm.forEach((x, i) => expect(x).toBeLessThanOrEqual((seen.warm[i - 1] ?? Infinity) + 1e-9));
    expect(giantIs(seen.last)).toBe('dark');
  });
});

describe('The Vanishing Star', () => {
  const EARLIER = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life', 'two-moons', 'stable-system', 'red-giant'];
  const goThere = async () => {
    startMission(VANISHING_STAR);
    runMissionAction('two-stars');
    await settle();
    evaluate();
  };
  const pull = (seconds: number) => { for (let t = 0; t < seconds; t += 0.1) letStarPull(0.1); };

  it('follows The Red Giant', () => {
    expect(nextMission(EARLIER)?.id).toBe(VANISHING_STAR);
    expect(nextMission([...EARLIER, VANISHING_STAR])?.id).toBe('first-footprints');
  });

  it('plays from start to finish', async () => {
    const mine = { name: 'Our Place', planets: u().planets.map((p) => p.id) };
    u().replace({ ...initialUniverse(), name: mine.name });
    startMission(VANISHING_STAR);
    evaluate();
    expect(step()).toBe('pair');
    expect(u().name).toBe(mine.name); // nothing is touched until they say so

    runMissionAction('two-stars');
    await settle();
    evaluate();
    expect(step()).toBe('old');
    expect(u().planets.map((p) => p.name).sort()).toEqual(['Crumb', 'Vesper']);
    expect(u().planets.some((p) => p.lifeSeeded)).toBe(false);
    expect(await awaitsAtHome()).toBe(mine.name);

    runMissionAction('age-star');
    expect(useUi.getState()).toMatchObject({ view: 'star', spectacle: true });
    watch();
    evaluate();
    expect(step()).toBe('out');
    expect(giantIs(u().star)).toBe('red');

    runMissionAction('age-star');
    watch();
    evaluate();
    expect(step()).toBe('find');
    expect(giantIs(u().star)).toBe('dark');
    expect(u().star.gas).toBeUndefined();
    expect(useUi.getState()).toMatchObject({ view: 'star', spectacle: false });
    expect(u()).toMatchObject({ starSelected: false, selectedId: null });
    expect(stillHiding(u().mode, m().progress, u().star)).toBe(true);

    focusStar(1); // the little star isn't it
    noticeFound();
    evaluate();
    expect(step()).toBe('find');
    runMissionAction('find-hole');
    noticeFound();
    evaluate();
    expect(step()).toBe('picture');
    expect(stillHiding(u().mode, m().progress, u().star)).toBe(false);

    runMissionAction('open-camera');
    expect(useUi.getState()).toMatchObject({ photo: true, view: 'star' });
    useUi.getState().setPhoto(false);
    m().mark('pictured');
    evaluate();
    expect(step()).toBe('give');

    runMissionAction('give-world');
    expect(u().planets.find((p) => p.id === 'crumb')?.distance).toBe(NEAREST);
    pull(60);
    expect(u().planets.map((p) => p.id)).toEqual(['vesper']); // and no other
    expect(kindling.current).not.toBeNull();
    expect(useUi.getState()).toMatchObject({ spectacle: true, view: 'star' });
    evaluate();
    expect(m().progress.status).toBe('active'); // it is over only once they have seen it
    while (!kindling.advance(DT)) { /* watching */ }
    endKindling();
    evaluate();
    expect(m().progress.status).toBe('complete');
    expect(m().discoveries).toContain(VANISHING_STAR);

    await goHome();
    expect(u().name).toBe(mine.name);
    expect(u().planets.map((p) => p.id)).toEqual(mine.planets);
    expect(m().completed).toContain(VANISHING_STAR);
    expect(m().progress.status).toBe('complete');
    expect(useUi.getState().view).toBe('system');
    expect(await awaitsAtHome()).toBeNull();
  });

  it('can be left halfway, and begun again later', async () => {
    await goThere();
    runMissionAction('age-star');
    watch();
    await goHome();
    evaluate();
    expect(step()).toBe('pair');
    expect(isTheirs(u().planets)).toBe(false);
    runMissionAction('two-stars');
    await settle();
    evaluate();
    expect(step()).toBe('old');
    expect(giantIs(u().star)).toBe('blue');
  });

  it('never lets its own system take the place of theirs', async () => {
    u().replace({ ...initialUniverse(), name: 'Our Place' });
    await goThere();
    changeStar('yellow'); // the giant is gone, and with it the story
    evaluate();
    expect(step()).toBe('pair');
    runMissionAction('two-stars');
    await settle();
    expect(await awaitsAtHome()).toBe('Our Place');
  });

  it('does not lose an earlier system that is still waiting', async () => {
    u().replace({ ...initialUniverse(), name: 'First' });
    await putBy();
    u().replace({ ...initialUniverse(), name: 'Second' });
    await putBy();
    expect(await awaitsAtHome()).toBe('Second');
    expect((await peek('previous'))?.universe.name).toBe('First');
  });

  it('keeps their system even when there is nowhere to write it down', async () => {
    full = true;
    u().replace({ ...initialUniverse(), name: 'Our Place' });
    await goThere();
    expect(u().name).toBe('The Vanishing Star');
    expect(await awaitsAtHome()).toBe('Our Place');
    full = false;
    await goHome();
    expect(u().name).toBe('Our Place');
  });

  it('lets them change their mind about Crumb, and find it again if they delete it', async () => {
    await goThere();
    m().mark('swell');
    m().mark('gone');
    u().setStar(lives()[2]!);
    m().mark('found');
    m().mark('pictured');
    evaluate();
    const now = () => def.steps[currentStepIndex(def, ctx())]!;
    const action = () => { const { action: a } = now(); return typeof a === 'function' ? a(ctx()) : a; };
    expect(now().target!(ctx())).toEqual([NEAREST, 0.03]);
    runMissionAction('give-world');
    expect(action()).toBeUndefined();
    expect(now().target!(ctx())).toBeUndefined();
    pull(1);
    u().updatePlanet('crumb', { distance: 6.4 });
    pull(30);
    expect(u().planets.some((p) => p.id === 'crumb')).toBe(true);
    expect(action()?.kind).toBe('give-world');
    u().removePlanet('crumb');
    expect(action()?.kind).toBe('create-world');
    runMissionAction('create-world');
    expect(u().planets.map((p) => p.id).sort()).toEqual(['crumb', 'vesper']);
  });

  it('is just as happy with another world', async () => {
    await goThere();
    for (const flag of ['swell', 'gone', 'found', 'pictured']) m().mark(flag);
    u().setStar(lives()[2]!);
    u().updatePlanet('vesper', { distance: NEAREST });
    pull(60);
    expect(u().planets.map((p) => p.id)).toEqual(['crumb']);
    expect(kindling.current).not.toBeNull();
    endKindling();
    evaluate();
    expect(m().progress.status).toBe('complete');
  });

  it('has no room for another star, nor time for anybody to live there', async () => {
    await goThere();
    expect(noMoreStars(u(), m().progress)).toBe('story');
    seedLifeOn('vesper');
    expect(u().planets.find((p) => p.id === 'vesper')?.lifeSeeded).toBe(false);
    expect(useUi.getState().toasts.at(-1)?.title).toBe('There isn’t time for life here');
  });

  it('shows the ring for as long as it takes to look at it, and no longer', async () => {
    await goThere();
    kindle();
    let t = 0;
    while (!kindling.advance(DT)) t += DT;
    expect(t).toBeCloseTo(KINDLING_SECONDS, 0);
    u().replace(initialUniverse());
    expect(kindling.current).toBeNull();
  });

  it('is told in words that are kind to black holes', () => {
    const c = ctx();
    const said = [def.summary, def.teaser, def.completion.body, def.completion.after,
      ...def.steps.flatMap((s) => [s.label, typeof s.objective === 'function' ? s.objective(c) : s.objective, s.hint(c)])].join(' ');
    expect(said).not.toMatch(/\b(eat|eats|eaten|swallow\w*|suck\w*|devour\w*|monster)\b/i);
  });
});

it('ends any of it that is still going when another system is opened', () => {
  ageing.begin('gone', lives()[1]!, null);
  u().replace(initialUniverse());
  expect(ageing.current).toBeNull();
  endAgeing(); // and nothing comes of asking twice
});
