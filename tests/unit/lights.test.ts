import { beforeEach, describe, expect, it } from 'vitest';
import { parseSave } from '../../src/persistence/schema';
import { captureSave } from '../../src/persistence/saveManager';
import { FIRST_LIGHTS_SECONDS, LANTERNS, LIT_AT, firstLights, kindled, newlyLit } from '../../src/simulation/firstLights';
import { NIGHT_TURN, findLanterns, lookAt, type Ground } from '../../src/simulation/ground';
import { environmentNote, isTemperate, surfaceTemperature } from '../../src/simulation/habitability';
import { convertPlanet, createPlanet, findOpenDistance } from '../../src/simulation/planetFactory';
import { SeaGlow, TOUCHES } from '../../src/simulation/seaGlow';
import { STAR_INFO, createStar, starWarmth, type StarType } from '../../src/simulation/stars';
import { FIRST_LIGHT, MAX_WATER_FOR_LIGHTS, stepEnvironment } from '../../src/simulation/terraforming';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Planet } from '../../src/types/planet';

const run = (p: Planet, seconds: number, step = 0.1) => {
  for (let t = 0; t < seconds; t += step) p = stepEnvironment(p, step);
  return p;
};
const living = (more: Partial<Planet> = {}) =>
  createPlanet('ocean', { distance: 1.2, life: 1, lifeSeeded: true, stability: 1, ...more });

beforeEach(() => firstLights.reset());

describe('lights', () => {
  it('begin only once life has settled everywhere', () => {
    expect(run(living({ life: 0.4 }), 10).lights).toBe(0);
    expect(run(living({ life: 0, lifeSeeded: false }), 60).lights).toBe(0);
    expect(run(living(), 6).lights).toBeLessThan(FIRST_LIGHT);
    expect(run(living(), 9).lights).toBeGreaterThan(FIRST_LIGHT);
  });

  it('spread over a few minutes, then hold', () => {
    const half = run(living(), 75);
    expect(half.lights).toBeGreaterThan(0.45);
    expect(half.lights).toBeLessThan(0.55);
    const full = run(living(), 170);
    expect(full.lights).toBe(1);
    expect(stepEnvironment(full, 0.1)).toBe(full);
  });

  it('go out one by one when the climate turns, before life itself is gone, and come back', () => {
    const lit = living({ lights: 1 });
    const cold = run({ ...lit, distance: 6 }, 13);
    expect(cold.lights).toBeGreaterThan(0.4);
    expect(cold.lights).toBeLessThan(0.6);
    const dark = run({ ...lit, distance: 6 }, 28);
    expect(dark.lights).toBe(0);
    expect(dark.life).toBeGreaterThan(0);
    expect(environmentNote(cold)).toContain('struggling');
    const mended = run({ ...dark, distance: 1.2 }, 60);
    expect(mended.life).toBe(1);
    expect(mended.lights).toBeGreaterThan(FIRST_LIGHT);
  });

  it('wait while the sea covers every island, and are never seen on giants', () => {
    expect(run(living({ water: 1, waterTarget: 1 }), 30).lights).toBe(0);
    expect(MAX_WATER_FOR_LIGHTS).toBeGreaterThan(0.9);
    expect(convertPlanet(living({ lights: 1 }), 'gas').lights).toBe(0);
  });

  it('carry on when a living world changes into another living kind', () => {
    expect(convertPlanet(living({ lights: 0.6 }), 'bloom').lights).toBe(0.6);
    expect(convertPlanet(living(), 'lantern').lights).toBe(1);
    expect(convertPlanet(living({ lights: 0.6 }), 'rocky').lights).toBe(0);
  });
});

describe('saves with lights', () => {
  beforeEach(() => useUniverse.getState().replace(initialUniverse()));
  it('keep them, and open older saves in the dark', () => {
    useUniverse.getState().updatePlanet('maris', { lights: 0.37 });
    const raw = JSON.parse(JSON.stringify(captureSave()));
    const lights = () => parseSave(raw).universe.planets.find((p) => p.id === 'maris')!.lights;
    expect(lights()).toBe(0.37);
    const maris = raw.universe.planets.find((p: Planet) => p.id === 'maris');
    maris.lights = 7;
    expect(lights()).toBe(1);
    delete maris.lights;
    expect(lights()).toBe(0);
  });
});

