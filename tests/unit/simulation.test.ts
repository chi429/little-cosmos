import { distanceNote, lightTime } from '../../src/simulation/farAway';
import { describe, expect, it } from 'vitest';
import {
  environmentState, habitabilityScore, habitableZone, isTemperate, surfaceTemperature,
} from '../../src/simulation/habitability';
import {
  advancePhase, auToScene, closestOnOrbit, distanceForPeriod, sceneToAu, orbitOrientation, orbitalPeriod, pointOnOrbit, solveKepler,
} from '../../src/simulation/orbitalPhysics';
import {
  DISTANCE_SCALE, EDGE, NEAR_SCALE, LAND_INFO, LIMITS, MAX_MOONS, MOON_SCALE, SIZE_SCALE, axialTilt, missionScale, compareSize, distanceScale, familiarSizes, radiusKm, sceneRadius, convertPlanet, createNova, createPlanet, findOpenDistance, findOpenPhase,
  initialPlanets, moonLook, moonPosition, restyleMoon, tiltDegrees,
} from '../../src/simulation/planetFactory';
import { MAX_BELTS, beltEdges, clearing, createBelt } from '../../src/simulation/belts';
import { fullReach, innerReach, isWide } from '../../src/simulation/reach';
import { SimulationRuntime } from '../../src/simulation/runtime';
import { canAddWater, canSeedLife, seedLife, stepEnvironment, addWater } from '../../src/simulation/terraforming';
import type { AsteroidBelt, LandKind, Planet } from '../../src/types/planet';
import {
  DEFAULT_STAR, STAR_INFO, WARMTH_LIMITS, WARMTH_SCALE, brightnessFor, createStar, heatStar, isDarkSun, orbitRoom, orbitSize, resizeStar, restStar, starRadius, starWarmth, warmthScale, type Star, type StarType,
} from '../../src/simulation/stars';
import { FOREVER, formatAu, formatDistance, formatSpan } from '../../src/utils/math';
import { seaLevel } from '../../src/scene/planets/seaLevel';

const run = (p: Planet, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) p = stepEnvironment(p, 0.1);
  return p;
};

describe('orbits', () => {
  it('follows P² ∝ a³, so distant worlds are slower', () => {
    expect(orbitalPeriod(4) / orbitalPeriod(1)).toBeCloseTo(8);
    expect(advancePhase(0, 1, { distance: 1, orbitSpeed: 1 })).toBeGreaterThan(
      advancePhase(0, 1, { distance: 3, orbitSpeed: 1 }),
    );
  });
  it('solves Kepler’s equation across the allowed range', () => {
    for (const e of [0, 0.2, 0.6])
      for (let m = -3; m <= 3; m += 0.5) {
        const E = solveKepler(m, e);
        expect(E - e * Math.sin(E)).toBeCloseTo(m, 5);
      }
  });
  it('puts the star at a focus and never inside the star', () => {
    const peri = pointOnOrbit(10, 0.5, 0, 0);
    const apo = pointOnOrbit(10, 0.5, 0, Math.PI);
    expect(peri.x).toBeCloseTo(5);
    expect(apo.x).toBeCloseTo(-15);
    expect(auToScene(0.4) * (1 - 0.6)).toBeGreaterThan(2.2);
  });
  it('holds still when paused but still glides to edited orbits', () => {
    const r = new SimulationRuntime();
    const p = createPlanet('rocky', { distance: 1, eccentricity: 0, phase: 1 });
    r.advance([p], 0, 0.016);
    for (let i = 0; i < 200; i++) r.advance([{ ...p, distance: 2 }], 0, 0.016);
    const b = r.bodies.get(p.id)!;
    expect(b.phase).toBe(1);
    expect(Math.hypot(b.x, b.z)).toBeCloseTo(auToScene(2), 1);
  });
  it('forgets removed worlds', () => {
    const r = new SimulationRuntime();
    r.advance(initialPlanets(), 1, 1);
    r.advance([], 1, 1);
    expect(r.bodies.size).toBe(0);
  });
});

