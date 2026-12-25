import { describe, expect, it } from 'vitest';
import { insideCard } from '../../src/simulation/insideCards';
import { LAYERS, LESS, MOST_LAYERS, NATURE, TREMOR, WIDE, arrivals, insideOf, layerAt, meet, type Inside } from '../../src/simulation/insides';
import { STAMPS } from '../../src/simulation/materials';
import { LIMITS, TYPE_INFO, createPlanet } from '../../src/simulation/planetFactory';
import type { Planet, PlanetType } from '../../src/types/planet';

const PLANET_TYPES = Object.keys(TYPE_INFO) as PlanetType[];
const world = (type: PlanetType, more: Partial<Planet> = {}) => ({ ...createPlanet(type), ...more }) as Planet;
const ids = (inside: Inside) => inside.layers.map((l) => l.id);
const volcanoes = (p: Planet) => ({ ...p, land: { ...p.land, kind: 'volcanoes' as const } });

/** Every kind of world, as small and as large as they come, dry and drowned, scorched and frozen, with and without volcanoes. */
const every: [Planet, number][] = [];
for (const type of PLANET_TYPES) for (const radius of [LIMITS.radius[0], 0.5, 1, 1.9, LIMITS.radius[1]]) for (const water of [0, 0.02, 0.3, 1]) for (const distance of [0.4, 1, 3, 39]) for (const warmth of [0.6, 1, 1.8]) {
  const p = world(type, { radius, water, distance });
  every.push([p, warmth], [volcanoes(p), warmth]);
}

describe('what is inside', () => {
  it('goes from the outside to the middle without a gap, for every world there can be', () => {
    for (const [p, warmth] of every) {
      const { layers, step, whole } = insideOf(p, warmth);
      const about = `${p.type} ${p.radius} water ${p.water} at ${p.distance}: ${layers.map((l) => `${l.id} ${l.top.toFixed(3)}`).join(', ')}`;
      expect(layers[0]!.top, about).toBe(1);
      expect(layers.length, about).toBeLessThanOrEqual(MOST_LAYERS);
      layers.slice(1).forEach((l, i) => {
        expect(l.top, about).toBeLessThan(layers[i]!.top);
        expect(l.top, about).toBeGreaterThan(0.02);
      });
      expect(new Set(layers.map((l) => l.id)).size, about).toBe(layers.length);
      // The step and the ball in the middle are at the edge of something, never halfway through it.
      for (const edge of [step, whole]) if (edge && p.type !== 'pearl') expect(layers.some((l) => l.top === edge), about).toBe(true);
      if (step) expect(whole, about).toBeLessThan(step);
    }
  });
  it('has iron in a rocky world, and an ocean only where there is water', () => {
    expect(ids(insideOf(world('rocky', { water: 0 })))).toEqual(['crust', 'rock', 'iron', 'heart']);
    expect(ids(insideOf(world('rocky', { water: 0.5, distance: 1 })))[0]).toBe('sea');
  });
  it('has pockets of melted rock under volcanoes, and nowhere else', () => {
    expect(ids(insideOf(volcanoes(world('rocky'))))).toContain('pockets');
    expect(ids(insideOf(world('rocky')))).not.toContain('pockets');
  });
  it('freezes a sea from the top when it is cold', () => {
    const cold = ids(insideOf(world('ocean', { distance: 3.8, water: 0.8 })));
    expect(cold.slice(0, 2)).toEqual(['shell', 'dark-sea']);
    expect(cold).not.toContain('sea');
    expect(ids(insideOf(world('ocean', { distance: 1.1, water: 0.8 })))[0]).toBe('sea');
  });
  it('squeezes the bottom of a deep sea into ice, sooner in a large world', () => {
    const at = (radius: number) => insideOf(world('ocean', { distance: 1.1, water: 1, radius })).layers.find((l) => l.id === 'hot-ice')?.top ?? 0;
    expect(at(1)).toBeGreaterThan(0);
    expect(at(1.6)).toBeGreaterThan(at(1));
    expect(ids(insideOf(world('ocean', { distance: 1.1, water: 0.2 })))).not.toContain('hot-ice');
  });
  it('gives a small world a larger share of set iron, since it cooled sooner', () => {
    const share = (radius: number) => { const { step, whole } = insideOf(world('rocky', { radius, water: 0 })); return whole / step; };
    expect(share(0.4)).toBeGreaterThan(share(1));
    expect(share(1)).toBeGreaterThan(share(2));
  });
  it('has no ground anywhere in a giant, and no edge to the heart of a gas giant', () => {
    for (const type of ['gas', 'super-saturn', 'hot-jupiter'] as const) {
      expect(insideOf(world(type))).toMatchObject({ step: 0, whole: 0 });
      expect(ids(insideOf(world(type))).at(-1)).toBe('blur');
    }
    expect(ids(insideOf(world('hot-jupiter')))).not.toContain('helium');
    expect(ids(insideOf(world('ice-giant')))).toEqual(['cloud', 'gas', 'slush', 'diamonds', 'black-ice', 'stone-heart']);
  });
});

