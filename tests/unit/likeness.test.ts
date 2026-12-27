import { describe, expect, it } from 'vitest';
import { captureSave } from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { drawChart } from '../../src/scene/planets/chart';
import { seaLevel } from '../../src/scene/planets/seaLevel';
import { LIKENESSES, REAL, placeOn, takeAfter } from '../../src/simulation/likeness';
import { LIMITS, createPlanet } from '../../src/simulation/planetFactory';
import { useUniverse } from '../../src/store/universeStore';
import type { Stroke } from '../../src/types/planet';

const chart = drawChart();
/** What the chart of the Earth has at a place, 0–1: land, mountains, desert. */
const at = (lat: number, east: number) => {
  const x = Math.floor((((east + 180) % 360) / 360) * 1024) % 1024;
  const rows = [Math.floor(((90 - lat) / 180) * 512), Math.floor(((90 + lat) / 180) * 512)];
  return rows.map((y) => [0, 1, 2].map((c) => chart[(Math.min(511, y) * 1024 + x) * 4 + c]! / 255));
};

describe('land like that of a real world', () => {
  it('has places that fit on it, and a sea that rises steadily', () => {
    expect(LIKENESSES).toHaveLength(9);
    for (const like of LIKENESSES) {
      const { marks, rifts = [], height, water, color, blurb } = REAL[like];
      expect(marks.length).toBeLessThanOrEqual(44);
      expect(rifts.length).toBeLessThanOrEqual(8);
      for (const [, lat, east, reach] of marks) {
        expect(Math.abs(lat)).toBeLessThanOrEqual(90);
        expect(Math.abs(east)).toBeLessThanOrEqual(180);
        expect(reach).toBeGreaterThan(0);
      }
      expect(height).toBeLessThanOrEqual(LIMITS.landHeight[1]);
      expect(water).toBeLessThanOrEqual(1);
      expect(color).toMatch(/^#[0-9a-f]{6}$/);
      expect(blurb.length).toBeLessThan(120);
      let last = seaLevel(like, 0);
      expect(last).toBe(-1);
      for (let w = 0.01; w <= 1.0001; w += 0.01) {
        expect(seaLevel(like, w)).toBeGreaterThan(last);
        last = seaLevel(like, w);
      }
    }
  });

  it('puts Earth’s sea right on its shores', () => {
    expect(REAL.earth.water).toBeCloseTo(0.71, 2);
    expect(seaLevel('earth', REAL.earth.water)).toBeCloseTo(0.5, 1);
  });

  it('knows where the continents are', () => {
    const near = (lat: number, east: number) => at(lat, east).map(([land]) => land!);
    // Whichever way up the chart is kept, it is the same way up everywhere.
    const way = near(40, -100)[0]! > 0.5 && near(-40, -100)[0]! < 0.5 ? 0 : 1;
    for (const [lat, east] of [[40, -100], [-10, -55], [50, 20], [0, 25], [25, 45], [60, 100], [-25, 135], [35, 105], [72, -40], [-80, 0]] as const) expect(near(lat, east)[way], `land at ${lat}, ${east}`).toBeGreaterThan(0.5);
    for (const [lat, east] of [[0, -150], [30, -45], [-20, 80], [-50, -120], [0, -25], [40, 170]] as const) expect(near(lat, east)[way], `sea at ${lat}, ${east}`).toBeLessThan(0.5);
    let land = 0;
    let all = 0;
    for (let y = 0; y < 512; y++) for (let x = 0; x < 1024; x += 4) {
      const wide = Math.cos(((y + 0.5) / 512 - 0.5) * Math.PI);
      all += wide;
      if (chart[(y * 1024 + x) * 4]! > 127) land += wide;
    }
    expect(land / all).toBeGreaterThan(0.25);
    expect(land / all).toBeLessThan(0.34);
  });

  it('measures places from the middle of the world', () => {
    expect(placeOn(90, 0).y).toBeCloseTo(1);
    expect(placeOn(0, 0).x).toBeCloseTo(1);
    const { x, y, z } = placeOn(-33, 88);
    expect(Math.hypot(x, y, z)).toBeCloseTo(1);
  });

  it('changes the ground and nothing else', () => {
    const shaped: Stroke[] = [{ tool: 'crater', size: 0.2, path: [0, 0, 1] }];
    const before = createPlanet('rocky', { distance: 2, radius: 1.3, atmosphere: 0.4 });
    before.land = { ...before.land, shaped };
    const after = { ...before, ...takeAfter(before, 'mars') };
    expect(after).toMatchObject({ distance: 2, radius: 1.3, atmosphere: 0.4, color: REAL.mars.color, land: { like: 'mars', kind: REAL.mars.kind, shaped } });
    // A world with life on it does not lose its sea.
    const living = createPlanet('ocean', { life: 0.8, lifeSeeded: true });
    expect({ ...living, ...takeAfter(living, 'moon') }.water).toBe(living.water);
  });

  it('is saved, along with the colour of its water', () => {
    useUniverse.getState().updatePlanet('maris', { ...takeAfter(createPlanet('ocean'), 'titan'), sea: '#7a4fc0' });
    const save = JSON.parse(JSON.stringify(captureSave()));
    const maris = () => parseSave(save).universe.planets.find((p) => p.id === 'maris')!;
    expect(maris()).toMatchObject({ sea: '#7a4fc0', land: { like: 'titan' } });
    const raw = save.universe.planets.find((p: { id: string }) => p.id === 'maris');
    raw.land.like = 'toString';
    raw.sea = 'url(evil)';
    expect(maris().land.like).toBeUndefined();
    expect('sea' in maris()).toBe(false);
  });
});