describe('habitability', () => {
  it('cools with distance and warms with air', () => {
    const t = (distance: number, atmosphere: number) => surfaceTemperature({ distance, atmosphere });
    expect(t(0.5, 0)).toBeGreaterThan(t(1, 0));
    expect(t(1, 1)).toBeGreaterThan(t(1, 0));
  });
  it('gives the starting worlds their intended characters', () => {
    const [ember, maris, solace, lumi] = initialPlanets() as [Planet, Planet, Planet, Planet];
    expect(environmentState(ember)).toBe('too-hot');
    expect(environmentState(maris)).toBe('habitable');
    expect(habitabilityScore(maris)).toBeGreaterThan(80);
    expect(habitabilityScore(solace)).toBeLessThan(15);
    expect(environmentState(lumi)).toBe('frozen');
  });
  it('keeps the drawn zone consistent with the temperature rule', () => {
    const { inner, outer } = habitableZone(0.45);
    expect(inner).toBeLessThan(outer);
    const mid = (inner + outer) / 2;
    expect(isTemperate(surfaceTemperature({ distance: mid, atmosphere: 0.45 }))).toBe(true);
    expect(isTemperate(surfaceTemperature({ distance: outer + 0.05, atmosphere: 0.45 }))).toBe(false);
  });
  it('stays within 0–100', () => {
    for (const d of [0.4, 1.2, 4.6, 30])
      for (const type of ['rocky', 'gas', 'bloom'] as const) {
        const s = habitabilityScore(createPlanet(type, { distance: d }));
        expect(s).toBeGreaterThanOrEqual(0);
        expect(s).toBeLessThanOrEqual(100);
      }
  });
});

describe('terraforming', () => {
  const temperate = () => ({ ...createNova(), distance: 1.1 });

  it('refuses water on a scorched world and life on a dry one', () => {
    expect(canAddWater(createNova()).ok).toBe(false);
    expect(addWater(createNova()).waterTarget).toBe(0);
    expect(canSeedLife(temperate()).ok).toBe(false);
  });
  it('fills oceans gradually and thickens the air', () => {
    const start = addWater(temperate());
    const soon = run(start, 2);
    expect(soon.water).toBeGreaterThan(0);
    expect(soon.water).toBeLessThan(0.3);
    const later = run(start, 15);
    expect(later.water).toBeCloseTo(0.6);
    expect(later.atmosphere).toBeGreaterThan(start.atmosphere);
  });
  it('spreads life while conditions hold and loses it when they fail', () => {
    const alive = run(seedLife(run(addWater(temperate()), 15)), 40);
    expect(environmentState(alive)).toBe('thriving');
    const scorched = run({ ...alive, distance: 0.45 }, 45);
    expect(scorched.life).toBe(0);
    expect(scorched.lifeSeeded).toBe(false);
  });
  it('places new ocean and bloom worlds where life survives, however crowded', () => {
    const crowd = initialPlanets();
    for (let i = 0; i < 8; i++) {
      const type = i % 2 ? 'ocean' : 'bloom';
      const p = createPlanet(type, { distance: findOpenDistance(type, crowd) });
      expect(isTemperate(surfaceTemperature(p))).toBe(true);
      crowd.push(p);
    }
  });
  it('returns the same object when nothing changes', () => {
    const p = initialPlanets()[0]!;
    expect(stepEnvironment(p, 0.1)).toBe(p);
  });
});

it('puts a new world well away from a neighbour on a similar orbit', () => {
  const eira = createPlanet('ice', { distance: 1.55, seed: 655, phase: 1 });
  const fresh = createPlanet('aurora', { distance: 1.4, seed: 5000, phase: 0 });
  const at = (p: Planet, phase: number) =>
    pointOnOrbit(auToScene(p.distance), p.eccentricity, orbitOrientation(p.seed), solveKepler(phase, p.eccentricity));
  const a = at(eira, eira.phase);
  const b = at(fresh, findOpenPhase(fresh, [eira]));
  expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(20);
});

it('gives new Aurora worlds a climate they can live in', () => {
  const crowd = [1.02, 1.22, 1.55].map((distance) => createPlanet('rocky', { distance }));
  const t = surfaceTemperature(createPlanet('aurora', { distance: findOpenDistance('aurora', crowd) }));
  expect(t).toBeGreaterThan(0);
  expect(t).toBeLessThan(45);
});

