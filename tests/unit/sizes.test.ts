import { describe, expect, it } from 'vitest';
import { LIMITS, initialPlanets, radiusKm, sceneRadius } from '../../src/simulation/planetFactory';
import { SimulationRuntime } from '../../src/simulation/runtime';
import { STAR_ID, createLineup, exhibit, lineUp, orbitFact, realStarRadius, sizeFact, trueRadius, trueStarRadius, type Exhibit, type Room } from '../../src/simulation/sizes';
import { DEFAULT_STAR, STAR_INFO, createStar, starRadius, type Star, type StarType } from '../../src/simulation/stars';

const EARTH = 6371;
const JUPITER = 69900;
const at = (km: number) => trueRadius(sceneRadius(km));
const ball = (id: string, km: number): Exhibit => ({ id, radius: at(km), wide: at(km), tall: at(km) });
const SCREENS: [string, Room][] = [
  ['desktop', { width: 1240, height: 550, gap: 22, header: 38, label: { width: 96, height: 56 } }],
  ['phone', { width: 374, height: 550, gap: 8, header: 38, label: { width: 76, height: 50 } }],
  ['phone with a panel open', { width: 374, height: 320, gap: 8, header: 38, label: { width: 76, height: 50 } }],
  ['phone on its side', { width: 828, height: 216, gap: 8, header: 38, label: { width: 76, height: 50 } }],
];
const TWELVE = [JUPITER * 2, JUPITER, 58200, 24600, EARTH, EARTH, 3390, 2440, 1737, 1188, 473, 200].map((km, i) => ball(`w${i}`, km));

describe('real sizes side by side', () => {
  it('keeps true proportions, which orbits do not', () => {
    expect(at(JUPITER) / at(EARTH)).toBeCloseTo(JUPITER / EARTH, 1);
    expect(sceneRadius(JUPITER) / sceneRadius(EARTH)).toBeLessThan(2);
    expect(trueStarRadius(DEFAULT_STAR) / at(EARTH)).toBeCloseTo(109.2, 0);
  });

  it.each(SCREENS)('fits twelve worlds on a %s without any touching', (_, room) => {
    const { scale, spots } = lineUp(TWELVE, trueStarRadius(DEFAULT_STAR), room);
    expect(spots.size).toBe(12);
    const boxes = TWELVE.map((w) => {
      const s = spots.get(w.id)!;
      const half = Math.max(w.wide * scale, room.label.width / 2);
      return { left: s.x * scale - half, right: s.x * scale + half, top: s.y * scale + w.tall * scale, bottom: s.y * scale - w.tall * scale - room.label.height };
    });
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(-room.width / 2 - 0.01);
      expect(b.right).toBeLessThanOrEqual(room.width / 2 + 0.01);
      expect(b.top).toBeLessThanOrEqual(room.height / 2 - room.header + 0.01);
      expect(b.bottom).toBeGreaterThanOrEqual(-room.height / 2 - 0.01);
    }
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => {
      const apart = a.right <= b.left + 0.01 || b.right <= a.left + 0.01 || a.bottom >= b.top - 0.01 || b.bottom >= a.top - 0.01;
      expect(apart).toBe(true);
    }));
  });

  it('shows only the edge of a star that dwarfs its worlds, and lines up one that does not', () => {
    const worlds = [ball('jove', JUPITER), ball('terra', EARTH)];
    const [, room] = SCREENS[0]!;
    const sun = lineUp(worlds, trueStarRadius(DEFAULT_STAR), room);
    expect(sun.spots.has(STAR_ID)).toBe(false);
    const edge = (sun.towering!.x + sun.towering!.radius) * sun.scale;
    expect(edge).toBeGreaterThan(-room.width / 2);
    expect(edge).toBeLessThan((sun.spots.get('jove')!.x - at(JUPITER)) * sun.scale);
    const ember = lineUp(worlds, trueStarRadius(createStar('white-dwarf')), room);
    expect(ember.towering).toBeNull();
    // Largest first: Jupiter, then a white dwarf, which is a little wider than Earth.
    expect([...ember.spots.keys()]).toEqual(['jove', STAR_ID, 'terra']);
  });

  it('copes with no worlds at all', () => {
    const plan = lineUp([], trueStarRadius(DEFAULT_STAR), SCREENS[0]![1]);
    expect(plan.spots.size).toBe(0);
    expect(Number.isFinite(plan.scale)).toBe(true);
  });

  it('makes room for rings however they are tipped', () => {
    const view = createLineup(0);
    const world = { id: 'a', rings: true, type: 'gas' as const };
    const upright = exhibit(world, 1, { lean: 0, roll: 0 }, view);
    expect(upright.wide).toBeGreaterThan(2.4);
    expect(upright.tall).toBe(1);
    const onItsSide = exhibit(world, 1, { lean: 0, roll: Math.PI / 2 }, view);
    expect(onItsSide.wide).toBe(1);
    expect(onItsSide.tall).toBeGreaterThan(2.4);
  });

  it('flies worlds out to the line-up and back to their orbits', () => {
    const r = new SimulationRuntime();
    const planets = initialPlanets();
    const settle = (comparing: boolean) => { for (let i = 0; i < 200; i++) r.advance(planets, 0, 0.016, DEFAULT_STAR, comparing); };
    settle(false);
    const before = planets.map((p) => ({ ...r.bodies.get(p.id)! }));
    r.lineup = createLineup(0.4);
    r.lineup.plan = lineUp(planets.map((p) => exhibit(p, trueRadius(p.radius), { lean: 0, roll: 0 }, r.lineup!)), trueStarRadius(DEFAULT_STAR), SCREENS[0]![1]);
    settle(true);
    expect(r.bodies.get('solace')!.radius / r.bodies.get('maris')!.radius).toBeCloseTo(radiusKm(1.95) / radiusKm(0.98), 3);
    settle(false);
    planets.forEach((p, i) => {
      const b = r.bodies.get(p.id)!;
      expect([b.x, b.y, b.z, b.radius]).toEqual([before[i]!.x, 0, before[i]!.z, before[i]!.radius]);
    });
  });

  it('picks a comparison worth reading', () => {
    const planets = initialPlanets();
    expect(sizeFact(planets, DEFAULT_STAR, null)).toBe('Solace is 29 times as wide as Ember.');
    expect(sizeFact(planets, DEFAULT_STAR, 'maris')).toBe('Solace is 11 times as wide as Maris.');
    expect(sizeFact(planets, DEFAULT_STAR, STAR_ID)).toBe('The star is 285 times as wide as Ember.');
    expect(sizeFact([planets[0]!], createStar('pulsar'), null)).toMatch(/^Ember is .* times as wide as the star\.$/);
    expect(sizeFact([], DEFAULT_STAR, null)).toBe('');
  });
});

