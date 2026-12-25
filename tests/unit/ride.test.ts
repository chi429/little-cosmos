import { beforeEach, describe, expect, it } from 'vitest';
import { RIDE_CARDS } from '../../src/simulation/insideCards';
import { insideOf } from '../../src/simulation/insides';
import { LIMITS, TYPE_INFO, createPlanet, radiusKm } from '../../src/simulation/planetFactory';
import { GLOW, legAt, placeOf, pullAt, recordOf, recordShare, ride, riding, shareAt, useRide, wayDown } from '../../src/simulation/ride';
import type { Planet, PlanetType } from '../../src/types/planet';

const PLANET_TYPES = Object.keys(TYPE_INFO) as PlanetType[];
const into = (type: PlanetType) => { const p = createPlanet(type); return { p, inside: insideOf(p, 1) }; };
const go = (seconds: number, step = 1 / 60) => { for (let t = 0; t < seconds; t += step) ride.advance(step); };

it.each(PLANET_TYPES)('there is a way down through every kind of %s, however small or drowned', (type) => {
  for (const radius of LIMITS.radius) for (const water of [0, 0.3, 1]) for (const kind of ['natural', 'volcanoes'] as const) {
    const base = createPlanet(type);
    const p: Planet = { ...base, radius, water, land: { ...base.land, kind } };
    const inside = insideOf(p, 1);
    const way = wayDown(inside);
    expect(way.long).toBeLessThan(90);
    // In the very smallest it is a good part of the way, but never all of it.
    expect(recordShare(p)).toBeGreaterThan(0);
    expect(recordShare(p)).toBeLessThan(1);
    for (let share = 0; share <= 1; share += 0.05) expect(pullAt(inside, share)).toBeLessThan(2.5);
    way.legs.forEach(({ id }, i) => { if (i) expect(GLOW[id][0], way.legs.map((l) => l.id).join()).toBeGreaterThanOrEqual(GLOW[way.legs[i - 1]!.id][0]); });
  }
});

describe.each(PLANET_TYPES)('the way down through %s', (type) => {
  const { p, inside } = into(type);
  const way = wayDown(inside);

  it('goes through every layer once, from the outside to the middle', () => {
    expect(way.legs.map((l) => l.id)).toEqual(inside.layers.map((l) => l.id));
    expect(shareAt(way, 0)).toBe(1);
    expect(shareAt(way, way.long)).toBeCloseTo(0, 9);
    let was = 1;
    for (let at = 0; at <= way.long; at += 0.25) { const now = shareAt(way, at); expect(now).toBeLessThanOrEqual(was); was = now; }
  });
  it('gives even the thinnest layer time to be looked at, and is over within a minute and a half', () => {
    for (const { long } of way.legs) expect(long).toBeGreaterThan(4);
    expect(way.long).toBeLessThan(90);
  });
  it('can be read both ways', () => {
    for (const share of [0.999, 0.9, 0.6, 0.31, 0.05]) expect(shareAt(way, placeOf(way, share))).toBeCloseTo(share, 6);
  });
  it('pulls as usual on top, and not at all in the middle', () => {
    expect(pullAt(inside, 1)).toBeCloseTo(1, 6);
    expect(pullAt(inside, 0)).toBe(0);
    expect(pullAt(inside, 0.01)).toBeLessThan(0.2);
    // Nowhere does it pull so hard that it could not be true.
    for (let share = 0.02; share <= 1; share += 0.02) { const pull = pullAt(inside, share); expect(pull).toBeGreaterThan(0); expect(pull).toBeLessThan(2.5); }
  });
  it('gets no colder on the way down', () => {
    way.legs.forEach(({ id }, i) => { expect(GLOW[id][1]).toBeGreaterThanOrEqual(GLOW[id][0]); if (i) expect(GLOW[id][0]).toBeGreaterThanOrEqual(GLOW[way.legs[i - 1]!.id][0]); });
  });
  it('has hardly begun where people have had to stop', () => {
    const km = (1 - recordShare(p)) * radiusKm(p.radius);
    expect(km).toBeCloseTo(recordOf(type) === 'dug' ? 12.262 : 180, 3);
    expect(recordShare(p)).toBeGreaterThan(0.98);
    expect(recordShare(p)).toBeLessThan(1);
  });
});

it('only pulls with what is further in', () => {
  // The same stuff all the way through pulls half as hard half way down.
  const { inside } = into('crystal');
  expect(pullAt({ ...inside, layers: [{ ...inside.layers[0]!, id: 'gem', top: 1 }] }, 0.5)).toBeCloseTo(0.5, 6);
  // Earth has so much iron in the middle that its pull hardly changes for the first half of the way.
  const rocky = into('rocky').inside;
  for (const share of [0.95, 0.8, 0.65]) { expect(pullAt(rocky, share)).toBeGreaterThan(0.9); expect(pullAt(rocky, share)).toBeLessThan(1.15); }
});

