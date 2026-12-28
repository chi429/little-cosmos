import { beforeEach, describe, expect, it } from 'vitest';
import { changeStar, createSun, startMission } from '../../src/app/actions';
import { ACHIEVEMENTS } from '../../src/missions/catalog';
import { parseSave } from '../../src/persistence/schema';
import { habitableZone, isTemperate, surfaceTemperature } from '../../src/simulation/habitability';
import { HOLE_CARDS } from '../../src/simulation/holeCards';
import { STAMPS } from '../../src/simulation/materials';
import { upbringing } from '../../src/simulation/nature';
import { LIMITS, TYPE_INFO, createPlanet, findOpenDistance } from '../../src/simulation/planetFactory';
import { gasGlow, pullLimit, ringLight } from '../../src/simulation/pull';
import { starKm } from '../../src/simulation/sizes';
import {
  DEFAULT_STAR, MAX_STARS, STAR_INFO, addSun, canResize, createStar, darkShare, danceOf, heatStar, holeWeight, isDark, isDarkSun, lightShares,
  placingWarmth, removeSun, resizeSun, setGas, starRadius, starWarmth, sunsOf, swapSun, type Star,
} from '../../src/simulation/stars';
import { FRAMES, subjectOf, type Scene } from '../../src/simulation/subjects';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { chosenSun, initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { PlanetType } from '../../src/types/planet';

const u = () => useUniverse.getState();
const hole = createStar('black-hole');
const sizes = STAR_INFO['black-hole'].size;
const every = (star: Star) => [star, addSun(star), addSun(addSun(star))];

beforeEach(() => {
  u().replace(initialUniverse());
  useMissions.getState().replace(initialMissions());
});

describe('a black hole', () => {
  it('is as wide as its weight says: about 6 km for every Sun', () => {
    expect(holeWeight(hole)).toBeCloseTo(10, 1);
    expect(sizes.map((size) => Math.round(holeWeight({ type: 'black-hole', size })))).toEqual([4, 10, 33]);
    for (const size of sizes) expect((starKm({ type: 'black-hole', size }) * 2) / holeWeight({ type: 'black-hole', size })).toBeCloseTo(5.9, 1);
    // The width of a city, where even a pulsar is 24 km.
    expect(Math.round(starKm(hole) * 2)).toBe(59);
    expect(canResize('black-hole')).toBe(true);
  });

  it('is drawn large enough to find, and larger the heavier it is', () => {
    const drawn = sizes.map((size) => starRadius({ type: 'black-hole', size }));
    expect(drawn).toEqual([...drawn].sort((a, b) => a - b));
    expect(drawn[0]).toBeGreaterThan(0.3);
    expect(drawn[2]).toBeLessThan(starRadius(DEFAULT_STAR));
  });

  it('warms nothing, however close', () => {
    expect(isDark(hole)).toBe(true);
    for (const size of sizes)
      for (const distance of [LIMITS.distance[0], 0.05, 1, 30]) {
        const p = createPlanet('rocky', { distance });
        const celsius = surfaceTemperature(p, starWarmth({ type: 'black-hole', size }));
        expect(Number.isFinite(celsius)).toBe(true);
        expect(celsius).toBeLessThan(-200);
        expect(isTemperate(celsius)).toBe(false);
      }
    // What would be its warm zone is far inside the closest orbit there is.
    expect(habitableZone(0.45, starWarmth(hole)).outer).toBeLessThan(LIMITS.distance[0]);
  });

  it('can’t be turned up', () => {
    expect(heatStar(hole, 5)).toEqual(hole);
    expect(starWarmth({ ...hole, warmth: 5 })).toBe(starWarmth(hole));
    // A star that was burning harder than it should keeps none of that when it goes dark.
    const fierce = heatStar(DEFAULT_STAR, 40);
    expect(swapSun(fierce, 0, 'black-hole').warmth).toBeUndefined();
    expect(starWarmth(swapSun(swapSun(fierce, 0, 'black-hole'), 0, 'yellow'))).toBeCloseTo(1);
  });

  it('gives sums that divide by a star’s warmth something to divide by', () => {
    for (const star of [hole, { ...hole, others: [createStar('black-hole')] }, { ...hole, others: [createStar('black-hole'), createStar('black-hole')] }]) {
      expect(starWarmth(star)).toBeGreaterThan(0);
      const shares = lightShares(star);
      expect(shares.every(Number.isFinite)).toBe(true);
      expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(1);
      expect(Number.isFinite(Math.log10(starWarmth(star)))).toBe(true);
    }
    const p = createPlanet('rocky', { distance: 1 });
    expect(Object.values(upbringing(p, hole)).every((v) => typeof v !== 'number' || Number.isFinite(v))).toBe(true);
  });

  it('leaves new worlds where a star like our Sun would have had them, well clear of its pull', () => {
    expect(placingWarmth(hole)).toBe(1);
    for (const type of Object.keys(TYPE_INFO) as PlanetType[]) {
      const there = findOpenDistance(type, [], placingWarmth(hole));
      expect(there).toBe(findOpenDistance(type, [], starWarmth(DEFAULT_STAR)));
      expect(there).toBeGreaterThan(pullLimit({ type }));
    }
    u().setStar(hole);
    const id = u().addPlanet('ocean')!;
    const added = u().planets.find((p) => p.id === id)!;
    expect(added.distance).toBeGreaterThan(0.3);
    expect(added.distance).toBeLessThan(LIMITS.distance[1]);
  });

  it('takes hold of a world no sooner than a star does', () => {
    // How close is too close goes by the world, and not by what it goes round.
    u().setStar(hole);
    const far = u().planets.map((p) => p.distance);
    for (let t = 0; t < 30; t += 0.1) u().pull(0.1);
    expect(u().planets.map((p) => p.distance)).toEqual(far);
    expect(u().dust).toEqual([]);
  });
});

describe('a black hole with a star beside it', () => {
  it('has that star’s warm zone, and all of its light', () => {
    const pair = addSun(hole);
    expect(isDark(pair)).toBe(false);
    expect(darkShare(pair)).toBe(0.5);
    expect(sunsOf(pair).map((s) => s.type)).toEqual(['black-hole', 'yellow']);
    expect(starWarmth(pair)).toBeCloseTo(1, 3);
    expect(placingWarmth(pair)).toBe(starWarmth(pair));
    const [dark, bright] = lightShares(pair);
    expect(dark).toBeLessThan(1e-6);
    expect(bright).toBeCloseTo(1);
    // And then it can be turned up, as any star can.
    expect(heatStar(pair, 3).warmth).toBe(3);
  });

  it('hardly moves, while the star swings wide round it', () => {
    // It weighs as much as ten Suns, so the star beside it does nearly all of the going round.
    const { close } = danceOf(addSun(hole));
    expect(close.first).toBeLessThan(close.second / 8);
    expect(close.first + close.second).toBeCloseTo(close.apart);
    // Two stars alike share it evenly.
    const twins = danceOf({ ...DEFAULT_STAR, others: [DEFAULT_STAR] });
    expect(twins.close.first).toBeCloseTo(twins.close.second);
  });

  it('keeps every mixture sound: one, two or three, of either', () => {
    for (const first of ['black-hole', 'yellow'] as const)
      for (const star of every(createStar(first)).flatMap((s) => [s, swapSun(s, sunsOf(s).length - 1, 'black-hole')])) {
        expect(Number.isFinite(starWarmth(star))).toBe(true);
        expect(darkShare(star)).toBe(sunsOf(star).filter(isDarkSun).length / sunsOf(star).length);
        expect(isDark(star)).toBe(sunsOf(star).every(isDarkSun));
        expect(Number.isFinite(danceOf(star).reach)).toBe(true);
      }
  });

  it('weighs what the slider says, whoever else is there', () => {
    const heavy = resizeSun(addSun(hole), 0, sizes[2]);
    expect(Math.round(holeWeight(sunsOf(heavy)[0]!))).toBe(33);
    expect(sunsOf(heavy)[1]).toEqual(createStar('yellow'));
  });
});

describe('the glowing ring', () => {
  const quiet = setGas(hole, 0, false);

  it('comes with every new black hole, and with no other star', () => {
    for (const type of Object.keys(STAR_INFO) as (keyof typeof STAR_INFO)[]) expect(!!createStar(type).gas).toBe(type === 'black-hole');
    changeStar('black-hole');
    expect(u().star.gas).toBe(true);
    changeStar('yellow');
    expect(u().star).not.toHaveProperty('gas');
  });

  it('can be turned off and on again, and nothing else changes', () => {
    expect(quiet).toEqual({ type: 'black-hole', size: hole.size });
    expect(setGas(quiet, 0, true)).toEqual(hole);
    // Each black hole has its own, and a star that shines by itself has no use for one.
    const pair = addSun(hole);
    expect(sunsOf(setGas(pair, 0, false)).map((s) => !!s.gas)).toEqual([false, false]);
    expect(setGas(pair, 1, true)).toEqual(pair);
    // A warm zone that has been moved stays where it was put.
    expect(setGas(heatStar(pair, 3), 0, false).warmth).toBe(3);
  });

  it('stays as it is when the weight changes, or company comes and goes', () => {
    for (const star of [hole, quiet]) {
      expect(!!resizeSun(star, 0, sizes[2]).gas).toBe(!!star.gas);
      expect(!!addSun(star).gas).toBe(!!star.gas);
      expect(!!removeSun(addSun(star), 1).gas).toBe(!!star.gas);
    }
  });

  it('is saved, and one that was saved in the dark stays dark', () => {
    const load = (star: unknown) => parseSave({ format: 'little-cosmos', version: 1, universe: { ...initialUniverse(), star }, missions: {} }).universe.star;
    const three: Star = { ...quiet, others: [hole, createStar('yellow')] };
    for (const star of [hole, quiet, three]) expect(load(JSON.parse(JSON.stringify(star)))).toEqual(star);
    expect(load({ ...DEFAULT_STAR, gas: true })).toEqual(DEFAULT_STAR);
    expect(load({ ...quiet, gas: 'yes' })).toEqual(quiet);
  });

  it('shines by itself, and brighter with a world in it', () => {
    expect(gasGlow(hole, 0, 0)).toBeGreaterThan(0.5);
    expect(gasGlow(hole, 0, 0.2)).toBeGreaterThan(gasGlow(hole, 0, 0));
    expect(gasGlow(quiet, 0, 0)).toBe(0);
    expect(gasGlow(quiet, 0, 0.5)).toBeGreaterThan(0);
    expect(gasGlow(DEFAULT_STAR, 0, 1)).toBe(0);
    expect(gasGlow(hole, 3, 1)).toBe(0);
    for (const star of [...every(hole), ...every(quiet), ...every(DEFAULT_STAR)])
      for (const dusty of [0, 0.4, 1.36]) {
        sunsOf(star).forEach((_, i) => expect(gasGlow(star, i, dusty)).toBeLessThanOrEqual(1));
        expect(ringLight(star, dusty)).toBeGreaterThanOrEqual(0);
        expect(ringLight(star, dusty)).toBeLessThanOrEqual(1);
      }
    expect(ringLight(quiet, 0)).toBe(0);
    expect(ringLight(DEFAULT_STAR, 1)).toBe(0);
  });

  it('warms nothing', () => {
    expect(starWarmth(hole)).toBe(starWarmth(quiet));
    expect(isDark(hole)).toBe(true);
  });
});

describe('choosing a black hole', () => {
  it('turns the chosen star into one, and back', () => {
    changeStar('black-hole');
    expect(chosenSun(u())).toEqual(hole);
    expect(isDark(u().star)).toBe(true);
    changeStar('yellow');
    expect(u().star).toEqual(DEFAULT_STAR);
  });

  it('is a discovery once a star goes round it', () => {
    const found = () => useMissions.getState().discoveries;
    changeStar('black-hole');
    expect(found()).not.toContain('dark-partner');
    createSun();
    expect(sunsOf(u().star).map((s) => s.type)).toEqual(['black-hole', 'yellow']);
    expect(found()).toContain('dark-partner');
    expect(found()).not.toContain('ring-of-light');
  });

  it('is saved, and comes back as it was', () => {
    const load = (star: unknown) => parseSave({ format: 'little-cosmos', version: 1, universe: { ...initialUniverse(), star }, missions: {} }).universe.star;
    const heavy = resizeSun(addSun(hole), 0, sizes[2]);
    expect(load(JSON.parse(JSON.stringify(hole)))).toEqual(hole);
    expect(load(JSON.parse(JSON.stringify(heavy)))).toEqual(heavy);
    // One that was somehow saved burning has nothing to burn.
    expect(load({ ...hole, warmth: 9 })).toEqual(hole);
  });

  it('is given a partner when a story begins, since every story needs somewhere warm', () => {
    u().setStar(hole);
    startMission('first-life');
    expect(isDark(u().star)).toBe(false);
    expect(sunsOf(u().star).map((s) => s.type)).toEqual(['black-hole', 'yellow']);
    // With no room for another, one of three becomes a star again.
    const three: Star = { ...hole, others: [createStar('black-hole'), createStar('black-hole')] };
    u().setStar(three);
    startMission('first-life');
    expect(sunsOf(u().star)).toHaveLength(MAX_STARS);
    expect(sunsOf(u().star).map((s) => s.type)).toEqual(['black-hole', 'black-hole', 'yellow']);
    // A system with a star in it already is left alone.
    u().setStar(addSun(hole));
    const before = u().star;
    startMission('first-life');
    expect(u().star).toBe(before);
  });
});

describe('what is said about black holes', () => {
  it('has a stamp and somewhere to check on every card', () => {
    expect(new Set(HOLE_CARDS.map((c) => c.id)).size).toBe(HOLE_CARDS.length);
    expect(HOLE_CARDS).toHaveLength(8);
    for (const card of HOLE_CARDS) {
      expect(STAMPS[card.stamp]).toBeDefined();
      expect(card.sources.length).toBeGreaterThan(0);
      for (const { name, link } of card.sources) {
        expect(name.length).toBeGreaterThan(3);
        expect(link).toMatch(/^https:\/\//);
      }
      // Short enough to read on a phone without scrolling the card.
      expect(card.says.length).toBeLessThan(330);
    }
    expect(HOLE_CARDS.at(-1)!.stamp).toBe('unknown');
    expect(STAMPS.unknown.label).toBe('Nobody knows');
  });

  it('never makes one out to be hungry', () => {
    const said = [
      ...HOLE_CARDS.flatMap((c) => [c.name, c.says, c.news ?? '']),
      STAR_INFO['black-hole'].label, STAR_INFO['black-hole'].blurb,
      ...ACHIEVEMENTS.filter((a) => a.id === 'dark-partner' || a.id === 'ring-of-light').flatMap((a) => [a.title, a.description]),
    ].join(' ');
    expect(said).not.toMatch(/\b(eat|eats|eating|ate|swallow\w*|devour\w*|gobbl\w*|hungry|feeds?|monster)\b/i);
    // The one place the word turns up is to say that it doesn't.
    expect(said.match(/suck/gi)).toHaveLength(1);
    expect(said).toContain('doesn’t suck');
  });

  it('has two discoveries to make', () => {
    const ids = ACHIEVEMENTS.map((a) => a.id);
    expect(ids).toContain('dark-partner');
    expect(ids).toContain('ring-of-light');
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('a picture of a black hole', () => {
  const scene: Scene = { view: 'star', universe: 'Home', planet: null, dark: false, shadows: 0, visitor: null, thrown: false, suns: 1 };
  it('has a frame of its own in the album', () => {
    expect(subjectOf({ ...scene, hole: true })).toEqual({ subject: 'bent-light', title: 'Bent starlight' });
    expect(subjectOf(scene).subject).toBe('star');
    expect(FRAMES.map((f) => f.subject)).toContain('bent-light');
    // From further off it is a picture of the system, like any other.
    expect(subjectOf({ ...scene, view: 'system', hole: true }).subject).toBe('system');
  });
});
