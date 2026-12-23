import { describe, expect, it } from 'vitest';
import { MoonMotion, reachOf } from '../../src/simulation/moons';
import { createOona, createPlanet, moonLook, moonName, moonPosition, restyleMoon } from '../../src/simulation/planetFactory';
import { BREAK_REACH, MAX_BANDS, madeFrom, ringBands, ringColors, ringEdges, ringFill, shatterMoon } from '../../src/simulation/rings';
import { SPECTACLE_SECONDS, WRECK_SECONDS, spread, wrecks, type Wreck } from '../../src/simulation/wreck';
import type { Planet } from '../../src/types/planet';

const oona = (): Planet => ({ ...createOona(1), id: 'oona' });
const DT = 1 / 60;
/** Runs until something breaks, or the time is up. */
const run = (motion: MoonMotion, p: Planet, seconds: number, each?: () => void) => {
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    const broken = motion.advance([p], 40, DT); // the clock is paused; moons still answer to a hand
    if (broken) return { ...broken, after: t };
  }
  return null;
};

describe('rings made from moons', () => {
  it('turns a moon into a band of its own colour', () => {
    const p = shatterMoon(oona(), 1);
    expect(p.moons).toBe(2);
    expect(p.rings).toBe(true);
    expect(ringColors(p)).toEqual([moonLook(oona(), 1).color]);
  });

  it('leaves the other moons looking as they did', () => {
    const before = createPlanet('super-saturn', { moons: 5 });
    const looks = [0, 1, 3, 4].map((i) => moonLook(before, i));
    const after = shatterMoon(before, 2);
    expect([0, 1, 2, 3].map((i) => moonLook(after, i))).toEqual(looks);
  });

  it('keeps the rings a world already had', () => {
    const p = shatterMoon(createPlanet('gas', { rings: true, moons: 1 }), 0);
    expect(ringBands(p).map((b) => b.color === null)).toEqual([true, false]);
    expect(ringFill(ringBands(p))).toBe(1);
  });

  it('mixes the oldest bands once there are too many', () => {
    let p = createPlanet('gas', { rings: false, moons: 10 });
    const total = Array.from({ length: 10 }, (_, i) => moonLook(p, i).size).reduce((a, b) => a + b, 0);
    while (p.moons) p = shatterMoon(p, 0);
    expect(p.ringBands).toHaveLength(MAX_BANDS);
    expect(p.ringBands.every((b) => /^#[0-9a-f]{6}$/.test(b.color!))).toBe(true);
    expect(p.ringBands.reduce((a, b) => a + b.size, 0)).toBeCloseTo(total);
    const edges = ringEdges(p.ringBands);
    expect(edges.at(-1)).toBe(1);
    expect([...edges].sort((a, b) => a - b)).toEqual(edges);
  });

  it('ignores a moon that is not there', () => {
    const p = oona();
    expect(shatterMoon(p, 3)).toBe(p);
    expect(shatterMoon(p, -1)).toBe(p);
  });
});

describe('moons with names', () => {
  const name = (p: Planet, i: number, to: string): Planet => ({ ...p, moonLooks: restyleMoon(p, i, { name: to }) });

  it('go by their place in line until they are given one', () => {
    const p = name(createPlanet('gas', { moons: 3 }), 1, 'Pip');
    expect([0, 1, 2].map((i) => moonName(p, i))).toEqual(['Moon 1', 'Pip', 'Moon 3']);
    expect(moonName(name(p, 1, '  '), 1)).toBe('Moon 2');
    expect(moonLook(p, 1)).toMatchObject(moonLook(createPlanet('gas', { ...p, moonLooks: [] }), 1));
  });

  it('keep them when another moon breaks, and when one is taken away and put back', () => {
    const p = name(name(createPlanet('gas', { moons: 3 }), 1, 'Pip'), 2, 'Coco');
    const after = shatterMoon(p, 0);
    expect([0, 1].map((i) => moonName(after, i))).toEqual(['Pip', 'Coco']);
    const fewer: Planet = { ...p, moons: 2 };
    expect(moonName({ ...fewer, moonLooks: fewer.moonLooks }, 2)).toBe('Coco');
  });

  it('are remembered by the rings they turn into', () => {
    const bare = createPlanet('ice', { moons: 4 });
    expect(madeFrom(bare)).toBe('');
    expect(madeFrom(shatterMoon(bare, 0))).toBe('a moon');
    expect(madeFrom(shatterMoon(shatterMoon(bare, 0), 0))).toBe('2 moons');
    let p = shatterMoon(name(name(bare, 0, 'Pip'), 1, 'Coco'), 0);
    expect(madeFrom(p)).toBe('Pip');
    p = shatterMoon(p, 0);
    expect(madeFrom(p)).toBe('Pip and Coco');
    p = shatterMoon(p, 0);
    expect(madeFrom(p)).toBe('Pip, Coco and another moon');
    expect(madeFrom(shatterMoon(p, 0))).toBe('Pip, Coco and 2 more moons');
  });

  it('are not lost when the oldest bands mix', () => {
    const names = Array.from({ length: 10 }, (_, i) => `M${i}`);
    let p = names.reduce((q, n, i) => name(q, i, n), createPlanet('gas', { rings: false, moons: 10 }));
    while (p.moons) p = shatterMoon(p, 0);
    expect(p.ringBands).toHaveLength(MAX_BANDS);
    expect(madeFrom(p)).toBe(`${names.slice(0, 9).join(', ')} and M9`);
  });
});

describe('moving moons by hand', () => {
  it('keeps a moon on its orbit when left alone', () => {
    const motion = new MoonMotion();
    const p = oona();
    run(motion, p, 1);
    const at = moonPosition(p, 0, 40);
    expect(motion.of('oona')[0]!.x).toBeCloseTo(at.x);
    expect(motion.of('oona')[0]!.z).toBeCloseTo(at.z);
  });

  it('breaks a moon held inside the line, but not at once', () => {
    const motion = new MoonMotion();
    const p = oona();
    run(motion, p, 1);
    expect(motion.hold('oona', 1)).toBe(true);
    motion.moveTo({ x: 1.4, y: 0, z: 0 });
    const broken = run(motion, p, 5)!;
    expect(broken).toMatchObject({ planetId: 'oona', index: 1, look: moonLook(p, 1) });
    expect(broken.after).toBeGreaterThan(1);
    expect(broken.after).toBeLessThan(2.5);
  });

  it('never breaks a moon held outside the line, and lets it go back to its orbit from there', () => {
    const motion = new MoonMotion();
    const p = oona();
    run(motion, p, 1);
    motion.hold('oona', 0);
    motion.moveTo({ x: BREAK_REACH + 0.06, y: 0, z: 0 });
    expect(run(motion, p, 8)).toBeNull();
    expect(motion.of('oona')[0]!.strain).toBeGreaterThan(0.2); // it shows the danger
    motion.release();
    expect(run(motion, p, 6)).toBeNull();
    const moon = motion.of('oona')[0]!;
    expect(reachOf(moon)).toBeCloseTo(reachOf(moonPosition(p, 0, 40)), 2);
    expect(Math.atan2(moon.z, moon.x)).toBeCloseTo(0, 2);
    expect(moon.strain).toBeLessThan(0.01);
  });

  it('carries on round from where it was put, at its usual pace', () => {
    const motion = new MoonMotion();
    const p = oona();
    const angle = () => Math.atan2(motion.of('oona')[1]!.z, motion.of('oona')[1]!.x);
    motion.advance([p], 40, DT);
    motion.hold('oona', 1);
    motion.moveTo({ x: 0, y: 0.2, z: 2.6 });
    run(motion, p, 2);
    motion.release();
    run(motion, p, 4);
    expect(angle()).toBeCloseTo(Math.PI / 2, 2);
    const before = Math.atan2(moonPosition(p, 1, 40).z, moonPosition(p, 1, 40).x);
    const after = Math.atan2(moonPosition(p, 1, 41).z, moonPosition(p, 1, 41).x);
    motion.advance([p], 41, DT);
    expect(angle() - Math.PI / 2).toBeCloseTo(after - before, 2);
  });

  it('never leaves two moons in the same place on one orbit', () => {
    const motion = new MoonMotion();
    const p = { ...oona(), moons: 5 };
    run(motion, p, 1);
    const other = { ...motion.of('oona')[4]! }; // shares the first moon's orbit
    motion.hold('oona', 0);
    motion.moveTo(other);
    run(motion, p, 2);
    motion.release();
    run(motion, p, 4);
    const [a, b] = [motion.of('oona')[0]!, motion.of('oona')[4]!];
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(a.size + b.size);
  });

  it('brings a moon in by itself, unless it is let go', () => {
    const p = oona();
    const falling = new MoonMotion();
    run(falling, p, 1);
    falling.sendIn('oona', 2);
    expect(run(falling, p, 8)).toMatchObject({ index: 2 });

    const saved = new MoonMotion();
    run(saved, p, 1);
    saved.sendIn('oona', 2);
    expect(run(saved, p, 2)).toBeNull();
    saved.release();
    expect(run(saved, p, 8)).toBeNull();
    expect(reachOf(saved.of('oona')[2]!)).toBeCloseTo(Math.hypot(moonPosition(p, 2, 40).x, moonPosition(p, 2, 40).z), 2);
  });

  it('moves the rest without a jump after one breaks', () => {
    const motion = new MoonMotion();
    let p = oona();
    run(motion, p, 1);
    const last = { ...motion.of('oona')[2]! };
    motion.hold('oona', 0);
    motion.moveTo({ x: 1.3, y: 0, z: 0 });
    run(motion, p, 5);
    p = shatterMoon(p, 0);
    motion.remove('oona', 0);
    motion.advance([p], 40, DT);
    const moved = motion.of('oona')[1]!;
    expect(Math.hypot(moved.x - last.x, moved.y - last.y, moved.z - last.z)).toBeLessThan(0.15);
  });

  it('lets go when the moon or its world is taken away', () => {
    const motion = new MoonMotion();
    const p = oona();
    run(motion, p, 1);
    motion.hold('oona', 2);
    motion.advance([{ ...p, moons: 2 }], 40, DT);
    expect(motion.pulling).toBeNull();
    motion.hold('oona', 0);
    motion.advance([], 40, DT);
    expect(motion.pulling).toBeNull();
  });
});

describe('the break', () => {
  it('ends its big moment once, then tidies up', () => {
    wrecks.begin({ planetId: 'oona', at: { x: 1.5, y: 0, z: 0 }, look: { size: 0.2, color: '#ffffff' }, inner: 0, seed: 1 } satisfies Omit<Wreck, 'age'>);
    let ends = 0;
    let t = 0;
    for (; wrecks.current && t < 60; t += DT) ends += Number(wrecks.advance(DT));
    expect(ends).toBe(1);
    expect(t).toBeCloseTo(WRECK_SECONDS, 0);
  });
  it('has closed the circle before the interface returns', () => {
    expect(spread(SPECTACLE_SECONDS)).toBeGreaterThan(7);
  });
});
