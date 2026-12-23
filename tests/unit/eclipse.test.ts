import { beforeEach, describe, expect, it } from 'vitest';
import { hasGift, nextMission } from '../../src/missions/catalog';
import { currentStepIndex } from '../../src/missions/missionEngine';
import { liningUp, twoMoons } from '../../src/missions/twoMoons';
import { MAX_PICTURES, surplus, type Picture } from '../../src/persistence/album';
import { ECLIPSE_SECONDS, beamAngle, eclipses, isLate, linedUp, shadowsOn, wellPlaced } from '../../src/simulation/eclipse';
import { MoonMotion } from '../../src/simulation/moons';
import { axialTilt, createMira } from '../../src/simulation/planetFactory';
import { FRAMES, subjectOf, type Scene } from '../../src/simulation/subjects';
import { initialMissions, useMissions } from '../../src/store/missionStore';
import { currentWarmth, initialUniverse, useUniverse } from '../../src/store/universeStore';
import type { Planet } from '../../src/types/planet';

/** Adds a mission's world, and gives back its id. */
const addWorld = (world: Planet) => {
  useUniverse.getState().addWorlds([world]);
  return world.id;
};
const mira = { ...createMira(), id: 'mira', moons: 2 };
const bodyAt = (angle: number) => ({ x: Math.cos(angle) * 20, z: Math.sin(angle) * 20, ...axialTilt(mira) });
/** All the way round its star. */
const seasons = Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);

function settle(motion: MoonMotion, time: number, seconds: number, pace = 0) {
  for (let t = 0; t < seconds; t += 1 / 60) motion.advance([mira], (time += pace / 60), 1 / 60);
  return time;
}

describe('moon shadows', () => {
  it('fall on the side facing the star, and only from moons in front of it', () => {
    const b = { x: 20, z: 0, lean: 0, roll: 0 };
    const moon = (x: number, y = 0, z = 0) => ({ x, y, z, size: 0.2 }) as never;
    expect(shadowsOn(b, [moon(-2)])[0]).toMatchObject({ moon: 0, off: 0, at: { x: -1, y: 0 } });
    expect(shadowsOn(b, [moon(2)])).toEqual([]); // behind the world
    expect(shadowsOn(b, [moon(-2, 1.2)])).toEqual([]); // its shadow misses
    expect(shadowsOn(b, [moon(-2, 0, 0.5)])[0]!.off).toBeCloseTo(0.5);
  });

  it('can both be cast on Mira at once, wherever it is on its orbit', () => {
    for (const season of seasons) {
      const b = bodyAt(season);
      const motion = new MoonMotion();
      const time = settle(motion, 0, 1);
      for (const moon of [0, 1]) {
        motion.turnTo(mira, moon, time, beamAngle(mira, b, moon, motion.of('mira'), time));
        settle(motion, time, 4);
      }
      const moons = motion.of('mira');
      const shadows = shadowsOn(b, moons);
      expect(shadows).toHaveLength(2);
      expect(linedUp(shadows, moons)).toBe(true);
      for (const s of shadows) expect(wellPlaced(s.moon, shadows, moons)).toBe(true);
    }
  });

  it('stay together for the whole of their moment', () => {
    for (const season of seasons) {
      const b = bodyAt(season);
      const motion = new MoonMotion();
      let time = settle(motion, 0, 1);
      for (const moon of [0, 1]) {
        motion.turnTo(mira, moon, time, beamAngle(mira, b, moon, motion.of('mira'), time));
        time = settle(motion, time, 3, 0.12);
      }
      time = settle(motion, time, ECLIPSE_SECONDS, 0.07);
      expect(shadowsOn(b, motion.of('mira'))).toHaveLength(2);
    }
  });

  it('slide one way across the face, and one about to leave is called back', () => {
    for (const season of seasons) {
      const b = bodyAt(season);
      const motion = new MoonMotion();
      let time = settle(motion, 0, 1);
      const cast = () => {
        motion.turnTo(mira, 0, time, beamAngle(mira, b, 0, motion.of('mira'), time));
        time = settle(motion, time, 3);
      };
      const shadow = () => shadowsOn(b, motion.of('mira')).find((s) => s.moon === 0);
      cast();
      let across = shadow()!.across;
      expect(isLate(shadow()!)).toBe(false);
      for (let i = 0; i < 4000 && !isLate(shadow()!); i++) {
        time = settle(motion, time, 1 / 60, 0.5);
        expect(shadow()!.across).toBeGreaterThan(across);
        across = shadow()!.across;
      }
      const moons = motion.of('mira');
      expect(isLate(shadow()!)).toBe(true);
      expect(wellPlaced(0, shadowsOn(b, moons).filter((s) => s.moon === 0), moons)).toBe(false);
      cast();
      expect(isLate(shadow()!)).toBe(false);
    }
  });

  it('do not count as two while one covers the other', () => {
    const b = bodyAt(0);
    const motion = new MoonMotion();
    const time = settle(motion, 0, 1);
    const angle = beamAngle(mira, b, 0, [], time);
    motion.turnTo(mira, 0, time, angle);
    settle(motion, time, 4);
    const [first] = motion.of('mira');
    const twin = [first!, { ...first! }];
    expect(shadowsOn(b, twin)).toHaveLength(2);
    expect(linedUp(shadowsOn(b, twin), twin)).toBe(false);
  });

  it('slow time smoothly, and never speed it up', () => {
    eclipses.reset();
    expect(eclipses.slow(3, 0.016)).toBe(3);
    eclipses.lining = 'mira';
    let last = 3;
    for (let i = 0; i < 120; i++) {
      const now = eclipses.slow(3, 1 / 60);
      expect(now).toBeLessThanOrEqual(last);
      expect(last - now).toBeLessThan(0.5);
      last = now;
    }
    expect(last).toBeLessThan(0.15);
    expect(eclipses.slow(0.05, 1 / 60)).toBeCloseTo(0.05);
    eclipses.lining = null;
    for (let i = 0; i < 300; i++) last = eclipses.slow(3, 1 / 60);
    expect(last).toBeCloseTo(3, 1);
    eclipses.reset();
  });
});