describe('the moment the first lights come on', () => {
  it('lights every lantern once, in order, before it ends', () => {
    firstLights.begin('maris');
    const lit: number[] = [];
    let over = false;
    for (let t = 0; t < 60 && !over; t += 1 / 60) {
      const now = firstLights.advance(1 / 60);
      lit.push(...now.lit);
      over = now.over;
    }
    expect(over).toBe(true);
    expect(lit).toEqual(Array.from({ length: LANTERNS }, (_, i) => i));
    expect(LIT_AT.at(-1)!).toBeLessThan(FIRST_LIGHTS_SECONDS - 1.5);
    expect(firstLights.current).toBeNull();
  });

  it('kindles each lantern from nothing and settles, and leaves them alight afterwards', () => {
    expect(kindled(0, LIT_AT[0])).toBe(0);
    expect(kindled(0, LIT_AT[0] + 0.02)).toBeLessThan(0.05);
    expect(kindled(0, 60)).toBeCloseTo(1);
    firstLights.begin('maris');
    expect(firstLights.burning({ id: 'maris', lights: FIRST_LIGHT }, 0)).toBe(0);
    expect(firstLights.burning({ id: 'lumi', lights: 1 }, 0)).toBe(1);
    firstLights.finish();
    expect(firstLights.burning({ id: 'maris', lights: FIRST_LIGHT }, 7)).toBe(1);
  });

  it('puts the last lanterns out one by one when the climate fails', () => {
    const left = (lights: number) => LIT_AT.filter((_, i) => firstLights.burning({ id: 'maris', lights }, i, true)).length;
    expect(left(0.5)).toBe(LANTERNS);
    const counts = Array.from({ length: 51 }, (_, i) => left(0.5 - i * 0.01));
    expect(new Set(counts).size).toBe(LANTERNS + 1); // never two at a time
    expect(counts.at(-1)).toBe(0);
  });

  it('slows its own world, however fast time or the world is going, and no other', () => {
    const p = living({ rotationSpeed: 1.2 });
    expect(firstLights.slow(p, 8)).toBe(8);
    firstLights.begin(p.id);
    expect(firstLights.slow(p, 8) * p.rotationSpeed).toBeLessThan(0.05);
    expect(firstLights.slow(living(), 8)).toBe(8);
    expect(firstLights.slow({ ...p, rotationSpeed: 0 }, 8)).toBe(1);
  });

  it('notices a world lighting up, but not a game being loaded or a world being added', () => {
    const before = living({ lights: FIRST_LIGHT - 0.001 });
    const after = { ...before, lights: FIRST_LIGHT + 0.001 };
    expect(newlyLit([after], [before])).toEqual([after]);
    expect(newlyLit([after], [after])).toEqual([]);
    expect(newlyLit([after], [])).toEqual([]);
    expect(newlyLit([{ ...before, lights: 0.8 }], [before])).toEqual([]);
  });
});

it('puts Lantern worlds somewhere mild under every star that shines', () => {
  for (const type of (Object.keys(STAR_INFO) as StarType[]).filter((t) => t !== 'black-hole')) {
    const warmth = starWarmth(createStar(type));
    const p = createPlanet('lantern', { distance: findOpenDistance('lantern', [], warmth) });
    expect(isTemperate(surfaceTemperature(p, warmth))).toBe(true);
  }
});

describe('where the first lanterns stand', () => {
  const sun = { x: 1, y: 0, z: 0 };
  const view = { x: -Math.cos(0.85), y: 0.2, z: Math.sin(0.85) };
  const dot = (a: typeof sun, b: typeof sun) => a.x * b.x + a.y * b.y + a.z * b.z;
  /** Bands of land and sea, with ice at the poles. */
  const striped: Ground = (p) => ({ above: Math.sin(p.x * 9 + p.z * 7) * 0.2, icy: Math.abs(p.y) > 0.8, lift: 0, cloud: 0 });
  const spread = (places: (typeof sun)[]) => Math.min(...places.flatMap((a, i) => places.slice(i + 1).map((b) => Math.acos(Math.min(1, dot(a, b))))));

  it('is a dark shore the camera can face, apart from each other', () => {
    const places = findLanterns(striped, sun, [view]);
    expect(places).toHaveLength(LANTERNS);
    for (const p of places) {
      expect(dot(p, sun)).toBeLessThan(-0.25);
      expect(striped(p).above).toBeGreaterThan(0);
      expect(striped(p).above).toBeLessThan(0.06);
      expect(dot(p, view)).toBeGreaterThan(0.5);
    }
    expect(spread(places)).toBeGreaterThan(0.08);
  });

  it('is found on worlds with hardly any land, or none', () => {
    const islet: Ground = (p) => ({ above: p.x < -0.9 && p.y > 0.2 && p.y < 0.3 ? 0.02 : -0.2, icy: false, lift: 0, cloud: 0.5 });
    expect(findLanterns(islet, sun, [view])).toHaveLength(LANTERNS);
    expect(findLanterns(() => ({ above: -0.3, icy: false, lift: 0, cloud: 0 }), sun, [view])).toHaveLength(LANTERNS);
  });

  it('is looked at from the dark side, off to whichever side they are', () => {
    const at = (bearing: number) => ({ x: Math.sin(bearing), y: 0.2, z: Math.cos(bearing) });
    expect(lookAt([at(0.85)], 0).turn).toBeCloseTo(0.85);
    expect(lookAt([at(-0.85)], 0).turn).toBeCloseTo(-0.85);
    expect(lookAt([at(0.1)], 0).turn).toBe(NIGHT_TURN[0]);
    expect(lookAt([at(3 + 1.6)], 3).turn).toBe(NIGHT_TURN[1]);
  });
});

describe('the glowing sea', () => {
  const at = (a: number) => ({ x: Math.sin(a), y: 0, z: Math.cos(a) });

  it('follows a stroke without gaps, however fast the finger moves', () => {
    const sea = new SeaGlow();
    sea.stir('maris', at(0));
    expect(sea.stir('maris', at(0.4))).toBeCloseTo(0.4, 1);
    const angles = sea.touches.map((t) => Math.atan2(t.x, t.z));
    for (let i = 1; i < angles.length; i++) expect(angles[i]! - angles[i - 1]!).toBeLessThan(0.06);
  });

  it('starts a new stroke after the finger lifts, and on another world', () => {
    const sea = new SeaGlow();
    sea.stir('maris', at(0));
    sea.lift();
    expect(sea.stir('maris', at(0.3))).toBe(0);
    expect(sea.touches).toHaveLength(2);
    sea.stir('lumi', at(0));
    expect(sea.touches).toHaveLength(1);
  });

  it('fades within a few seconds, and trails off at the end of a long stroke', () => {
    const sea = new SeaGlow();
    for (let a = 0; a < 3; a += 0.05) sea.stir('maris', at(a));
    expect(sea.touches).toHaveLength(TOUCHES);
    expect(sea.glow(0)).toBeLessThan(0.1);
    expect(sea.glow(TOUCHES - 1)).toBeGreaterThan(0.9);
    sea.advance(5);
    expect(sea.touches).toHaveLength(0);
  });
});
