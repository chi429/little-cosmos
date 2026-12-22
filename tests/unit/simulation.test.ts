import { describe, expect, it } from 'vitest';
import {
  environmentState, habitabilityScore, habitableZone, isTemperate, surfaceTemperature,
} from '../../src/simulation/habitability';
import {
  advancePhase, auToScene, orbitOrientation, orbitalPeriod, pointOnOrbit, solveKepler,
} from '../../src/simulation/orbitalPhysics';
import {
  MAX_MOONS, convertPlanet, createNova, createPlanet, findOpenDistance, findOpenPhase, initialPlanets, moonLook,
  restyleMoon,
} from '../../src/simulation/planetFactory';
import { SimulationRuntime } from '../../src/simulation/runtime';
import { canAddWater, canSeedLife, seedLife, stepEnvironment, addWater } from '../../src/simulation/terraforming';
import type { Planet } from '../../src/types/planet';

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
    for (const d of [0.4, 1.2, 4.6])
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
  const giants = ['gas', 'hot-jupiter', 'super-saturn', 'ice-giant'] as const;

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
});
