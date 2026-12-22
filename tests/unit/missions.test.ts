import { beforeEach, describe, expect, it } from 'vitest';
import { firstLife } from '../../src/missions/firstLife';
import { currentStepIndex } from '../../src/missions/missionEngine';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { initialUniverse, useUniverse } from '../../src/store/universeStore';

const u = () => useUniverse.getState();
const m = () => useMissions.getState();
const evaluate = () => m().evaluate(u().planets, u().selectedId, true);
const step = () =>
  firstLife.steps[
    currentStepIndex(firstLife, { planets: u().planets, selectedId: u().selectedId, progress: m().progress })
  ]?.id;
const wait = (seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) {
    u().tick(0.1);
    evaluate();
  }
};

beforeEach(() => {
  u().replace(initialUniverse());
  m().replace(initialMissions());
});

describe('First Life', () => {
  it('plays through from a barren world to a living one', () => {
    m().begin();
    expect(step()).toBe('create');
    const id = u().addNova()!;
    m().assignPlanet(id);
    evaluate();
    expect(step()).toBe('select');
    u().select(id);
    evaluate();
    u().select(null);
    expect(step()).toBe('orbit');

    u().addWater(id); // too hot: must have no effect
    wait(5);
    expect(step()).toBe('orbit');

    u().updatePlanet(id, { distance: 1.15 });
    evaluate();
    expect(step()).toBe('water');
    u().seedLife(id); // no oceans yet
    wait(5);
    expect(step()).toBe('water');

    u().addWater(id);
    wait(10);
    expect(step()).toBe('life');
    u().seedLife(id);
    wait(10);
    expect(m().progress.status).toBe('active');
    wait(30);
    expect(m().progress.status).toBe('complete');
    expect(m().unlocked).toContain('bloom');
    expect(m().discoveries).toContain('first-life');
  });

  it('slips back when the player undoes a condition', () => {
    m().begin();
    const id = u().addNova()!;
    m().assignPlanet(id);
    u().select(id);
    u().updatePlanet(id, { distance: 1.15 });
    evaluate();
    expect(step()).toBe('water');
    u().updatePlanet(id, { distance: 3 });
    evaluate();
    expect(step()).toBe('orbit');
    u().removePlanet(id);
    evaluate();
    expect(step()).toBe('create');
  });

  it('does not advance before it begins', () => {
    const id = u().addNova()!;
    m().assignPlanet(id);
    evaluate();
    expect(m().progress.flags).toEqual([]);
  });
});

it('caps the system at twelve worlds', () => {
  while (u().addPlanet('rocky')) {
    /* fill it */
  }
  expect(u().planets).toHaveLength(12);
  expect(new Set(u().planets.map((p) => p.name)).size).toBe(12);
});