describe('the cards', () => {
  const pairs = new Map<string, [Parameters<typeof insideCard>[0], PlanetType]>();
  for (const [p, warmth] of every) for (const { id } of insideOf(p, warmth).layers) pairs.set(`${id} in ${p.type}`, [id, p.type]);

  it('has something to say about everything anybody can come across, and says where it is from', () => {
    for (const [about, [id, type]] of pairs) {
      const { name, says, stamp, sources } = insideCard(id, type);
      expect(name.length, about).toBeGreaterThan(2);
      expect(says.length, about).toBeLessThan(215);
      expect(STAMPS[stamp], about).toBeDefined();
      expect(sources.length, about).toBeGreaterThan(0);
      for (const s of sources) expect(s.link, about).toMatch(/^https:\/\//);
      expect(`${name}${says}`, about).not.toMatch(/['"]|—/);
    }
  });
  it('comes across every layer there is', () => {
    expect(new Set([...pairs.values()].map(([id]) => id))).toEqual(new Set(LAYERS));
  });
  it('never says that ice is hot in a frozen world', () => {
    expect(insideCard('hot-ice', 'ice').name).not.toMatch(/hot/i);
  });
  it('says plainly that a world of pearl or crystal is made up', () => {
    for (const [id, type] of [['shells', 'pearl'], ['seed', 'pearl'], ['gem', 'crystal']] as const) expect(insideCard(id, type).stamp).toBe('make-believe');
  });
});

describe('a line of sight', () => {
  const rocky = insideOf(world('rocky', { water: 0, distance: 1 }));
  const look = (inside: Inside, y = 0, z = 0, open = 1) => meet(inside, open, 0, { x: 5, y, z }, { x: -1, y: 0, z: 0 });

  it('lands on the ball in the middle, straight through the opening', () => {
    const met = look(rocky)!;
    expect(met.r).toBeCloseTo(rocky.whole, 2);
    expect(met.outside).toBe(false);
    expect(layerAt(rocky, met.r - 0.001).id).toBe('heart');
  });
  it('lands on the outside while the world is shut, and beside the opening', () => {
    for (const z of [-0.2, 0.2]) expect(look(rocky, 0, z, 0)).toMatchObject({ outside: true });
    expect(meet(rocky, 1, 0, { x: -5, y: 0.2, z: 0 }, { x: 1, y: 0, z: 0 })).toMatchObject({ outside: true });
  });
  it('misses when there is nothing there', () => { expect(look(rocky, 1.2)).toBeNull(); });
  it('meets every layer somewhere on the cut, from the ground to the middle', () => {
    for (const type of PLANET_TYPES) {
      const inside = insideOf(world(type));
      const met = new Set<string>();
      for (let z = -0.999; z < 1; z += 0.001) { const m = look(inside, 0.02, z); if (m && !m.outside) met.add(layerAt(inside, m.r - 0.001).id); }
      expect([...met].sort(), type).toEqual([...ids(inside)].sort());
    }
  });
  it('is the same however far the line has been drawn', () => {
    const near = meet(rocky, 1, 0, { x: 2, y: 0.1, z: 0.3 }, { x: -3, y: 0, z: 0 })!;
    const far = meet(rocky, 1, 0, { x: 9, y: 0.1, z: 0.3 }, { x: -0.2, y: 0, z: 0 })!;
    expect(near.x).toBeCloseTo(far.x, 1);
  });
  it('opens what is inside less far, so that it stands out', () => { expect(LESS).toBeLessThan(WIDE); });
});

describe('a tremor', () => {
  it('reaches each layer after the one above it, and the middle in a few seconds', () => {
    for (const [p, warmth] of every) {
      const when = arrivals(insideOf(p, warmth));
      expect(when[0]).toBe(0);
      when.slice(1).forEach((t, i) => expect(t).toBeGreaterThan(when[i]!));
      expect(when.at(-1)!).toBeLessThan(TREMOR * 1.5);
    }
  });
  it('knows which layers are liquid, as half of it cannot cross those', () => {
    const wet = LAYERS.filter((id) => NATURE[id].wet);
    expect(wet).toEqual(expect.arrayContaining(['sea', 'dark-sea', 'iron', 'slush', 'metal']));
    for (const id of ['rock', 'heart', 'shell', 'hot-ice', 'cold-iron', 'black-ice'] as const) expect(wet).not.toContain(id);
  });
});
