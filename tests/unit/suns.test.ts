import { beforeEach, describe, expect, it } from 'vitest';
import { changeStar, createSun, noMoreStars, removeChosenSun, runMissionAction } from '../../src/app/actions';
import { parseSave } from '../../src/persistence/schema';
import { canGrowOld } from '../../src/simulation/ageing';
import { choreograph, standing } from '../../src/simulation/dance';
import { upbringing } from '../../src/simulation/nature';
import { SimulationRuntime } from '../../src/simulation/runtime';
import {
  DEFAULT_STAR, MAX_STARS, STAR_INFO, addSun, createStar, heatStar, isAlone, lightShares, orbitRoom, orbitSize, ownWarmth, removeSun, resizeSun,
  restStar, starRadius, starReach, starWarmth, sunRadius, sunsOf, swapSun, type Star, type StarType,
} from '../../src/simulation/stars';
import { LIMITS, createPlanet } from '../../src/simulation/planetFactory';
import { useMissions } from '../../src/store/missionStore';
import { chosenSun, initialUniverse, useUniverse } from '../../src/store/universeStore';

const u = () => useUniverse.getState();
const kinds = (star: Star) => sunsOf(star).map((s) => s.type);
const TYPES = Object.keys(STAR_INFO) as StarType[];
/** Every mixture of two and of three, each at its smallest and at its largest. */
const FAMILIES: Star[] = TYPES.flatMap((a) => TYPES.flatMap((b) => [null, ...TYPES].flatMap((c) => [0, 2].map((k) => {
  const sun = (type: StarType) => ({ type, size: STAR_INFO[type].size[k]! });
  return { ...sun(a), others: [sun(b), ...(c ? [sun(c)] : [])] };
}))));

describe('stars that share a system', () => {
  it('come one at a time, up to three, and go again', () => {
    const two = addSun(DEFAULT_STAR);
    const three = addSun(two);
    expect(kinds(two)).toEqual(['yellow', 'orange']);
    expect(kinds(three)).toEqual(['yellow', 'orange', 'red-dwarf']);
    expect(addSun(three)).toBe(three);
    expect(kinds(removeSun(three, 0))).toEqual(['orange', 'red-dwarf']);
    expect(removeSun(two, 1)).toEqual(DEFAULT_STAR);
    expect(removeSun(DEFAULT_STAR, 0)).toBe(DEFAULT_STAR); // somebody has to stay
  });

  it('can each be changed without touching the others', () => {
    const three = addSun(addSun(DEFAULT_STAR));
    expect(kinds(swapSun(three, 1, 'pulsar'))).toEqual(['yellow', 'pulsar', 'red-dwarf']);
    expect(kinds(swapSun(three, 0, 'white'))).toEqual(['white', 'orange', 'red-dwarf']);
    expect(sunsOf(resizeSun(three, 2, 0.1)).map((s) => s.size)).toEqual([1, 0.75, 0.1]);
    expect(sunsOf(resizeSun(three, 0, 99))[0]!.size).toBe(1.4);
  });

  it('warm their worlds together', () => {
    const twins: Star = { ...DEFAULT_STAR, others: [createStar('yellow')] };
    expect(starWarmth(twins)).toBeCloseTo(Math.SQRT2); // twice the light reaches as far as that
    expect(lightShares(twins)).toEqual([0.5, 0.5]);
    expect(ownWarmth({ ...twins, others: [createStar('blue-giant')] })).toBeCloseTo(20.02, 1);
  });

  it('keep a warm zone that has been moved, and let it go', () => {
    const hot = heatStar(DEFAULT_STAR, 3);
    const two = addSun(hot);
    expect(two.warmth).toBeCloseTo(3 * ownWarmth(two), 1);
    expect(removeSun(two, 1).warmth).toBeCloseTo(3, 1);
    expect(restStar(two)).toEqual(addSun(DEFAULT_STAR));
  });

  it('shape whoever grows up there by whichever is brightest', () => {
    const p = createPlanet('ocean');
    expect(upbringing(p, createStar('red-dwarf')).light).toBe(-1);
    expect(upbringing(p, { ...createStar('blue-giant'), others: [createStar('red-dwarf')] }).light).toBeGreaterThan(0.95);
  });

  it('are not for The Red Giant', () => {
    expect(canGrowOld(DEFAULT_STAR)).toBe(true);
    expect(canGrowOld(addSun(DEFAULT_STAR))).toBe(false);
  });
});

