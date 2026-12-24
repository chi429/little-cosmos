import { beforeEach, describe, expect, it } from 'vitest';
import type { PersistenceAdapter, Slot } from '../../src/persistence/adapter';
import {
  captureSave, exportJson, importJson, resetUniverse, restore, saveTo, setPersistenceAdapter,
} from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { MAX_BELTS } from '../../src/simulation/belts';
import { LIMITS, MAX_MOONS, NATURAL_LAND } from '../../src/simulation/planetFactory';
import { MAX_PATH, MAX_POINTS, pointsIn } from '../../src/simulation/sculpt';
import { STARTER_TYPES, initialMissions, useMissions } from '../../src/store/missionStore';
import { createStar } from '../../src/simulation/stars';
import { animalsOut } from '../../src/store/settingsStore';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Stroke } from '../../src/types/planet';

class MemoryAdapter implements PersistenceAdapter {
  data = new Map<Slot, string>();
  async read(slot: Slot) {
    const raw = this.data.get(slot);
    return raw ? JSON.parse(raw) : null;
  }
  async write(slot: Slot, d: unknown) {
    this.data.set(slot, JSON.stringify(d));
  }
  async remove(slot: Slot) {
    this.data.delete(slot);
  }
}

beforeEach(() => {
  setPersistenceAdapter(new MemoryAdapter());
  useUniverse.getState().replace(initialUniverse());
  useMissions.getState().replace(initialMissions());
});