describe('the ship', () => {
  const { p, inside } = into('rocky');
  beforeEach(() => { ride.stop(); ride.start(p, inside); });

  it('waits at the top until somebody sets off', () => {
    go(2);
    expect(ride.at).toBe(0);
    expect(useRide.getState()).toMatchObject({ id: p.id, layer: inside.layers[0]!.id, middle: false, past: false });
  });
  it('goes for as long as it is held, and stops gently', () => {
    ride.hold(1);
    go(3);
    const at = ride.at;
    expect(at).toBeGreaterThan(2);
    ride.hold(0);
    ride.advance(1 / 60);
    expect(ride.speed).toBeGreaterThan(0.5);
    go(3);
    expect(ride.speed).toBe(0);
    expect(ride.at - at).toBeLessThan(0.6);
  });
  it('goes on a little by itself after a tap, down or up', () => {
    ride.nudge(1);
    go(4);
    const at = ride.at;
    expect(at).toBeGreaterThan(0.4);
    expect(ride.speed).toBe(0);
    ride.nudge(-1);
    go(4);
    expect(ride.at).toBeLessThan(at);
  });
  it('gets all the way to the middle, stays there, and comes back up', () => {
    const met = new Set([useRide.getState().layer]);
    const off = useRide.subscribe((s) => met.add(s.layer));
    ride.hold(1);
    go(ride.way.long + 8);
    off();
    expect([...met]).toEqual(inside.layers.map((l) => l.id));
    expect(useRide.getState()).toMatchObject({ middle: true, past: true });
    expect(ride.at).toBeLessThanOrEqual(ride.way.long);
    expect(ride.pull).toBeLessThan(0.02);
    ride.hold(-1);
    go(ride.way.long + 8);
    expect(ride.at).toBeCloseTo(0, 1);
    // Nobody has been anywhere less deep for having come back.
    expect(useRide.getState()).toMatchObject({ middle: false, past: true });
  });
  it('comes to rest in the same place however quick the computer is', () => {
    const rest = [1 / 120, 1 / 60, 1 / 25].map((step) => { ride.stop(); ride.start(p, inside); ride.hold(1); go(4, step); ride.hold(0); go(3, step); return ride.at; });
    for (const at of rest) expect(Math.abs(at - rest[0]!)).toBeLessThan(0.15);
  });
  it('goes from layer to layer in the dark, for whoever would rather not see it all rush by', () => {
    const met: unknown[] = [];
    for (let i = 0; i < inside.layers.length; i++) {
      ride.hop(1);
      go(0.2);
      const { at } = ride;
      expect(ride.dim).toBeGreaterThan(0.3);
      ride.hop(1); // once is enough
      go(1.2);
      expect(ride.at).toBeGreaterThan(at);
      expect(ride.dim).toBe(0);
      met.push(useRide.getState().layer);
    }
    expect(met).toEqual(inside.layers.map((l) => l.id));
    ride.hop(1);
    go(1.2);
    expect(useRide.getState().middle).toBe(true);
    ride.hop(1);
    go(1.2);
    expect(ride.at).toBe(ride.way.long);
    ride.hop(-1);
    go(1.2);
    expect(useRide.getState()).toMatchObject({ middle: false, layer: inside.layers.at(-1)!.id });
  });
  it('lets nobody look over backwards', () => {
    ride.look(9, 9);
    expect(ride.up).toBeLessThan(Math.PI / 2);
    ride.look(0, -9);
    expect(ride.up).toBeGreaterThan(-Math.PI / 2);
  });
  it('no longer listens on its way out, and starts afresh the next time', () => {
    ride.hold(1);
    go(5);
    ride.leave();
    expect(riding()).toBe(false);
    expect(useRide.getState().id).toBe(p.id);
    const { at } = ride;
    go(3);
    expect(ride.at - at).toBeLessThan(0.6);
    ride.stop();
    expect(useRide.getState().id).toBeNull();
    ride.start(p, inside);
    expect(ride).toMatchObject({ at: 0, speed: 0, show: 0, dim: 0 });
    expect(useRide.getState().past).toBe(false);
  });
});

it('says where it has its stories from, and what is made up', () => {
  for (const [id, { name, says, stamp, sources }] of Object.entries(RIDE_CARDS)) {
    expect(name.length).toBeLessThan(52);
    expect(says.length).toBeLessThan(290);
    expect(`${name}${says}`).not.toMatch(/['"—]/);
    if (id === 'ship') expect(stamp).toBe('make-believe');
    else { expect(sources.length).toBeGreaterThan(0); for (const { link } of sources) expect(link).toMatch(/^https:\/\//); }
  }
});

it('knows what is under way through every layer', () => {
  const way = wayDown(into('gas').inside);
  way.legs.forEach(({ from, long }, i) => { expect(legAt(way, from + long / 2)).toBe(i); });
});