describe('the dance', () => {
  it('leaves one star by itself in the middle, just as it was', () => {
    for (const type of TYPES) {
      const star = createStar(type);
      expect(starReach(star)).toBe(starRadius(star));
      expect(standing(choreograph([{ radius: 2, mass: 1 }]), 0, 1, 2)).toEqual({ x: 0, z: 0 });
    }
  });

  it('never lets two touch, or any of them near a world, whichever they are', () => {
    const closest = { ...createPlanet('gas'), distance: LIMITS.distance[0], eccentricity: LIMITS.eccentricity[1] };
    for (const star of FAMILIES) for (const real of [false, true]) {
      const suns = sunsOf(star);
      const reach = starReach(star, real);
      const dance = choreograph(suns.map((_, i) => ({ radius: sunRadius(star, i, real), mass: 1 })));
      expect(dance.reach).toBeGreaterThan(0);
      expect(orbitSize(closest, star, real) * (1 - closest.eccentricity)).toBeGreaterThan(reach);
      expect(Number.isFinite(orbitRoom(star, real))).toBe(true);
    }
    for (const star of FAMILIES) {
      const sim = new SimulationRuntime();
      for (let i = 0; i < 40; i++) {
        sim.advance([], 7.3, 3, star);
        const here = sim.suns.slice(0, sunsOf(star).length);
        for (const [k, a] of here.entries()) {
          expect(Math.hypot(a.x, a.z) + a.radius).toBeLessThan(starReach(star) * 1.02);
          for (const b of here.slice(k + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(a.radius + b.radius);
        }
      }
    }
  });

  it('swings the lightest widest', () => {
    const sim = new SimulationRuntime();
    const star = addSun(addSun(DEFAULT_STAR));
    const far = [0, 0, 0];
    for (let i = 0; i < 600; i++) {
      sim.advance([], 0.5, 0.5, star);
      sim.suns.forEach((s, k) => { if (i > 60) far[k] = Math.max(far[k]!, Math.hypot(s.x, s.z)); });
    }
    expect(far[2]).toBeGreaterThan(far[1]!);
    expect(far[1]).toBeGreaterThan(far[0]!);
  });

  it('moves smoothly when stars come and go, and stops while time does', () => {
    const sim = new SimulationRuntime();
    const three = addSun(addSun(DEFAULT_STAR));
    const places = () => sim.suns.map(({ x, z }) => ({ x, z }));
    const step = (star: Star, dt = 1 / 60) => {
      const before = new Map(sim.suns.map((s) => [s, { x: s.x, z: s.z, radius: s.radius }]));
      sim.advance([], dt, 1 / 60, star);
      // One too small to see can turn up anywhere.
      return Math.max(...sim.suns.map((s) => { const b = before.get(s)!; return b.radius < 0.2 ? 0 : Math.hypot(s.x - b.x, s.z - b.z); }));
    };
    let jump = 0;
    const run = (star: Star, frames = 200) => { for (let i = 0; i < frames; i++) jump = Math.max(jump, step(star)); };
    run(DEFAULT_STAR);
    run(addSun(DEFAULT_STAR));
    run(three);
    sim.releaseSun(0);
    run(removeSun(three, 0));
    expect(jump).toBeLessThan(0.4);
    expect(sim.suns.map((s) => s.radius > 0.01)).toEqual([true, true, false]);
    run(three, 400);
    const still = places();
    for (let i = 0; i < 50; i++) step(three, 0);
    places().forEach((p, i) => { expect(p.x).toBeCloseTo(still[i]!.x, 2); expect(p.z).toBeCloseTo(still[i]!.z, 2); });
  });
});

describe('choosing stars', () => {
  beforeEach(() => {
    u().replace({ ...initialUniverse(), mode: 'free' });
    useMissions.setState({ discoveries: [], progress: { ...useMissions.getState().progress, status: 'idle' } });
  });

  it('adds up to three, changes the chosen one, and remembers three as a discovery', () => {
    createSun();
    expect(u().starSelected && u().starIndex).toBe(1);
    changeStar('blue-giant');
    expect(kinds(u().star)).toEqual(['yellow', 'blue-giant']);
    expect(useMissions.getState().discoveries).not.toContain('three-suns');
    createSun();
    createSun();
    expect(sunsOf(u().star)).toHaveLength(MAX_STARS);
    expect(noMoreStars(u(), useMissions.getState().progress)).toBe('full');
    expect(useMissions.getState().discoveries).toContain('three-suns');
    u().selectStar(0);
    removeChosenSun();
    expect(kinds(u().star)).toEqual(['blue-giant', 'orange']);
    expect(chosenSun(u()).type).toBe('blue-giant');
    removeChosenSun();
    removeChosenSun();
    expect(isAlone(u().star)).toBe(true);
  });

  it('keeps hold of a star that is there when the others go all at once', () => {
    createSun();
    createSun();
    u().setStar(DEFAULT_STAR);
    expect(u().starIndex).toBe(0);
    changeStar('pulsar');
    expect(u().star).toEqual(createStar('pulsar'));
  });

  it('makes way for one star like our Sun when The Red Giant begins, and nobody feels it', () => {
    u().setMode('discovery');
    const maris = u().planets.find((p) => p.id === 'maris')!;
    u().updatePlanet('maris', { life: 1, lifeSeeded: true });
    createSun();
    createSun();
    const felt = maris.distance / starWarmth(u().star);
    useMissions.getState().start('red-giant');
    runMissionAction('young-star');
    expect(u().star).toEqual(DEFAULT_STAR);
    expect(u().planets.find((p) => p.id === 'maris')!.distance).toBeCloseTo(felt, 2);
    expect(canGrowOld(u().star)).toBe(true);
  });

  it('waits while The Red Giant is being played', () => {
    u().setMode('discovery');
    useMissions.setState({ progress: { missionId: 'red-giant', status: 'active', planetId: null, flags: [] } });
    createSun();
    expect(isAlone(u().star)).toBe(true);
    expect(noMoreStars(u(), useMissions.getState().progress)).toBe('story');
  });

  it('is kept in saves, and damaged ones are put right', () => {
    const load = (star: unknown) =>
      parseSave({ format: 'little-cosmos', version: 1, universe: { ...initialUniverse(), star }, missions: {} }).universe.star;
    const three = heatStar(addSun(addSun(DEFAULT_STAR)), 5);
    expect(load(JSON.parse(JSON.stringify(three)))).toEqual(three);
    expect(load({ type: 'yellow', size: 1 })).toEqual(DEFAULT_STAR);
    expect(load({ type: 'yellow', size: 1, others: 'cheese' })).toEqual(DEFAULT_STAR);
    expect(load({ type: 'yellow', size: 1, others: [null, { type: 'cheese' }, { type: 'pulsar', size: 9 }] })).toEqual({ ...DEFAULT_STAR, others: [createStar('pulsar')] });
    expect(sunsOf(load({ type: 'yellow', size: 1, others: Array(9).fill({ type: 'white' }) }))).toHaveLength(MAX_STARS);
  });
});
