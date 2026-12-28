import { beforeEach, describe, expect, it } from 'vitest';
import { MISSIONS, nextMission } from '../../src/missions/catalog';
import { FRONTIER } from '../../src/missions/frozenFrontier';
import { currentStepIndex } from '../../src/missions/missionEngine';
import { surfaceTemperature } from '../../src/simulation/habitability';
import { ringColors } from '../../src/simulation/rings';
import { DISTANCE_SCALE, missionScale, createEira, createNaia, createNova, createOona, createPlanet } from '../../src/simulation/planetFactory';
import { FIRST_LIGHT, canSeedLife } from '../../src/simulation/terraforming';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { STAR_INFO, createStar, type Star, type StarType } from '../../src/simulation/stars';
import { currentWarmth, initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Planet } from '../../src/types/planet';

/** Adds a mission's world, and gives back its id. */
const addWorld = (world: Planet) => {
  useUniverse.getState().addWorlds([world]);
  return world.id;
};
const u = () => useUniverse.getState();
const m = () => useMissions.getState();
const evaluate = () => m().evaluate(u().planets, u().selectedId, true, currentWarmth());
const step = () => {
  const def = MISSIONS[m().progress.missionId]!;
  return def.steps[currentStepIndex(def, { planets: u().planets, selectedId: u().selectedId, progress: m().progress, warmth: currentWarmth(), star: u().star })]?.id;
};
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
    m().start('first-life');
    expect(step()).toBe('create');
    const id = addWorld(createNova());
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
    m().start('first-life');
    const id = addWorld(createNova());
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
    const id = addWorld(createNova());
    m().assignPlanet(id);
    evaluate();
    expect(m().progress.flags).toEqual([]);
  });
});

describe('The Frozen Frontier', () => {
  const meetEira = () => {
    m().start('frozen-frontier');
    const id = addWorld(createEira());
    m().assignPlanet(id);
    u().select(id);
    evaluate();
    return id;
  };

  it('opens once First Life is complete', () => {
    expect(nextMission([])?.id).toBe('first-life');
    expect(nextMission(['first-life'])?.id).toBe('frozen-frontier');
    expect(nextMission(['first-life', 'frozen-frontier'])?.id).toBe('ring-maker');
    expect(nextMission(['first-life', 'frozen-frontier', 'ring-maker'])?.id).toBe('ocean-of-life');
    expect(nextMission(['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life'])?.id).toBe('two-moons');
  });

  it('plays through from silent ice to a living world', () => {
    const id = meetEira();
    expect(step()).toBe('orbit');
    u().updatePlanet(id, { distance: 1.55 });
    evaluate();
    expect(step()).toBe('round');
    u().updatePlanet(id, { eccentricity: 0.05 });
    evaluate();
    expect(step()).toBe('thaw');

    u().seedLife(id); // still frozen: must have no effect
    wait(10);
    expect(step()).toBe('thaw');
    u().thickenAir(id);
    wait(2);
    expect(step()).toBe('thaw'); // it takes time
    wait(14);
    expect(step()).toBe('life');
    u().seedLife(id);
    wait(35);
    expect(m().progress.status).toBe('complete');
    expect(m().unlocked).toContain('aurora');
    expect(m().discoveries).toContain('frozen-frontier');
  });

  it('can be thawed anywhere on the frontier, and only with thicker air', () => {
    for (let d = FRONTIER[0]; d <= FRONTIER[1] + 1e-9; d += 0.01) {
      const eira = { ...createEira(), distance: d };
      expect(surfaceTemperature(eira)).toBeLessThan(0);
      expect(surfaceTemperature({ ...eira, atmosphere: 0.9 })).toBeGreaterThan(0);
    }
  });

  it('is not won by moving Eira into the warm zone', () => {
    const id = meetEira();
    u().updatePlanet(id, { distance: 1.1, eccentricity: 0 });
    evaluate();
    expect(step()).toBe('orbit');
    u().updatePlanet(id, { distance: 1.55 });
    u().thickenAir(id);
    wait(16);
    expect(step()).toBe('life');
    u().updatePlanet(id, { distance: 1.2 });
    evaluate();
    expect(step()).toBe('orbit');
  });

  it('keeps its place while another mission is replayed', () => {
    const id = meetEira();
    u().updatePlanet(id, { distance: 1.55 });
    evaluate();
    m().start('first-life');
    expect(step()).toBe('create');
    m().start('frozen-frontier');
    expect(m().progress.planetId).toBe(id);
    expect(step()).toBe('round');
  });
});