describe('saves', () => {
  it('round-trips everything through JSON', async () => {
    const u = useUniverse.getState();
    u.setName('Test Sky');
    u.updatePlanet('maris', { moons: 3, rings: true, life: 0.5, lifeSeeded: true, eccentricity: 0.3, moonLooks: [null, { size: 0.24, color: '#c68ad0' }] });
    u.setSpeed(3);
    useMissions.setState({ unlocked: [...STARTER_TYPES, 'bloom'], discoveries: ['first-life'], completed: ['first-life'] });
    const before = captureSave();
    const { json, filename } = exportJson();
    expect(filename).toMatch(/^test-sky-\d{4}-\d\d-\d\d-\d{4}\.json$/);
    await resetUniverse('empty');
    expect(useUniverse.getState().planets).toHaveLength(0);
    await importJson(json);
    const after = captureSave();
    expect({ ...after, savedAt: '' }).toEqual({ ...before, savedAt: '' });
  });

  it('remembers which worlds are quiet, and opens older saves with everybody out', async () => {
    const nests = [{ kind: 'grazer' as const, place: [0, 0, 1] as const, stage: 'home' as const }];
    useUniverse.getState().updatePlanet('maris', { quiet: true, nests });
    const { json } = exportJson();
    await resetUniverse('empty');
    await importJson(json);
    const [quiet, lumi] = ['maris', 'lumi'].map((id) => useUniverse.getState().planets.find((p) => p.id === id)!);
    expect(quiet).toMatchObject({ quiet: true, nests });
    expect(lumi).not.toHaveProperty('quiet');
    expect(animalsOut(quiet)).toBe(false);
    expect(animalsOut(lumi)).toBe(true);
    const odd = JSON.parse(json);
    for (const p of odd.universe.planets) p.quiet = 'yes';
    expect(parseSave(odd).universe.planets.every((p) => !p.quiet)).toBe(true);
  });

  it('keeps rings made from moons, and repairs damaged ones', async () => {
    const u = useUniverse.getState();
    u.shatterMoon('maris', 0);
    const made = useUniverse.getState().planets.find((p) => p.id === 'maris')!;
    expect(made.ringBands).toHaveLength(1);
    const json = exportJson().json;
    await resetUniverse('empty');
    await importJson(json);
    expect(useUniverse.getState().planets.find((p) => p.id === 'maris')).toEqual(made);

    const raw = JSON.parse(json);
    const world = raw.universe.planets.find((p: { id: string }) => p.id === 'maris');
    world.ringBands = [{ color: 'red', size: 1 }, { color: '#123456', size: -4 }, null, { color: null }, ...Array(9).fill({ color: '#ffffff', size: 0.1 })];
    const bands = parseSave(raw).universe.planets.find((p) => p.id === 'maris')!.ringBands;
    expect(bands).toEqual([{ color: '#123456', size: 0.01 }, { color: null, size: 0.16 }, { color: '#ffffff', size: 0.1 }, { color: '#ffffff', size: 0.1 }]);
    delete world.ringBands; // as every older save
    expect(parseSave(raw).universe.planets.find((p) => p.id === 'maris')!.ringBands).toEqual([]);
  });

  it('keeps missions, thickening air and Aurora worlds', async () => {
    const m = useMissions.getState();
    m.start('first-life');
    m.assignPlanet('ember');
    m.start('frozen-frontier');
    useUniverse.getState().updatePlanet('lumi', { airTarget: 0.9 });
    useUniverse.getState().changeType('maris', 'aurora');
    const before = captureSave();
    await importJson(exportJson().json);
    expect({ ...captureSave(), savedAt: '' }).toEqual({ ...before, savedAt: '' });
    expect(useMissions.getState().shelved['first-life']?.planetId).toBe('ember');
  });

  it('opens saves made before The Frozen Frontier', () => {
    const save = JSON.parse(exportJson().json);
    delete save.missions.shelved;
    for (const p of save.universe.planets) delete p.airTarget;
    save.missions.progress = { missionId: 'first-life', status: 'complete', planetId: null, flags: ['select'] };
    save.missions.completed = ['first-life'];
    const parsed = parseSave(save);
    expect(parsed.missions.shelved).toEqual({});
    expect(parsed.universe.planets.every((p) => p.airTarget === 0)).toBe(true);
    expect(parsed.missions.completed).toEqual(['first-life']);
  });

  it('keeps belts, tilts, far orbits and ten moons', async () => {
    const u = useUniverse.getState();
    u.updatePlanet('lumi', { tilt: 97, distance: 30, moons: 10 });
    const id = u.addBelt()!;
    u.updateBelt(id, { name: 'Gravel', density: 0.9, width: 0.4, color: '#a9c3cc' });
    const before = captureSave();
    await resetUniverse('empty');
    expect(useUniverse.getState().belts).toEqual([]);
    await importJson(JSON.stringify(before));
    expect({ ...captureSave(), savedAt: '' }).toEqual({ ...before, savedAt: '' });
  });

  it('opens saves from before belts and tilt, and repairs damaged ones', () => {
    const s = captureSave();
    const old = JSON.parse(JSON.stringify(s));
    delete old.universe.belts;
    for (const p of old.universe.planets) delete p.tilt;
    expect(parseSave(old).universe.belts).toEqual([]);
    expect(parseSave(old).universe.planets.every((p) => p.tilt === null)).toBe(true);
    const load = (belts: unknown) => parseSave({ ...s, universe: { ...s.universe, belts } }).universe.belts;
    expect(load('cheese')).toEqual([]);
    const [a, b] = load([null, { id: 'maris', distance: 999, width: -1, density: 'lots', color: 'url(x)' }, { id: 'ok', name: 'Mine' }]);
    expect(a).toMatchObject({ distance: 999, width: 0.06 });
    expect(a!.id).not.toBe('maris'); // ids are shared with worlds
    expect(a!.color).toMatch(/^#/);
    expect(b).toMatchObject({ id: 'ok', name: 'Mine' });
    expect(load(Array.from({ length: 9 }, () => ({})))).toHaveLength(MAX_BELTS);
  });

  it('keeps the star, landscapes, flattening and the furthest orbits', async () => {
    const u = useUniverse.getState();
    u.setStar({ type: 'red-giant', size: 300, warmth: 41_000 });
    u.updatePlanet('lumi', { distance: 100_000, radius: 3.6, flattening: 0.35, land: { kind: 'canyons', height: 1.6, detail: 0.7, shuffle: 512 } });
    const before = captureSave();
    await resetUniverse('initial');
    expect(useUniverse.getState().star).toEqual(createStar('yellow'));
    await importJson(JSON.stringify(before));
    expect({ ...captureSave(), savedAt: '' }).toEqual({ ...before, savedAt: '' });
    expect(useUniverse.getState().star).toEqual({ type: 'red-giant', size: 300, warmth: 41_000 });
  });

  it('leaves a star at its own heat unless it was given another, and repairs a damaged one', () => {
    const s = captureSave();
    const load = (star: unknown) => parseSave({ ...s, universe: { ...s.universe, star } }).universe.star;
    expect(load({ type: 'orange', size: 0.75 })).toEqual(createStar('orange'));
    expect(load({ type: 'orange', size: 0.75, warmth: 'toasty' })).toEqual(createStar('orange'));
    expect(load({ type: 'orange', size: 0.75, warmth: null })).not.toHaveProperty('warmth');
    expect(load({ type: 'orange', size: 0.75, warmth: 1e12 }).warmth).toBe(60_000);
    expect(load({ type: 'orange', size: 0.75, warmth: -4 }).warmth).toBe(0.35);
  });

  it('keeps land shaped by hand, and leaves out strokes that make no sense', async () => {
    const u = useUniverse.getState();
    const land = useUniverse.getState().planets.find((p) => p.id === 'maris')!.land;
    const shaped: Stroke[] = [{ tool: 'mountain', size: 0.24, path: [1, 0, 0, 0.98, 0.2, 0] }, { tool: 'crater', size: 0.42, path: [0, 0.6, -0.8] }];
    u.updatePlanet('maris', { land: { ...land, shaped } });
    await saveTo('manual');
    useUniverse.getState().replace(initialUniverse());
    await restore('manual');
    expect(useUniverse.getState().planets.find((p) => p.id === 'maris')!.land).toEqual({ ...land, shaped });

    const s = captureSave();
    const load = (strokes: unknown) => {
      const p = { ...s.universe.planets[0]!, land: { ...NATURAL_LAND, shaped: strokes } };
      return parseSave(JSON.parse(JSON.stringify({ ...s, universe: { ...s.universe, planets: [p] } }))).universe.planets[0]!.land.shaped;
    };
    expect(load('cheese')).toBeUndefined();
    expect(load([])).toBeUndefined();
    expect(load([{ tool: 'toString', size: 0.2, path: [1, 0, 0] }, null, { tool: 'dig', size: 0.2 }, { tool: 'dig', size: 0.2, path: [0, 0, 0] }])).toBeUndefined();
    expect(load([{ tool: 'dig', size: 99, path: [1, 0, 0, 'x', 0, 1, 0, 1, 0, 1] }])).toEqual([{ tool: 'dig', size: 0.6, path: [1, 0, 0, 0, 1, 0] }]);
    // Never more than a world has room for.
    const many = load(Array.from({ length: 900 }, () => ({ tool: 'dig', size: 0.2, path: Array.from({ length: 300 }, (_, i) => (i % 3 ? 0 : 1)) })))!;
    expect(pointsIn(many)).toBe(MAX_POINTS);
    expect(Math.max(...many.map((x) => x.path.length / 3))).toBe(MAX_PATH);
  });

  it('opens saves from before stars and landscapes just as they were, and repairs damaged ones', () => {
    const s = captureSave();
    const old = JSON.parse(JSON.stringify(s));
    delete old.universe.star;
    for (const p of old.universe.planets) { delete p.land; delete p.flattening; }
    const { star, planets } = parseSave(old).universe;
    expect(star).toEqual(createStar('yellow'));
    expect(planets).toEqual(s.universe.planets);

    const load = (star: unknown, land: unknown, flattening: unknown) => {
      const p = { ...s.universe.planets[0]!, land, flattening };
      const out = parseSave({ ...s, universe: { ...s.universe, star, planets: [p] } }).universe;
      return { star: out.star, land: out.planets[0]!.land, flattening: out.planets[0]!.flattening };
    };
    expect(load('cheese', 'cheese', 'cheese')).toEqual({ star: createStar('yellow'), land: NATURAL_LAND, flattening: 0 });
    expect(load({ type: 'constructor' }, { kind: 'toString' }, null)).toEqual({ star: createStar('yellow'), land: NATURAL_LAND, flattening: 0 });
    expect(load({ type: 'red-dwarf', size: 999 }, { kind: 'dunes', height: 99, detail: -1, shuffle: 7.6 }, 5))
      .toEqual({ star: { type: 'red-dwarf', size: 0.6 }, land: { kind: 'dunes', height: 2, detail: 0.5, shuffle: 8 }, flattening: 0.6 });
  });

  it('can undo a reset', async () => {
    useUniverse.getState().setName('Precious');
    await resetUniverse('empty');
    expect(await restore('previous')).toBe(true);
    expect(useUniverse.getState().name).toBe('Precious');
  });

  it('restores a manual save', async () => {
    await saveTo('manual');
    useUniverse.getState().removePlanet('ember');
    await restore('manual');
    expect(useUniverse.getState().planets).toHaveLength(4);
  });

  it('rejects files it cannot trust and leaves the universe alone', async () => {
    const good = captureSave();
    const bad: unknown[] = [
      null, [], {}, { format: 'other' },
      { ...good, version: 99 },
      { ...good, universe: {} },
      { ...good, universe: { ...good.universe, planets: [{ type: 'cheese' }] } },
      { ...good, universe: { ...good.universe, planets: Array(13).fill(good.universe.planets[0]) } },
    ];
    for (const b of bad) expect(() => parseSave(b)).toThrow();
    await expect(importJson('not json')).rejects.toThrow('valid JSON');
    expect(useUniverse.getState().planets).toHaveLength(4);
  });

  it('repairs damaged moons and opens saves from before moons had looks', () => {
    const s = captureSave();
    const load = (moonLooks: unknown) =>
      parseSave({ ...s, universe: { ...s.universe, planets: [{ ...s.universe.planets[0]!, moonLooks }] } }).universe.planets[0]!.moonLooks;
    expect(load(undefined)).toEqual([]);
    expect(load('cheese')).toEqual([]);
    expect(load([{ size: 99, color: '#ffffff' }, { size: 0.2, color: 'url(x)' }, null, { size: 0.2, color: '#ffffff' }]))
      .toEqual([{ size: 0.3, color: '#ffffff' }, null, null, { size: 0.2, color: '#ffffff' }]);
    expect(load(Array(40).fill(null))).toHaveLength(MAX_MOONS);
  });

  it('keeps moon names and chosen music, and repairs them if they are damaged', async () => {
    useUniverse.getState().updatePlanet('maris', {
      moons: 2, moonLooks: [{ size: 0.2, color: '#ffffff', name: 'Pip' }, { size: 0.2, color: '#ffffff', name: 'Coco' }], voice: 'horn', tune: [0, 1, 2, 3, 4, 5, -1, 0],
    });
    useUniverse.getState().shatterMoon('maris', 0);
    const made = useUniverse.getState().planets.find((p) => p.id === 'maris')!;
    const { json } = exportJson();
    await resetUniverse('empty');
    await importJson(json);
    expect(useUniverse.getState().planets.find((p) => p.id === 'maris')).toEqual(made);

    const load = (patch: object) => {
      const raw = JSON.parse(json);
      return parseSave({ ...raw, universe: { ...raw.universe, planets: [{ ...made, ...patch }] } }).universe.planets[0]!;
    };
    const look = { size: 0.2, color: '#ffffff' };
    expect(load({ moonLooks: [{ ...look, name: 7 }, { ...look, name: '  ' }, { ...look, name: ` ${'x'.repeat(60)}` }] }).moonLooks)
      .toEqual([look, look, { ...look, name: 'x'.repeat(24) }]);
    expect(load({ ringBands: [{ ...look, names: 'Pip' }, { ...look, names: [3, 'Coco', ''] }] }).ringBands).toEqual([look, { ...look, names: ['Coco'] }]);
    for (const bad of [undefined, 'kazoo', 'hum', 4, {}]) expect(load({ voice: bad }).voice).toBeNull();
    for (const bad of [undefined, 'cheese', [], [0, 1, 2], Array(8).fill('a'), Array(8).fill(null)]) expect(load({ tune: bad }).tune).toBeNull();
    expect(load({ tune: [99, -99, 1.4, 0, 0, 0, 0, 0] }).tune).toEqual([5, -1, 1, 0, 0, 0, 0, 0]);
  });

  it('clamps out-of-range numbers', () => {
    const s = captureSave();
    const p = { ...s.universe.planets[0]!, radius: 999, moons: 50, color: 'url(x)', distance: NaN };
    const out = parseSave({ ...s, universe: { ...s.universe, planets: [p] } }).universe.planets[0]!;
    expect(out.radius).toBe(LIMITS.radius[1]);
    expect(out.moons).toBe(MAX_MOONS);
    expect(out.color).toMatch(/^#/);
    expect(Number.isFinite(out.distance)).toBe(true);
  });
});