describe('dwarf planets and giants', () => {
  const giants = ['gas', 'hot-jupiter', 'super-saturn', 'ice-giant', 'pearl'] as const;

  it('never lets a giant hold an ocean or life, however mild', () => {
    for (const type of giants) {
      const p = createPlanet(type, { distance: 1.3, atmosphere: 0.45, water: 0.6 });
      expect(isTemperate(surfaceTemperature(p))).toBe(true);
      expect(canAddWater({ ...p, water: 0 }).ok).toBe(false);
      expect(canSeedLife(p).ok).toBe(false);
      expect(habitabilityScore(p)).toBeLessThan(15);
    }
  });
  it('lets a dwarf planet come alive like any solid world', () => {
    const p = run(addWater(createPlanet('dwarf', { distance: 1.1, eccentricity: 0 })), 15);
    expect(environmentState(run(seedLife(p), 40))).toBe('thriving');
  });
  it('keeps hot Jupiters hot and the others cold, even in a busy system', () => {
    const at = (type: Planet['type']) => {
      const p = createPlanet(type, { distance: findOpenDistance(type, initialPlanets()) });
      return environmentState(p);
    };
    expect(at('hot-jupiter')).toBe('too-hot');
    for (const type of ['dwarf', 'super-saturn', 'ice-giant'] as const) expect(at(type)).toBe('too-cold');
  });
  it('gives a converted world the size or rings that define its new type', () => {
    const [ember, , solace] = initialPlanets() as [Planet, Planet, Planet];
    expect(convertPlanet(ember, 'super-saturn').rings).toBe(true);
    expect(convertPlanet(ember, 'hot-jupiter').radius).toBeGreaterThan(1.5);
    const small = convertPlanet(solace, 'dwarf');
    expect(small.radius).toBeLessThan(0.5);
    expect(small).toMatchObject({ id: 'solace', name: 'Solace', moons: 2, distance: solace.distance });
    expect(convertPlanet(solace, 'ocean').radius).toBe(solace.radius);
  });
});

describe('moons', () => {
  it('changes one moon and leaves the others as they were', () => {
    const p = { ...createPlanet('rocky', { seed: 91 }), moons: MAX_MOONS };
    const q = { ...p, moonLooks: restyleMoon(p, 1, { color: '#c68ad0' }) };
    expect(moonLook(q, 1)).toEqual({ size: moonLook(p, 1).size, color: '#c68ad0' });
    expect(moonLook(q, 0)).toEqual(moonLook(p, 0));
    expect(moonLook(q, 2)).toEqual(moonLook(p, 2));
    const r = { ...q, moonLooks: restyleMoon(q, 1, { size: 0.3 }) };
    expect(moonLook(r, 1)).toEqual({ size: 0.3, color: '#c68ad0' });
  });
  it('never lets two moons touch, however many and however large', () => {
    const size = LIMITS.moonSize[1];
    for (const seed of [19, 91, 238, 655, 4242])
      for (const rings of [true, false])
        for (let t = 0; t < 400; t += 3.7) {
          const at = Array.from({ length: MAX_MOONS }, (_, i) => moonPosition({ seed, rings }, i, t));
          for (let i = 0; i < MAX_MOONS; i++)
            for (let j = 0; j < i; j++)
              expect(Math.hypot(at[i]!.x - at[j]!.x, at[i]!.y - at[j]!.y, at[i]!.z - at[j]!.z)).toBeGreaterThan(size * 2);
        }
  });
});

describe('tilt', () => {
  const pole = (p: Planet) => {
    const { lean, roll } = axialTilt(p);
    return { x: -Math.sin(roll), y: Math.cos(roll) * Math.cos(lean), z: Math.cos(roll) * Math.sin(lean) };
  };
  it('leans a world by exactly the angle chosen, from upright to upside down', () => {
    const p = createPlanet('rocky', { seed: 77 });
    for (const tilt of [0, 23, 90, 97, 180]) {
      const { x, y, z } = pole({ ...p, tilt });
      expect((Math.atan2(Math.hypot(x, z), y) * 180) / Math.PI).toBeCloseTo(tilt, 5);
    }
  });
  it('starts from the natural tilt without a jump', () => {
    for (const type of ['rocky', 'gas', 'ice-giant'] as const) {
      const p = createPlanet(type, { seed: 19 });
      const a = pole(p);
      const b = pole({ ...p, tilt: tiltDegrees(p) });
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(1e-6);
    }
    expect(tiltDegrees(createPlanet('ice-giant'))).toBeGreaterThan(70);
  });
});