describe('A World with Two Moons', () => {
  const u = () => useUniverse.getState();
  const m = () => useMissions.getState();
  const step = () => twoMoons.steps[currentStepIndex(twoMoons, { planets: u().planets, selectedId: u().selectedId, progress: m().progress, warmth: currentWarmth(), star: u().star })]?.id;
  const evaluate = () => m().evaluate(u().planets, u().selectedId, true, currentWarmth());
  beforeEach(() => {
    u().replace(initialUniverse());
    m().replace(initialMissions());
  });

  it('comes after Ocean of Life, plays through, and gives comets', () => {
    const before = ['first-life', 'frozen-frontier', 'ring-maker', 'ocean-of-life'];
    expect(nextMission(before)?.id).toBe('two-moons');
    expect(nextMission([...before, 'two-moons'])?.id).toBe('stable-system');
    expect(hasGift('comets', before)).toBe(false);

    m().start('two-moons');
    expect(step()).toBe('create');
    const id = addWorld(createMira(currentWarmth()));
    m().assignPlanet(id);
    u().select(id);
    evaluate();
    expect(step()).toBe('moon');
    u().updatePlanet(id, { moons: 2 });
    evaluate();
    expect(step()).toBe('line-up');
    m().mark('lined-up');
    evaluate();
    expect(step()).toBe('picture');
    m().mark('pictured');
    evaluate();
    expect(m().progress.status).toBe('complete');
    expect(m().completed).toContain('two-moons');
    expect(hasGift('comets', m().completed)).toBe(true);
  });
});

describe('making room for lining moons up', () => {
  const universe = { mode: 'discovery', selectedId: 'mira', planets: [mira] };
  const progress = { missionId: 'two-moons', status: 'active' as const, planetId: 'mira', flags: [] };

  it('happens only on the mission, and only with its world', () => {
    expect(liningUp(universe, progress)).toBe('mira');
    expect(liningUp({ ...universe, mode: 'free' }, progress)).toBeNull();
    expect(liningUp({ ...universe, selectedId: null }, progress)).toBeNull();
    expect(liningUp({ ...universe, selectedId: 'maris' }, progress)).toBeNull();
    expect(liningUp({ ...universe, planets: [{ ...mira, moons: 1 }] }, progress)).toBeNull();
    expect(liningUp(universe, { ...progress, status: 'complete' })).toBeNull();
    expect(liningUp(universe, { ...progress, missionId: 'ring-maker' })).toBeNull();
  });
});

describe('the album', () => {
  const scene: Scene = { view: 'planet', universe: 'Home', planet: { name: 'Mira', rings: true, life: 1, lit: true }, dark: false, shadows: 2, visitor: 'comet', thrown: true };

  it('names a picture after the rarest thing in it', () => {
    expect(subjectOf(scene)).toEqual({ subject: 'two-shadows', title: 'Two shadows on Mira' });
    expect(subjectOf({ ...scene, shadows: 1 }).subject).toBe('comet');
    expect(subjectOf({ ...scene, shadows: 0, visitor: null }).title).toBe('A comet of my own');
    const quiet = { ...scene, shadows: 0, visitor: null, thrown: false };
    expect(subjectOf(quiet).subject).toBe('rings');
    expect(subjectOf({ ...quiet, dark: true }).subject).toBe('night-lights');
    expect(subjectOf({ ...quiet, planet: { ...scene.planet!, rings: false } }).subject).toBe('living');
    expect(subjectOf({ ...quiet, view: 'system', planet: null }).subject).toBe('system');
  });

  it('has a frame for every kind of thing there is to find, each with a hint', () => {
    expect(new Set(FRAMES.map((f) => f.subject)).size).toBe(FRAMES.length);
    for (const f of FRAMES) expect(f.hint.length).toBeGreaterThan(8);
  });

  it('lets old pictures go when it is full, but never the last of a kind', () => {
    const picture = (i: number, subject: Picture['subject']) => ({ id: `p${i}`, takenAt: 1000 - i, subject, title: '', width: 4, height: 3 }) as Picture;
    const many = [...Array.from({ length: MAX_PICTURES + 4 }, (_, i) => picture(i, 'world')), picture(900, 'comet')];
    const gone = surplus(many);
    expect(gone).toHaveLength(5);
    expect(gone.some((p) => (typeof p === 'string' ? p === 'p900' : (p as Picture).subject === 'comet'))).toBe(false);
    expect(surplus(many.slice(0, 10))).toEqual([]);
  });
});
