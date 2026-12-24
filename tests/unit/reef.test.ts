import { describe, expect, it } from 'vitest';
import { REEF_EDGE, coralHue, garden } from '../../src/shaders/reef';
import type { Animal } from '../../src/simulation/animals';
import { CREATURES, canLay, dwellers, expected, findHome, layEggs, livesOn, placeOf } from '../../src/simulation/creatures';
import type { Ground, Spot } from '../../src/simulation/ground';
import { surfaceTemperature } from '../../src/simulation/habitability';
import { herds } from '../../src/simulation/herds';
import { sortOf, upbringing } from '../../src/simulation/nature';
import { createPlanet } from '../../src/simulation/planetFactory';
import { createStar } from '../../src/simulation/stars';
import type { Nest } from '../../src/types/planet';
import { apart, unit, type Point } from '../../src/utils/sphere';

/** Places all over a world, evenly spread. */
const everywhere = Array.from({ length: 3000 }, (_, i): Point => {
  const y = 1 - (2 * (i + 0.5)) / 3000;
  const r = Math.sqrt(1 - y * y);
  return { x: Math.cos(i * 2.39996) * r, y, z: Math.sin(i * 2.39996) * r };
});
const share = (is: (p: Point) => boolean) => everywhere.filter(is).length / everywhere.length;
/** Islands, with coral in the shallows around them. */
const lagoon: Ground = (p) => {
  const above = Math.sin(p.x * 5.1 + 1) * 0.12 + Math.sin(p.z * 6.3 + p.y * 3) * 0.11 - 0.08;
  return { above, icy: false, lift: 0, cloud: 0, coral: above < 0.004 ? garden(p, 0.5, Math.max(0.011, -above), 1, 91) : 0 };
};

describe('a Reef world', () => {
  const p = createPlanet('reef', { seed: 91 });

  it('arrives as warm as the seas where coral grows', () => {
    expect(surfaceTemperature(p, 1)).toBeGreaterThan(23);
    expect(surfaceTemperature(p, 1)).toBeLessThan(29);
  });

  it('is home to more kinds than any other, just as they are drawn in the field guide', () => {
    const raised = upbringing(p, createStar('yellow'));
    expect(dwellers('reef').map((kind) => sortOf(kind, raised))).toEqual(['lanternhorn', 'starback', 'ribbontail', 'reef-kite']);
    expect(expected(p, 1)).toEqual(dwellers('reef'));
  });

  it('has somewhere for each of them to lay their first egg, away from the coral', () => {
    const nests = layEggs(lagoon, unit({ x: 0.7, y: 0.2, z: 0.6 }), dwellers('reef'));
    expect(nests.map((n) => n.kind)).toEqual(dwellers('reef'));
    for (const n of nests) expect(canLay(n.kind, lagoon(placeOf(n)))).toBe(true);
  });
});

describe('coral', () => {
  it('grows in the shallows, and nowhere else', () => {
    for (const p of everywhere) for (const depth of [-0.05, 0, REEF_EDGE + 0.01, 0.3]) expect(garden(p, 0.6, depth, 1, 238)).toBe(0);
    expect(share((p) => garden(p, 0.5, 0.03, 1, 238) > 0.5)).toBeGreaterThan(0.4);
    // There is always some sand left between the gardens.
    expect(share((p) => garden(p, 0.5, 0.03, 1, 238) < 0.05)).toBeGreaterThan(0.08);
  });

  it('spreads as the rest of life does, and never moves', () => {
    const cover = [0, 0.35, 0.6, 0.8, 1].map((life) => share((p) => garden(p, 0.45, 0.03, life, 238) > 0.5));
    expect(cover[0]).toBe(0);
    for (let i = 1; i < cover.length; i++) expect(cover[i]!).toBeGreaterThanOrEqual(cover[i - 1]!);
    expect(cover[4]!).toBeGreaterThan(cover[2]! + 0.2);
    // Wherever there is some already, there will be more.
    for (const p of everywhere) expect(garden(p, 0.45, 0.03, 0.9, 238)).toBeGreaterThanOrEqual(garden(p, 0.45, 0.03, 0.6, 238));
  });

  it('is a different garden on every world', () => {
    expect(share((p) => Math.abs(garden(p, 0.5, 0.03, 1, 12) - garden(p, 0.5, 0.03, 1, 77)) > 0.5)).toBeGreaterThan(0.15);
  });

  it('comes in every colour there is, though neighbours take after each other', () => {
    const hues = everywhere.map((p) => coralHue(p, 0.5, 238));
    for (const c of hues.flat()) { expect(c).toBeGreaterThanOrEqual(0); expect(c).toBeLessThanOrEqual(1); }
    const most = (c: number) => hues.filter((h) => h[c] === Math.max(...h)).length / hues.length;
    for (const c of [0, 1, 2]) expect(most(c)).toBeGreaterThan(0.05);
    const near = coralHue(unit({ x: 1, y: 0.2, z: 0.3 }), 0.5, 238);
    const nearer = coralHue(unit({ x: 1, y: 0.205, z: 0.3 }), 0.5, 238);
    expect(Math.max(...near.map((c, i) => Math.abs(c - nearer[i]!)))).toBeLessThan(0.25);
  });

  it('is something to swim around, and nobody else minds it', () => {
    const [water, thicket]: Spot[] = [{ above: -0.04, icy: false, lift: 0, cloud: 0, coral: 0 }, { above: -0.04, icy: false, lift: 0, cloud: 0, coral: 0.9 }];
    for (const kind of CREATURES) {
      const swims = kind === 'whale' || kind === 'ray';
      expect([livesOn(kind, water!), livesOn(kind, thicket!)], kind).toEqual(swims ? [true, false] : [livesOn(kind, water!), livesOn(kind, water!)]);
      expect([canLay(kind, water!), canLay(kind, thicket!)], kind).toEqual(swims ? [true, false] : [canLay(kind, water!), canLay(kind, water!)]);
    }
  });

  it('is left alone by whales and rays as they go about', () => {
    const raised = upbringing(createPlanet('reef'), createStar('yellow'));
    let [looks, inside] = [0, 0];
    for (const view of [{ x: 0.7, y: 0.2, z: 0.6 }, { x: -0.7, y: 0.2, z: 0.6 }, { x: 0.1, y: -0.4, z: -0.9 }]) {
      herds.leave();
      const nests = layEggs(lagoon, unit(view), ['whale', 'ray'], [], raised).map((n): Nest => {
        const home = findHome(lagoon, placeOf(n), n.kind);
        return { ...n, stage: 'home', place: [home.x, home.y, home.z] };
      });
      expect(nests).toHaveLength(2);
      const planet = createPlanet('reef', { id: 'here', seed: 91, nests });
      const first = new Map<Animal, Point>();
      const far = new Map<string, number>();
      for (let t = 0; t < 60; t += 1 / 30) {
        herds.visit(planet, lagoon, 1);
        herds.advance(1 / 30, t, planet, 1, null, null, null);
        for (const a of herds.animals) {
          if (!first.has(a)) first.set(a, a.at);
          looks++;
          if (!livesOn(a.kind, lagoon(a.at))) inside++;
          far.set(a.kind, Math.max(far.get(a.kind) ?? 0, apart(a.at, first.get(a)!)));
        }
      }
      // It isn't in their way so much that they stay where they are.
      for (const kind of ['whale', 'ray']) expect(far.get(kind), kind).toBeGreaterThan(0.08);
    }
    herds.leave();
    expect(looks).toBeGreaterThan(40000);
    expect(inside / looks).toBeLessThan(0.03);
  });
});
