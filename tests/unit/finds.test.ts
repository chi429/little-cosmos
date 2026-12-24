import { describe, expect, it } from 'vitest';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { FINDS, countryOf, findAt, hasFinds, likely, marksAt, noteOf, sameCountry, scatter, type Country, type Find } from '../../src/simulation/finds';
import type { Spot } from '../../src/simulation/ground';
import { distanceForTemperature } from '../../src/simulation/habitability';
import { CARDS, ELEMENTS, ELEMENT_CARDS, RAINBOW, STAMPS, colorOf, flashOf } from '../../src/simulation/materials';
import { createPlanet } from '../../src/simulation/planetFactory';
import { begin } from '../../src/simulation/sculpt';
import { stepEnvironment } from '../../src/simulation/terraforming';
import { useUniverse } from '../../src/store/universeStore';
import type { Planet, PlanetType } from '../../src/types/planet';
import { plant } from '../../src/scene/creatures/grass';

const HERE = { x: 0, y: 0, z: 1 };
const none = { crater: 0, volcano: 0, dig: 0 };
const spot = (more: Partial<Spot> = {}): Spot => ({ above: 0.5, icy: false, lift: 0, cloud: 0, ...more });
const at = (celsius: number, more: Partial<Planet> = {}, type: PlanetType = 'rocky') => {
  const p = createPlanet(type, { seed: 5, ...more });
  return { ...p, distance: distanceForTemperature(celsius, p.atmosphere) };
};
const best = (c: Country, s = spot(), marks = none) => {
  const all = likely(c, s, marks);
  return [...FINDS].sort((a, b) => all[b] - all[a])[0];
};
const kindsOn = (p: Planet, ground = () => spot()) => {
  const places = new Float32Array(900 * 4);
  const many = plant(HERE, places);
  return new Set(scatter(countryOf(p), places, many, ground).map((s) => s.kind));
};