describe('real sizes in orbit', () => {
  const STEP = 1 / 60;
  const run = (r: SimulationRuntime, planets: ReturnType<typeof initialPlanets>, star: Star, real: boolean, seconds: number, each?: () => void, comparing = false) => {
    for (let t = 0; t < seconds; t += STEP) {
      r.advance(planets, STEP, STEP, star, comparing, undefined, real);
      each?.();
    }
  };

  it('draws worlds and the star to one scale while they keep going round, and puts them back', () => {
    const r = new SimulationRuntime();
    const planets = initialPlanets();
    run(r, planets, DEFAULT_STAR, false, 1);
    run(r, planets, DEFAULT_STAR, true, 6);
    const [solace, maris] = ['solace', 'maris'].map((id) => r.bodies.get(id)!);
    expect(solace!.radius / maris!.radius).toBeCloseTo(radiusKm(1.95) / radiusKm(0.98), 3);
    expect(r.starRadius / maris!.radius).toBeCloseTo(695_700 / radiusKm(0.98), 0);
    expect(maris!.y).toBe(0);
    const { phase } = maris!;
    run(r, planets, DEFAULT_STAR, true, 1);
    expect(maris!.phase).toBeGreaterThan(phase);
    run(r, planets, DEFAULT_STAR, false, 6);
    expect(maris!.radius).toBeCloseTo(0.98, 5);
    expect(r.starRadius).toBeCloseTo(starRadius(DEFAULT_STAR), 3);
  });

  it('never lets a star swallow a world, at any size or on the way there', () => {
    for (const type of Object.keys(STAR_INFO) as StarType[])
      for (const size of STAR_INFO[type].size) {
        const star = { type, size };
        // The hardest cases: as close as can be, on the most stretched orbit, smallest and largest.
        const planets = LIMITS.radius.map((radius, i) => ({ ...initialPlanets()[i]!, radius, distance: LIMITS.distance[0], eccentricity: LIMITS.eccentricity[1] }));
        const r = new SimulationRuntime();
        run(r, planets, star, false, 4);
        const clear = () => { for (const b of r.bodies.values()) expect(b.semiMajor * (1 - b.eccentricity)).toBeGreaterThan(r.starRadius + b.radius); };
        run(r, planets, star, true, 4, clear);
        run(r, planets, star, false, 4, clear);
      }
  });

  it('goes between the line-up and orbit without a world changing size', () => {
    const r = new SimulationRuntime();
    const planets = initialPlanets();
    r.lineup = createLineup(0.4);
    r.lineup.plan = lineUp(planets.map((p) => exhibit(p, trueRadius(p.radius), { lean: 0, roll: 0 }, r.lineup!)), trueStarRadius(DEFAULT_STAR), SCREENS[0]![1]);
    const still = () => expect(r.bodies.get('maris')!.radius).toBeCloseTo(trueRadius(0.98), 5);
    run(r, planets, DEFAULT_STAR, false, 4, undefined, true);
    run(r, planets, DEFAULT_STAR, true, 4, still);
    run(r, planets, DEFAULT_STAR, false, 4, still, true);
  });

  it('cuts only giants down to fit, and says so', () => {
    const planets = initialPlanets();
    for (const type of ['yellow', 'orange', 'red-dwarf', 'white', 'white-dwarf', 'pulsar'] as const)
      for (const size of STAR_INFO[type].size) expect(realStarRadius({ type, size })).toBe(trueStarRadius({ type, size }));
    expect(orbitFact(planets, DEFAULT_STAR, null)).toBe('The star is 285 times as wide as Ember.');
    expect(orbitFact(planets, DEFAULT_STAR, 'maris')).toBe('Solace is 11 times as wide as Maris.');
    expect(orbitFact(planets, createStar('blue-giant'), null)).toBe('The star is too big to fit. It is really 3 times as wide as this.');
    expect(orbitFact(planets, createStar('blue-giant'), 'maris')).toBe('Solace is 11 times as wide as Maris.');
  });
});
