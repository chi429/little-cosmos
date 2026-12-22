import { beforeEach, describe, expect, it } from 'vitest';
import type { PersistenceAdapter, Slot } from '../../src/persistence/adapter';
import {
  captureSave, exportJson, importJson, resetUniverse, restore, saveTo, setPersistenceAdapter,
} from '../../src/persistence/saveManager';
import { parseSave } from '../../src/persistence/schema';
import { STARTER_TYPES, initialMissions, useMissions } from '../../src/store/missionStore';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';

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
      .toEqual([{ size: 0.3, color: '#ffffff' }, null, null]);
  });

  it('clamps out-of-range numbers', () => {
    const s = captureSave();
    const p = { ...s.universe.planets[0]!, radius: 999, moons: 50, color: 'url(x)', distance: NaN };
    const out = parseSave({ ...s, universe: { ...s.universe, planets: [p] } }).universe.planets[0]!;
    expect(out.radius).toBe(2.4);
    expect(out.moons).toBe(3);
    expect(out.color).toMatch(/^#/);
    expect(Number.isFinite(out.distance)).toBe(true);
  });
});
