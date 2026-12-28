import { describe, expect, it } from 'vitest';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { NATURAL_CLOUDS, cloudSeed, cloudsOf, contrastWord, nextShuffle, stormCount, stormsWord, stripesWord, swirlWord, tidyClouds } from '../../src/simulation/clouds';
import { HAZE_FROM, hazeCold, hazeHeat, hazeNote, hazeOf } from '../../src/simulation/haze';
import { surfaceTemperature } from '../../src/simulation/habitability';
import { LIMITS, MAX_SHUFFLES, TYPE_INFO, createPlanet } from '../../src/simulation/planetFactory';
import { AIR_TARGET } from '../../src/simulation/terraforming';
import type { PlanetType } from '../../src/types/planet';

const TYPES = Object.keys(TYPE_INFO) as PlanetType[];

describe('the clouds of a giant', () => {
  it('are as they formed until somebody arranges them', () => {
    const giant = createPlanet('gas');
    expect(giant.clouds).toBeUndefined();
    expect(cloudsOf(giant)).toEqual(NATURAL_CLOUDS);
    // Laid out by its own seed, so that no world from before looks any different.
    expect(cloudSeed(giant)).toBe(giant.seed);
    expect(tidyClouds({ ...NATURAL_CLOUDS })).toBeUndefined();
    expect(tidyClouds({ ...NATURAL_CLOUDS, belts: '#7c4a30' })).toEqual({ ...NATURAL_CLOUDS, belts: '#7c4a30' });
    expect(tidyClouds({ ...NATURAL_CLOUDS, storms: 0 })).toEqual({ ...NATURAL_CLOUDS, storms: 0 });
  });

  it('are laid out differently by every shuffle', () => {
    const giant = createPlanet('gas', { seed: 19 });
    for (const shuffle of [0, 1, 500, MAX_SHUFFLES]) {
      const next = nextShuffle(shuffle);
      expect(next).not.toBe(shuffle);
      expect(next).toBeGreaterThanOrEqual(0);
      expect(next).toBeLessThanOrEqual(MAX_SHUFFLES);
      expect(Number.isInteger(next)).toBe(true);
      expect(cloudSeed({ ...giant, clouds: { ...NATURAL_CLOUDS, shuffle: next } })).not.toBe(cloudSeed({ ...giant, clouds: { ...NATURAL_CLOUDS, shuffle } }));
    }
  });

  it('are put into words a child can read', () => {
    expect([0.4, 1, 2.5].map(stripesWord)).toEqual(['Few', 'Some', 'Many']);
    expect([0, 0.4, 1, 2].map(contrastWord)).toEqual(['None', 'Faint', 'Clear', 'Bold']);
    expect([0, 0.4, 1, 2].map(swirlWord)).toEqual(['Smooth', 'Gentle', 'Windy', 'Wild']);
    expect([0, 0.1, 0.5, 1, 2].map(stormsWord)).toEqual(['None', 'One', 'A few', 'Several', 'Many']);
    expect([0, 0.1, 1, 2].map(stormCount)).toEqual([0, 1, 9, 18]);
  });

  it('are kept in a save, left out of it when natural, and repaired when damaged', () => {
    const s = captureSave();
    const load = (clouds: unknown) => {
      const p = { ...s.universe.planets[0]!, type: 'gas', clouds };
      return parseSave(JSON.parse(JSON.stringify({ ...s, universe: { ...s.universe, planets: [p] } }))).universe.planets[0]!;
    };
    const own = { stripes: 2.1, contrast: 1.6, swirl: 0.2, storms: 0.1, shuffle: 77, belts: '#7c4a30', spots: '#c4502c' };
    expect(load(own).clouds).toEqual(own);
    // A save from before there was anything to arrange has none, and neither does one where nothing was changed.
    expect('clouds' in load(undefined)).toBe(false);
    expect('clouds' in load({ ...NATURAL_CLOUDS })).toBe(false);
    for (const junk of ['cheese', null, 7, [], { stripes: 'many' }, { belts: 'red' }, { constructor: 1 }]) expect('clouds' in load(junk)).toBe(false);
    expect(load({ stripes: 99, contrast: -4, swirl: 99, storms: 99, shuffle: 7.6, belts: 'javascript:alert(1)', spots: '#FFF' }).clouds)
      .toMatchObject({ stripes: 2.5, contrast: 0, swirl: 2, storms: 2, shuffle: 8 });
    expect(load({ stripes: 99, belts: 'javascript:alert(1)' }).clouds).not.toHaveProperty('belts');
    expect(load({ shuffle: 1e9 }).clouds).toMatchObject({ shuffle: MAX_SHUFFLES });
  });
});

describe('air thick enough to hide the ground', () => {
  it('is on no world until somebody thickens it by hand', () => {
    expect(HAZE_FROM).toBe(AIR_TARGET);
    for (const type of TYPES) {
      const p = createPlanet(type);
      expect(hazeOf(p), type).toBe(0);
      expect(hazeNote(p), type).toBeNull();
      // Thickened as far as "Thicken air" takes it, there is still none.
      expect(hazeOf({ type, atmosphere: AIR_TARGET }), type).toBe(0);
    }
  });

  it('comes on smoothly over the last tenth of the slider, and never on a crystal', () => {
    const [, most] = LIMITS.atmosphere;
    expect(most).toBe(1);
    expect(hazeOf({ type: 'rocky', atmosphere: most })).toBe(1);
    expect(hazeOf({ type: 'gas', atmosphere: most })).toBe(1);
    expect(hazeOf({ type: 'crystal', atmosphere: most })).toBe(0);
    const steps = [0.9, 0.92, 0.95, 0.98, 1].map((atmosphere) => hazeOf({ type: 'ocean', atmosphere }));
    expect(steps[2]).toBeCloseTo(0.5);
    for (let i = 1; i < steps.length; i++) expect(steps[i]!).toBeGreaterThan(steps[i - 1]!);
  });

  it('is cream where it is hot, orange where it is cold, and says which real world it is like', () => {
    const venus = createPlanet('rocky', { distance: 0.72, atmosphere: 1 });
    const titan = createPlanet('ice', { distance: 9.58, atmosphere: 1 });
    const mild = createPlanet('ocean', { distance: 1.1, atmosphere: 0.95 });
    expect(hazeHeat(surfaceTemperature(venus))).toBeGreaterThan(0.5);
    expect(hazeCold(surfaceTemperature(titan))).toBe(1);
    expect(hazeHeat(surfaceTemperature(mild)) + hazeCold(surfaceTemperature(mild))).toBe(0);
    expect(hazeNote(venus)).toBe('Air this thick hides the ground, as it does on Venus.');
    expect(hazeNote(titan)).toBe('Air this thick hides the ground, as it does on Titan, a moon of Saturn.');
    expect(hazeNote(mild)).toBe('Air this thick hides the ground, as it does on Venus and on Titan.');
    expect(hazeNote(createPlanet('gas', { atmosphere: 1 }))).toBe('Haze this deep hides its stripes. Saturn’s are faint for the same reason.');
    // Under a hotter star the same world is hotter, and its haze with it.
    expect(hazeNote({ ...mild, distance: 1.6 }, 3)).toContain('on Venus.');
  });
});
