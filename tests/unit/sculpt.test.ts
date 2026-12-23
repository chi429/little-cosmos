import { describe, expect, it } from 'vitest';
import { BRUSHES, MAX_PATH, MAX_POINTS, TOOLS, begin, carryOn, isFull, isLong, passes, pointsIn, tip } from '../../src/simulation/sculpt';
import { convertPlanet, createPlanet } from '../../src/simulation/planetFactory';
import type { SculptTool, Stroke } from '../../src/types/planet';

const at = (degrees: number, y = 0) => {
  const a = (degrees * Math.PI) / 180;
  const flat = Math.sqrt(1 - y * y);
  return { x: Math.cos(a) * flat, y, z: Math.sin(a) * flat };
};
const places = ({ path }: Stroke) => Array.from({ length: path.length / 3 }, (_, i) => path.slice(i * 3, i * 3 + 3) as [number, number, number]);
const angle = (a: readonly number[], b: readonly number[]) => Math.acos(Math.min(1, a.reduce((s, v, i) => s + v * b[i]!, 0) / Math.hypot(...a) / Math.hypot(...b)));

describe('shaping land by hand', () => {
  it('starts a stroke where it is touched, however long the direction given', () => {
    const s = begin('mountain', 0.24, { x: 0, y: 3, z: 4 });
    expect(s.path).toEqual([0, 0.6, 0.8]);
    expect(tip(s)).toEqual({ x: 0, y: 0.6, z: 0.8 });
  });

  it('puts places evenly along the way, on the surface, for every tool and size', () => {
    for (const tool of Object.keys(TOOLS) as SculptTool[])
      for (const { size } of BRUSHES) {
        const gap = size * TOOLS[tool].apart;
        let s = begin(tool, size, at(0));
        for (let d = 2; d <= 120; d += 2) s = carryOn(s, at(d));
        const p = places(s);
        expect(p.length).toBeGreaterThan(2);
        for (const v of p) expect(Math.hypot(...v)).toBeCloseTo(1, 2);
        for (let i = 1; i < p.length; i++) expect(Math.abs(angle(p[i - 1]!, p[i]!) - gap)).toBeLessThan(0.004);
      }
  });

  it('gives the same stroke back until the finger has moved far enough', () => {
    const s = begin('dig', 0.24, at(10));
    expect(carryOn(s, at(11))).toBe(s);
    expect(carryOn(s, at(10))).toBe(s);
    const longer = carryOn(s, at(40));
    expect(longer).not.toBe(s);
    expect(s.path).toHaveLength(3); // the first one is left as it was, for undo
  });

  it('fills in a quick flick, even over a pole', () => {
    const s = carryOn(begin('mountain', 0.13, at(0, 0.9)), at(180, 0.9));
    const high = Math.max(...places(s).map(([, y]) => y));
    expect(high).toBeGreaterThan(0.99);
  });

  it('stops at the end of a stroke and at the end of the room there is', () => {
    let s = begin('smooth', BRUSHES[0].size, at(0));
    for (let d = 5; d < 1500; d += 5) s = carryOn(s, at(d));
    expect(places(s)).toHaveLength(MAX_PATH);
    expect(isLong(s)).toBe(true);
    expect(places(carryOn(begin('dig', 0.13, at(0)), at(90), 2))).toHaveLength(3);
    const one = begin('crater', 0.13, at(0));
    expect(isFull([])).toBe(false);
    expect(isFull(Array.from({ length: MAX_POINTS - 1 }, () => one))).toBe(false);
    expect(isFull(Array.from({ length: MAX_POINTS }, () => one))).toBe(true);
  });

  it('sorts strokes into passes in order, without splitting or losing any', () => {
    let long = begin('mountain', 0.13, at(0));
    for (let d = 5; d < 600; d += 5) long = carryOn(long, at(d));
    const strokes = Array.from({ length: 40 }, (_, i) => (i % 5 === 2 ? { ...long } : begin('crater', 0.13, at(i * 9))));
    const groups = passes(strokes, 96);
    expect(groups.flat()).toEqual(strokes);
    for (const g of groups) expect(pointsIn(g)).toBeLessThanOrEqual(96);
    expect(passes([], 96)).toEqual([]);
  });

  it('is kept while a world is a giant, and is there again afterwards', () => {
    const p = createPlanet('rocky');
    const shaped = [begin('volcano', 0.24, at(30))];
    const back = convertPlanet(convertPlanet({ ...p, land: { ...p.land, shaped } }, 'gas'), 'rocky');
    expect(back.land.shaped).toBe(shaped);
  });
});