describe('a wider system', () => {
  it('is drawn to scale, all the way out', () => {
    // Twice as far away is drawn twice as far away.
    for (let d = 2; d <= 1e8; d *= 1.7) expect(auToScene(d * 2) / auToScene(d) / 2).toBeCloseTo(1, 1.7);
    // Our own planets, compared with Earth. Mercury and Venus are nudged out to clear the star.
    for (const [au, off] of [[0.72, 0.09], [1.52, 0.05], [5.2, 0.06], [9.58, 0.06], [30.1, 0.06]] as const)
      expect(Math.abs(auToScene(au) / auToScene(1) / au - 1)).toBeLessThan(off);
    // Nearer in, and out where numbers run out of room, it only keeps everything in order.
    let last = 0;
    for (let d = LIMITS.distance[0]; d <= LIMITS.distance[1]; d *= 1.01) {
      expect(auToScene(d)).toBeGreaterThan(last);
      last = auToScene(d);
    }
  });
  it('keeps worlds as large as Earth and Venus from touching as they pass', () => {
    expect(auToScene(1) - auToScene(0.72)).toBeGreaterThan(1 + 0.95);
  });
  it('can show the crowd near the star without the worlds far beyond it', () => {
    const at = (distance: number) => createPlanet('rocky', { distance, eccentricity: 0 });
    const inner = [0.39, 0.72, 1, 1.52].map(at);
    const ours = [...inner, ...[5.2, 9.58, 19.2, 30.1].map(at)];
    const near = innerReach(ours, DEFAULT_STAR, false);
    expect(near).toBeGreaterThan(auToScene(1.52));
    expect(near).toBeLessThan(auToScene(5.2));
    expect(isWide(fullReach(ours, [], DEFAULT_STAR, false), near)).toBe(true);
    // One world nearly out of the star's reach doesn't change that.
    expect(innerReach([...ours, at(100_000)], DEFAULT_STAR, false)).toBeLessThan(auToScene(31));
    // Nor does having thirty of them, with no gap anywhere.
    const many = Array.from({ length: 30 }, (_, i) => at(0.42 * 1.17 ** i));
    expect(isWide(fullReach(many, [], DEFAULT_STAR, false), innerReach(many, DEFAULT_STAR, false))).toBe(true);
    // There is nothing to choose between in a small system, or an empty one.
    expect(isWide(fullReach(initialPlanets(), [], DEFAULT_STAR, false), innerReach(initialPlanets(), DEFAULT_STAR, false))).toBe(false);
    expect(isWide(fullReach([], [], DEFAULT_STAR, false), innerReach([], DEFAULT_STAR, false))).toBe(false);
  });
  it('knows which part of an orbit is closest', () => {
    for (const e of [0, 0.3, 0.6])
      for (let E = -3; E < 3; E += 0.5) {
        const on = pointOnOrbit(270, e, 1.1, E);
        const near = closestOnOrbit(270, e, 1.1, on);
        expect(Math.hypot(near.x - on.x, near.z - on.z)).toBeLessThan(1e-9);
        expect(near.anomaly).toBeCloseTo(E, 9);
      }
  });
  it('gives giants and dwarfs homes about as far out as the real ones', () => {
    expect(['gas', 'super-saturn', 'ice-giant', 'dwarf'].map((t) => distanceNote(findOpenDistance(t as Planet['type'], [])))).toEqual(
      ['Jupiter', 'Saturn', 'Uranus', 'Pluto'].map((name) => `Where ${name} is in our solar system.`),
    );
    // A second one keeps well clear of the first.
    const first = createPlanet('gas');
    const second = findOpenDistance('gas', [first]);
    expect(Math.max(second / 5.2, 5.2 / second)).toBeGreaterThan(1.2);
  });
  it('can tell how far out any place in the scene is', () => {
    for (const room of [0, 12])
      for (let d = LIMITS.distance[0]; d <= LIMITS.distance[1]; d *= 1.3) expect(sceneToAu(auToScene(d, room), room) / d).toBeCloseTo(1, 5);
    expect(sceneToAu(0)).toBe(0); // inside the star
  });
  it('puts the furthest distances into words', () => {
    expect([0.4, 1, 2.77, 5.2, 30, 45, 120].map(distanceNote)).toEqual([
      'Where Mercury is in our solar system.', 'Where Earth is in our solar system.', 'Between Mars and Jupiter in our solar system.',
      'Where Jupiter is in our solar system.', 'Where Neptune is in our solar system.', 'Further out than Pluto.', '3 times as far out as Pluto.',
    ]);
    expect(distanceNote(250)).toBe('Further than any spacecraft has been. Starlight takes 35 hours to get here.');
    expect(distanceNote(5000)).toBe('Out where comets sleep. Starlight takes 29 days to get here.');
    expect(distanceNote(EDGE)).toBe('The edge of the star’s pull. Starlight takes 1.6 years to get here.');
    expect(distanceNote(268_000)).toBe('About as far as the next star. Starlight takes 4.2 years to get here.');
    expect(distanceNote(1.58e11)).toBe('As far as the next great galaxy, Andromeda. Starlight takes 2.5 million years to get here.');
    expect(distanceNote(1e30)).toMatch(/^Further than anybody could ever see\./);
    expect(distanceNote(FOREVER)).toMatch(/^No end to it\./);
    expect([0.1, 0.03, 0.01].map(distanceNote)).toEqual([
      'Closer in than Mercury. A year here would last 12 days.', 'Far closer in than Mercury. A year here would last 2 days.', 'Far closer in than Mercury. A year here would last 9 hours.',
    ]);
    expect([20_000, 63_241].map(lightTime)).toEqual(['4 months', 'a year']);
  });
  it('gives missions far from a hot star a slider with room for a finger', () => {
    expect([0.35, 1, 3].map(missionScale)).toEqual([null, null, null]);
    for (const warmth of [3.4, 20, 150, 4000, WARMTH_LIMITS[1]]) {
      const scale = missionScale(warmth)!;
      expect(scale.fromStep(scale.steps)).toBeLessThanOrEqual(LIMITS.distance[1]);
      expect(scale.fromStep(0)).toBeLessThan(0.66 * warmth); // where Nova starts
      for (let i = 0; i <= scale.steps; i++) expect(scale.toStep(scale.fromStep(i))).toBe(i);
    }
  });
  it('gives every slider step its own value, from end to end', () => {
    for (const [scale, range] of [[DISTANCE_SCALE, [LIMITS.distance[0], EDGE]], [SIZE_SCALE, LIMITS.radius], [MOON_SCALE, LIMITS.moonSize], [NEAR_SCALE, [0.5, 3.2]]] as const) {
      expect(scale.fromStep(0)).toBe(range[0]);
      expect(scale.fromStep(scale.steps)).toBe(range[1]);
      for (let i = 1; i <= scale.steps; i++) expect(scale.fromStep(i)).toBeGreaterThan(scale.fromStep(i - 1));
    }
    for (const scale of [DISTANCE_SCALE, NEAR_SCALE])
      for (let i = 0; i <= scale.steps; i++) expect(scale.toStep(scale.fromStep(i))).toBe(i);
  });
  it('has a slider with no far end', () => {
    // Let go at the end of it, and there is always more, until there is no end at all.
    let d = 1;
    let times = 0;
    while (d < FOREVER) {
      const scale = distanceScale(d);
      const next = scale.fromStep(scale.steps);
      expect(next).toBeGreaterThan(d);
      for (let i = 1; i <= scale.steps; i++) {
        expect(scale.fromStep(i)).toBeGreaterThan(scale.fromStep(i - 1));
        expect(scale.toStep(scale.fromStep(i))).toBe(i);
      }
      d = next;
      times++;
    }
    expect(times).toBeGreaterThan(10);
    expect(distanceScale(FOREVER).toStep(FOREVER)).toBe(distanceScale(FOREVER).steps);
    // Brought back home, it is as it was to begin with.
    expect(distanceScale(30).fromStep(550)).toBe(EDGE);
    expect(distanceScale(30)).toBe(distanceScale(0.4));
  });
  it('keeps every number sound, however far out a world is', () => {
    for (const distance of [LIMITS.distance[0], 1e5, 1e12, 1e50, FOREVER]) {
      const p = createPlanet('ocean', { distance });
      for (const v of [auToScene(distance), orbitalPeriod(distance), surfaceTemperature(p), surfaceTemperature(p, WARMTH_LIMITS[1]), innerReach([p], DEFAULT_STAR, false)])
        expect(Number.isFinite(v)).toBe(true);
      expect(surfaceTemperature(p)).toBeGreaterThan(-273.15);
      expect(distanceForPeriod(orbitalPeriod(distance)) / distance).toBeCloseTo(1, 6);
    }
    // Fine enough to place a world with, even at the end of everything.
    const end = auToScene(FOREVER);
    expect(end + 0.001 - end).toBeCloseTo(0.001, 3);
  });
  it('never sends a world round too fast to follow', () => {
    expect(orbitalPeriod(LIMITS.distance[0])).toBeGreaterThan(5);
    expect(orbitalPeriod(0.3999)).toBeCloseTo(orbitalPeriod(0.4), 1);
  });
  it('shows distances without needless decimals', () => {
    expect([0.025, 0.1, 1.224, 30.04, 250, 41_283, 1e5].map(formatAu)).toEqual(['0.025', '0.10', '1.22', '30.0', '250', '41,300', '100,000']);
    expect([1.224, 1e5, 268_000, 1.58e11, 6.3241e34, FOREVER].map(formatDistance)).toEqual(['1.22 AU', '100,000 AU', '4.24 light-years', '2.5 million light-years', '10³⁰ light-years', '∞']);
    expect([formatSpan(0.95, 1.47), formatSpan(120_000, 190_000), formatSpan(1e6, 2e6)]).toEqual(['0.95 to 1.47 AU', '120,000 AU to 3 light-years', '15.8 to 31.6 light-years']);
  });
});

