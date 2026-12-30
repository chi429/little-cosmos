import { describe, expect, it } from 'vitest';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { LIKE_SEEDS, cloudSeed, greatStorm } from '../../src/simulation/clouds';
import { GIANTS_WE_KNOW, GIANT_LIKES, giantLike, takeAfterGiant } from '../../src/simulation/giants';
import { TYPE_INFO, convertPlanet, createPlanet, isGiant } from '../../src/simulation/planetFactory';
import { lookFrom, radiusSeenFrom, realStarRadius, skyFact } from '../../src/simulation/sizes';
import { auroraGlow, cloudCover, fieldOf, fieldWord, skyNote, tidySky } from '../../src/simulation/skies';
import type { Planet, PlanetType } from '../../src/types/planet';

const TYPES = Object.keys(TYPE_INFO) as PlanetType[];
const SUN = { type: 'yellow', size: 1 } as const;
const degrees = (radius: number) => (2 * Math.atan(radius) * 180) / Math.PI;
const load = (patch: object) => {
  const s = captureSave();
  const p = { ...s.universe.planets[0]!, ...patch };
  return parseSave(JSON.parse(JSON.stringify({ ...s, universe: { ...s.universe, planets: [p] } }))).universe.planets[0]!;
};

describe('a star seen from a world at its real size', () => {
  it('is half a degree wide from Earth, and smaller from further out', () => {
    expect(degrees(lookFrom(SUN, 1))).toBeCloseTo(0.533, 2);
    expect(lookFrom(SUN, 1) / lookFrom(SUN, 5.2)).toBeCloseTo(5.2, 5);
  });
  it('looks the same however far off the picture has it, and is never drawn larger than it is', () => {
    for (const away of [5, 33, 200]) expect(radiusSeenFrom(SUN, 1, away) / away).toBeCloseTo(lookFrom(SUN, 1), 8);
    expect(radiusSeenFrom(SUN, 0.0001, 1e6)).toBe(realStarRadius(SUN));
  });
  it('is put into words', () => {
    expect(skyFact('Earth', SUN, 1)).toBe('From Earth, the star looks as wide as our Sun does from Earth.');
    expect(skyFact('Ember', SUN, 0.1)).toContain('10 times as wide');
    expect(skyFact('Jove', SUN, 5.2)).toContain('5.2 times narrower');
    expect(skyFact('Far', SUN, 100)).toContain('like a very bright dot');
  });
});

describe('giants like real ones', () => {
  it.each(GIANT_LIKES)('takes after %s and is still itself', (like) => {
    const from = createPlanet('gas', { seed: 5, name: 'Jove', moons: 2 });
    const p: Planet = { ...from, ...takeAfterGiant(from, like) };
    expect(giantLike(p)).toBe(like);
    expect(p).toMatchObject({ id: from.id, name: 'Jove', radius: from.radius, distance: from.distance, moons: 2, seed: 5 });
    expect(cloudSeed(p)).toBe(LIKE_SEEDS[like]);
    const back = load(p);
    expect(giantLike(back)).toBe(like);
    expect(back.sky).toEqual(p.sky);
    expect(giantLike({ ...p, clouds: { ...p.clouds!, stripes: 2.2 } })).toBeNull();
    expect(giantLike({ ...p, color: '#ffffff' })).toBeNull();
  });
  it('is not taken in by a likeness nobody has heard of', () => {
    expect(load({ type: 'gas', clouds: { ...GIANTS_WE_KNOW.jupiter.clouds, shuffle: 0, like: 'constructor' } }).clouds?.like).toBeUndefined();
  });
  it('knows where the great storm is, wherever its map begins', () => {
    for (const seed of Object.values(LIKE_SEEDS)) expect(Math.abs(greatStorm(seed))).toBeLessThanOrEqual(Math.PI);
    expect(greatStorm(LIKE_SEEDS.jupiter)).toBeCloseTo(2.4287, 3);
  });
});

describe('the sky of a world', () => {
  it.each(TYPES)('of type %s can have clouds, auroras and a field', (type) => {
    const p = createPlanet(type, { seed: 3, atmosphere: 0.6 });
    const full = { ...p, sky: { clouds: 1, aurora: 1, field: 1 } };
    expect(cloudCover(full)).toBeCloseTo(1.5);
    expect(auroraGlow(full)).toBeCloseTo(1);
    expect(cloudCover({ ...full, sky: { ...full.sky, clouds: 0 } })).toBe(0);
    expect(skyNote(full)).toContain(isGiant(type) ? 'pink and violet' : 'green');
  });
  it('needs air for its clouds and auroras, and a field for its auroras', () => {
    const p = { ...createPlanet('rocky'), atmosphere: 0, sky: { clouds: 1, aurora: 1, field: 1 } };
    expect(cloudCover(p)).toBe(0);
    expect(auroraGlow(p)).toBe(0);
    expect(auroraGlow({ ...p, atmosphere: 0.6, sky: { ...p.sky, field: 0 } })).toBe(0);
  });
  it('has the field real worlds have', () => {
    const earth = createPlanet('ocean');
    expect(fieldWord(fieldOf(earth))).toBe('Like Earth’s');
    expect(fieldWord(fieldOf(createPlanet('gas')))).toBe('Like Jupiter’s');
    expect(fieldOf({ ...earth, land: { ...earth.land, like: 'mars' } })).toBe(0);
  });
  it('is kept in a save, and repaired when damaged', () => {
    expect(load({ sky: { clouds: 0, aurora: 1, lines: true } }).sky).toEqual({ clouds: 0, aurora: 1, lines: true });
    expect(load({ sky: { clouds: 99, field: -3 } }).sky).toEqual({ clouds: 1, field: 0 });
    for (const junk of [undefined, null, 7, 'cheese', [], {}, { clouds: 'many' }, { lines: 'yes' }]) expect('sky' in load({ sky: junk })).toBe(false);
    expect(tidySky({})).toBeUndefined();
  });
  it('goes back to what is natural when a world becomes another type', () => {
    const p = { ...createPlanet('ocean'), sky: { clouds: 1, field: 0, lines: true } };
    expect({ ...p, ...convertPlanet(p, 'ice') }.sky).toEqual({ lines: true });
  });
});