// A black hole warms nothing, so a mission begun beside one starts by giving it a partner: see blackHole.test.ts.
const SHINING = (Object.keys(STAR_INFO) as StarType[]).filter((type) => type !== 'black-hole');
const NATURAL = SHINING.flatMap((type) => STAR_INFO[type].size.map((size): Star => ({ type, size })));
const MOVED = [0.35, 3.3, 3.5, 40, 1000, 60_000].map((warmth): Star => ({ ...createStar('yellow'), warmth }));
describe('both missions', () => {
  it.each([...NATURAL, ...MOVED])('can be finished under $type, size $size, warmth $warmth', (star) => {
    u().setStar(star);
    const warmth = currentWarmth();
    const begin = (id: string) => {
      m().start(id);
      const world = addWorld(MISSIONS[id]!.createWorlds(warmth, u().planets)[0]!);
      m().assignPlanet(world);
      u().select(world);
      evaluate();
      return world;
    };
    const nova = begin('first-life');
    u().updatePlanet(nova, { distance: 1.15 * warmth });
    evaluate();
    expect(step()).toBe('water');
    u().addWater(nova);
    wait(12);
    u().seedLife(nova);
    wait(40);
    expect(m().completed).toContain('first-life');

    const eira = begin('frozen-frontier');
    const { steps } = MISSIONS['frozen-frontier']!;
    const ctx = { planets: u().planets, selectedId: eira, progress: m().progress, warmth, star: u().star };
    const [near, far] = steps.find((s) => s.id === 'orbit')!.target!(ctx)!;
    // The goal is somewhere the slider can reach, and wide enough to hit.
    const scale = missionScale(warmth) ?? DISTANCE_SCALE;
    const hits = Array.from({ length: scale.steps + 1 }, (_, i) => scale.fromStep(i)).filter((d) => d >= near && d <= far);
    expect(u().planets.find((p) => p.id === eira)!.distance).toBeGreaterThan(far); // she starts too far out
    expect(hits.length).toBeGreaterThan(3);
    u().updatePlanet(eira, { distance: hits[Math.floor(hits.length / 2)]!, eccentricity: 0.05 });
    evaluate();
    expect(step()).toBe('thaw');
    u().thickenAir(eira);
    wait(17);
    expect(step()).toBe('life');
    u().seedLife(eira);
    wait(40);
    expect(m().completed).toContain('frozen-frontier');
  });
});

it('caps the system at thirty worlds, each with a name of its own', () => {
  while (u().addPlanet('rocky')) {
    /* fill it */
  }
  expect(u().planets).toHaveLength(30);
  expect(new Set(u().planets.map((p) => p.name)).size).toBe(30);
  expect(u().planets.some((p) => /^World \d/.test(p.name))).toBe(false);
});