describe('stars', () => {
  const all = (Object.keys(STAR_INFO) as StarType[]).flatMap((type) => STAR_INFO[type].size.map((size): Star => ({ type, size })));
  it('leaves everything as it was under a yellow star like ours', () => {
    expect(starWarmth(DEFAULT_STAR)).toBeCloseTo(1);
    expect(starRadius(DEFAULT_STAR)).toBeCloseTo(2.15);
    expect(orbitRoom(DEFAULT_STAR)).toBeCloseTo(0);
    for (const p of initialPlanets()) expect(orbitSize(p, DEFAULT_STAR)).toBeCloseTo(auToScene(p.distance));
  });
  // A black hole has no warm zone at all: see blackHole.test.ts.
  const shining = all.filter((star) => !isDarkSun(star));
  it('gives every star that shines a warm zone the slider can reach', () => {
    for (const star of shining) {
      const { inner, outer } = habitableZone(0.45, starWarmth(star));
      expect(outer).toBeGreaterThan(LIMITS.distance[0] * 1.2);
      expect(inner).toBeLessThan(LIMITS.distance[1] * 0.7);
    }
  });
  it('grows and warms with size, within what is real for its kind', () => {
    for (const type of Object.keys(STAR_INFO) as StarType[]) {
      const [least, , most] = STAR_INFO[type].size;
      const small = resizeStar(createStar(type), least / 10);
      const large = resizeStar(createStar(type), most * 10);
      expect([small.size, large.size]).toEqual([least, most]);
      expect(starRadius(large)).toBeGreaterThanOrEqual(starRadius(small));
      expect(starWarmth(large)).toBeGreaterThanOrEqual(starWarmth(small));
    }
  });
  it('can be heated or cooled to move its warm zone anywhere, and put back', () => {
    const [least, most] = WARMTH_LIMITS;
    const star = createStar('orange');
    expect(starWarmth(heatStar(star, 400))).toBe(400);
    expect([heatStar(star, 0), heatStar(star, FOREVER)].map(starWarmth)).toEqual([least, most]);
    expect(restStar(heatStar(star, 400))).toEqual(star);
    // It stays where it was put when the star changes size.
    expect(starWarmth(resizeStar(heatStar(star, 400), 0.9))).toBe(400);
    // From right beside the star to as far out as any world with a star at all.
    expect(habitableZone(0, least).inner).toBeGreaterThan(0.05);
    expect(habitableZone(0.45, least).outer).toBeLessThan(0.1);
    expect(habitableZone(0.45, most).inner).toBeGreaterThan(1e98);
    expect(habitableZone(0.45, most).outer).toBeLessThan(FOREVER);
    // Its slider follows it all the way.
    for (const warmth of [least, 1, 60_000, 1e9, 1e60, most]) {
      const scale = warmthScale(warmth);
      for (let i = 1; i <= scale.steps; i++) expect(scale.toStep(scale.fromStep(i))).toBe(i);
      expect(scale.fromStep(scale.toStep(warmth)) / warmth).toBeCloseTo(1, 1);
    }
    for (let i = 0; i <= WARMTH_SCALE.steps; i++) expect(WARMTH_SCALE.toStep(WARMTH_SCALE.fromStep(i))).toBe(i);
  });
  it('says how bright a real star would have to be', () => {
    expect(brightnessFor(1e20)).toBe('the light of 10⁴⁰ Suns');
    expect([0.35, 1, 20, 1000, 60_000].map(brightnessFor)).toEqual([
      '12% of our Sun’s light', 'the light of our Sun', 'the light of 400 Suns', 'the light of 1 million Suns', 'the light of 3.6 billion Suns',
    ]);
  });
  it('finds new worlds separate orbits even with the warm zone at the edge', () => {
    for (const warmth of [WARMTH_LIMITS[0], 60_000, WARMTH_LIMITS[1]]) {
      const worlds: Planet[] = [];
      for (const type of ['gas', 'dwarf', 'ice', 'rocky'] as const) worlds.push(createPlanet(type, { distance: findOpenDistance(type, worlds, warmth) }));
      expect(new Set(worlds.map((p) => p.distance)).size).toBe(4);
      for (const p of worlds) {
        expect(p.distance).toBeLessThanOrEqual(LIMITS.distance[1]);
        expect(p.distance).toBeGreaterThan(0.06); // never where the star would pull it apart
      }
    }
  });
  it('never lets a world pass through it, however large or stretched its orbit', () => {
    for (const star of all)
      for (const radius of LIMITS.radius)
        for (const eccentricity of LIMITS.eccentricity) {
          const nearest = orbitSize({ distance: LIMITS.distance[0], eccentricity, radius }, star) * (1 - eccentricity);
          expect(nearest).toBeGreaterThan(starRadius(star) + radius);
        }
  });
  it('places new worlds in the climate that suits them', () => {
    for (const star of shining) {
      const warmth = starWarmth(star);
      const at = (type: Planet['type']) => environmentState(createPlanet(type, { distance: findOpenDistance(type, [], warmth) }), warmth);
      expect(at('ocean')).toBe('habitable');
      expect(at('bloom')).toBe('thriving');
      expect(at('aurora')).toBe('thriving');
      expect(at('dwarf')).toBe('too-cold');
    }
  });
});