describe('what lies on the ground', () => {
  it('comes from what the world is like, for the reasons in the plan', () => {
    expect(best(countryOf(at(20, { atmosphere: 0.1 })))).toBe('bubble-stone');
    expect(best(countryOf(at(260, { atmosphere: 0.1 })))).toBe('night-glass');
    expect(best(countryOf(at(-60, {}, 'ice')), spot({ icy: true }))).toBe('blue-ice');
    expect(best(countryOf(at(18, { water: 0.5 }, 'ocean')), spot({ above: 0.01 }))).toBe('pebble');
    expect(best(countryOf(at(30, { atmosphere: 0.3, land: { kind: 'dunes', height: 1, detail: 1, shuffle: 0 } })))).toBe('singing-sand');
    expect(best(countryOf(at(20, { atmosphere: 0 })))).toBe('sharp-stone');
    expect(best(countryOf(at(20, { land: { kind: 'canyons', height: 1, detail: 1, shuffle: 0 } })))).toBe('layer-stone');
    expect(best(countryOf(createPlanet('dwarf', { distance: 39.5 })))).toBe('nitrogen-frost');
    expect(likely(countryOf(createPlanet('dwarf', { distance: 39.5 })), spot(), none)['dark-rubble']).toBeGreaterThan(0.5);
  });

  it('changes when something lands, erupts, or is dug up', () => {
    const c = countryOf(at(20));
    const marked = (tool: 'crater' | 'volcano' | 'dig') => marksAt({ shaped: [begin(tool, 0.2, HERE)] }, HERE);
    expect(best(c, spot(), marked('crater'))).toBe('iron-stone');
    expect(likely(c, spot(), marked('crater'))['glass-bead']).toBeGreaterThan(1);
    expect(best(c, spot(), marked('volcano'))).toBe('sulphur');
    expect(likely(c, spot(), marked('volcano')).pumice).toBeGreaterThan(1);
    expect(best(c, spot(), marked('dig'))).toBe('layer-stone');
    // Too far away to have been thrown there, and gone once it has been smoothed over.
    expect(marksAt({ shaped: [begin('crater', 0.2, { x: 0, y: 1, z: 0 })] }, HERE)).toEqual(none);
    expect(marksAt({ shaped: [begin('crater', 0.2, HERE), begin('smooth', 0.3, HERE)] }, HERE)).toEqual(none);
  });

  it('is salt where a sea has dried up, and only there', () => {
    const wet = at(20, { water: 0.5, waterTarget: 0 }, 'ocean');
    let p = wet;
    for (let t = 0; t < 400 && p.water > 0; t++) p = stepEnvironment(p, 1);
    expect(p).toMatchObject({ water: 0, flooded: true });
    expect(best(countryOf(p), spot({ above: 0.3 }))).toBe('salt');
    expect(likely(countryOf(at(20)), spot({ above: 0.3 }), none).salt).toBe(0);
    // The water has come back, and the salt is in it again.
    expect(likely(countryOf({ ...p, water: 0.5 }), spot({ above: 0.02 }), none).salt).toBe(0);
  });

  it('is remembered by the world however its sea went', () => {
    const p = at(20, { id: 'sea', water: 0.6, waterTarget: 0.6 }, 'ocean');
    useUniverse.setState({ planets: [p] });
    const now = () => useUniverse.getState().planets[0]!;
    useUniverse.getState().updatePlanet('sea', { water: 0.3 });
    expect(now().flooded).toBeUndefined();
    useUniverse.getState().updatePlanet('sea', { water: 0, waterTarget: 0 });
    expect(now().flooded).toBe(true);
    expect(parseSave(JSON.parse(JSON.stringify(captureSave()))).universe.planets[0]!.flooded).toBe(true);
    const old = JSON.parse(JSON.stringify(captureSave()));
    delete old.universe.planets[0].flooded;
    expect(parseSave(old).universe.planets[0]!.flooded).toBeUndefined();
  });

  it('leaves the sea empty, and the worlds that have nowhere to stand', () => {
    const c = countryOf(at(18, { water: 0.5 }, 'ocean'));
    expect(findAt(c, spot({ above: -0.2 }), none, 0.5)).toBeNull();
    expect(hasFinds({ type: 'gas' })).toBe(false);
    expect(hasFinds({ type: 'crystal' })).toBe(false);
    expect(hasFinds({ type: 'reef' })).toBe(true);
    expect(hasFinds(null)).toBe(false);
  });

  it('is always the same in the same place, and different from one to the next', () => {
    const p = at(20, { atmosphere: 0, land: { kind: 'craters', height: 1, detail: 1, shuffle: 0 } });
    const places = new Float32Array(260 * 4);
    const many = plant(HERE, places);
    const once = scatter(countryOf(p), places, many, () => spot());
    expect(scatter(countryOf(p), places, many, () => spot())).toEqual(once);
    expect(once.length).toBeGreaterThan(60);
    expect(once.length).toBeLessThan(200);
    expect(new Set(once.map(noteOf)).size).toBeGreaterThan(5);
    expect(sameCountry(countryOf(p), countryOf({ ...p, atmosphere: 0.005 }))).toBe(true);
    expect(sameCountry(countryOf(p), countryOf({ ...p, atmosphere: 0.3 }))).toBe(false);
  });

  it('has somewhere to be found, for every kind there is', () => {
    const land = (kind: Planet['land']['kind']) => ({ kind, height: 1, detail: 1, shuffle: 0 });
    const found = new Set<Find>([
      ...kindsOn(at(20)), ...kindsOn(at(260)), ...kindsOn(at(-60, {}, 'ice'), () => spot({ icy: true })), ...kindsOn(at(18, {}, 'ocean'), () => spot({ above: 0.01 })),
      ...kindsOn(at(30, { atmosphere: 0.3, land: land('dunes') })), ...kindsOn(at(20, { atmosphere: 0, land: land('craters') })), ...kindsOn(at(20, { land: land('volcanoes') })),
      ...kindsOn(at(20, { land: land('canyons') })), ...kindsOn({ ...at(20), flooded: true }), ...kindsOn(createPlanet('dwarf', { distance: 39.5 })),
    ]);
    expect([...found].sort()).toEqual([...FINDS].sort());
  });
});

describe('the cards', () => {
  it('each say how sure anybody is, and who says so', () => {
    for (const card of Object.values(CARDS)) {
      expect(STAMPS[card.stamp]).toBeDefined();
      expect(card.stamp).not.toBe('make-believe');
      for (const source of [card.source, ...(card.glow ? [card.glow.source] : [])]) {
        expect(source.name.length).toBeGreaterThan(3);
        expect(source.link).toMatch(/^https:\/\//);
      }
      expect(card.elements.length).toBeGreaterThan(0);
      for (const line of [card.how, card.where, card.close, card.hint]) expect(line.length).toBeLessThan(175);
    }
  });

  it('leave no ingredient that can never be found', () => {
    const used = new Set(Object.values(CARDS).flatMap((c) => c.elements));
    expect([...used].sort()).toEqual([...ELEMENTS].sort());
  });

  it('give every ingredient colours of its own in the rainbow', () => {
    const marks = ELEMENTS.map((e) => ELEMENT_CARDS[e].lines.join());
    expect(new Set(marks).size).toBe(ELEMENTS.length);
    for (const e of ELEMENTS) for (const nm of ELEMENT_CARDS[e].lines) { expect(nm).toBeGreaterThan(RAINBOW[0]); expect(nm).toBeLessThan(RAINBOW[1]); }
    // Sodium burns yellow, and hydrogen's brightest line is red.
    const [r, g, b] = colorOf(589);
    expect(r).toBe(1); expect(g).toBeGreaterThan(0.7); expect(b).toBe(0);
    expect(colorOf(656.3)).toEqual([1, 0, 0]);
    expect(flashOf(['Na'])).toMatch(/^rgb\(255 \d+ 40\)$/);
  });
});