describe('The Ring Maker', () => {
  const meetOona = () => {
    m().start('ring-maker');
    const id = addWorld(createOona(currentWarmth()));
    m().assignPlanet(id);
    u().select(id);
    evaluate();
    return id;
  };

  it('asks for two moons of different colours', () => {
    const id = meetOona();
    expect(step()).toBe('break');
    u().updatePlanet(id, { rings: true }); // plain rings are not made from a moon
    evaluate();
    expect(step()).toBe('break');
    u().updatePlanet(id, { rings: false });
    u().shatterMoon(id, 1);
    evaluate();
    expect(step()).toBe('band');
    expect(m().discoveries).toContain('moonfall');
    u().shatterMoon(id, 0);
    evaluate();
    expect(m().progress.status).toBe('complete');
    expect(m().unlocked).toContain('pearl');
    expect(m().discoveries).toContain('ring-maker');
  });

  it('can still be finished after two moons of the same colour, by adding another', () => {
    const id = meetOona();
    u().updatePlanet(id, { moonLooks: [{ size: 0.2, color: '#7fb8e4' }, { size: 0.2, color: '#7fb8e4' }] });
    u().shatterMoon(id, 0);
    u().shatterMoon(id, 0);
    evaluate();
    expect(step()).toBe('band');
    u().updatePlanet(id, { moons: 2, moonLooks: [{ size: 0.2, color: '#e79a86' }] });
    u().shatterMoon(id, 0);
    evaluate();
    expect(m().progress.status).toBe('complete');
  });

  it('starts with three moons of three colours under every star', () => {
    for (const type of Object.keys(STAR_INFO) as StarType[]) {
      u().setStar(createStar(type));
      const oona = createOona(currentWarmth());
      expect(new Set(oona.moonLooks.map((l) => l?.color)).size).toBe(3);
      expect([oona.moons, oona.rings]).toEqual([3, false]);
    }
  });

  it('gives no reward for the rings a Pearl giant arrives with', () => {
    u().replace({ ...initialUniverse(), planets: [createPlanet('pearl')] });
    expect(ringColors(u().planets[0]!)).toHaveLength(3);
    evaluate();
    expect(m().discoveries).not.toContain('moonfall');
  });
});

describe('Ocean of Life', () => {
  const meetNaia = () => {
    m().start('ocean-of-life');
    const id = addWorld(createNaia(currentWarmth()));
    m().assignPlanet(id);
    u().select(id);
    evaluate();
    return id;
  };
  const naia = () => u().planets.find((p) => p.id === m().progress.planetId)!;

  it('plays through from an empty sea to one that glows', () => {
    const id = meetNaia();
    expect(step()).toBe('sea');
    u().updatePlanet(id, { water: 1, waterTarget: 1 }); // no islands left at all
    evaluate();
    expect(step()).toBe('sea');
    u().updatePlanet(id, { water: 0.86, waterTarget: 0.86 });
    evaluate();
    expect(step()).toBe('life');
    u().seedLife(id);
    wait(1);
    expect(step()).toBe('light');
    wait(60);
    expect(naia().lights).toBeGreaterThan(FIRST_LIGHT);
    expect(m().discoveries).toContain('first-light');
    expect(step()).toBe('glow');
    m().mark('drew');
    evaluate();
    expect(m().progress.status).toBe('complete');
    expect(m().unlocked).toContain('lantern');
    expect(m().discoveries).toContain('ocean-of-life');
  });

  it('shows steady progress while life settles and the first light gathers', () => {
    const id = meetNaia();
    u().updatePlanet(id, { water: 0.86, waterTarget: 0.86 });
    u().seedLife(id);
    const light = MISSIONS['ocean-of-life']!.steps.find((s) => s.id === 'light')!;
    const read = () => light.progress!({ planets: u().planets, selectedId: id, progress: m().progress, warmth: currentWarmth(), star: u().star });
    const seen = [read()];
    while (step() !== 'glow' && seen.length < 100) {
      wait(1);
      seen.push(read());
    }
    expect(seen).toEqual([...seen].sort((a, b) => a - b));
    expect(Math.max(...seen.slice(1).map((v, i) => v - seen[i]!))).toBeLessThan(0.1);
    expect(seen.at(-1)).toBeCloseTo(1);
  });

  it('starts shallow, and mild enough for life, under every star that shines', () => {
    for (const type of SHINING) {
      u().setStar(createStar(type));
      const p = createNaia(currentWarmth());
      expect(canSeedLife(p, currentWarmth()).ok).toBe(true);
      expect(p.water).toBeLessThan(0.6);
    }
  });

  it('gives no reward for the lights a Lantern world arrives with', () => {
    u().replace({ ...initialUniverse(), planets: [createPlanet('lantern')] });
    evaluate();
    expect(m().discoveries).not.toContain('first-light');
  });
});