describe('real sizes', () => {
  it('knows how big the familiar worlds are', () => {
    for (const type of ['rocky', 'gas'] as const)
      for (const { name, km } of familiarSizes(type)) {
        const r = sceneRadius(km);
        expect(radiusKm(r)).toBeCloseTo(km, -1);
        expect(r).toBeGreaterThan(LIMITS.radius[0]);
        expect(r).toBeLessThan(LIMITS.radius[1]);
        expect(compareSize(km)).toBe(`About as big as ${name}.`);
      }
    expect(compareSize(radiusKm(LIMITS.radius[0]))).toBe('Smaller than Ceres.');
    expect(compareSize(radiusKm(LIMITS.radius[1]))).toBe('2.0 times as wide as Jupiter.');
    expect(compareSize(12000)).toBe('Bigger than Earth, smaller than Neptune.');
  });
});

describe('sea levels', () => {
  it('rise steadily with the water on every kind of land', () => {
    for (const kind of Object.keys(LAND_INFO) as LandKind[]) {
      expect(seaLevel(kind, 0)).toBe(-1);
      let last = -1;
      for (let w = 0.01; w <= 1.0001; w += 0.01) {
        expect(seaLevel(kind, w)).toBeGreaterThan(last);
        last = seaLevel(kind, w);
      }
    }
  });
});

describe('asteroid belts', () => {
  it('finds each new belt a clear stretch among the starting worlds', () => {
    const planets = initialPlanets();
    const belts: AsteroidBelt[] = [];
    for (let i = 0; i < MAX_BELTS; i++) {
      const belt = createBelt(planets, belts);
      const [inner, outer] = beltEdges(belt);
      for (const p of planets) {
        const near = auToScene(p.distance) * (1 - p.eccentricity) - clearing(p, p.radius);
        const far = auToScene(p.distance) * (1 + p.eccentricity) + clearing(p, p.radius);
        expect(outer < near || inner > far).toBe(true);
      }
      for (const b of belts) {
        const [lo, hi] = beltEdges(b);
        expect(outer < lo || inner > hi).toBe(true);
      }
      belts.push(belt);
    }
    expect(new Set(belts.map((b) => b.name)).size).toBe(MAX_BELTS);
  });
});
