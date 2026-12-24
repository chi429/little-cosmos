import { beforeEach, describe, expect, it } from 'vitest';
import { ACHIEVEMENTS, MISSIONS, nextMission } from '../../src/missions/catalog';
import { FALLEN_STAR, standFor, starStory } from '../../src/missions/fallenStar';
import { asOf, currentStepIndex, evaluateMission, type MissionContext } from '../../src/missions/missionEngine';
import {
  CRATER, FALL, FALLEN, FALLING_SECONDS, FALLING_SKIPPABLE, LANDS_AT, RIM, SHOWS_AT, WATCH, canWatchFrom, falling, flashAt, hasLanded, headAt, isFallen, streakAt, viewAt, withCrater,
} from '../../src/simulation/falling';
import { countryOf, findAt, marksAt, noteOf } from '../../src/simulation/finds';
import { CARDS } from '../../src/simulation/materials';
import { axialTilt, createCinder } from '../../src/simulation/planetFactory';
import { surfaceTemperature } from '../../src/simulation/habitability';
import { createStar } from '../../src/simulation/stars';
import { apart, dot, level, spinForSun, times, towards, turned, unit, walk } from '../../src/utils/sphere';

const cinder = createCinder(1);
const steps = (seconds: number, each: (happened: ReturnType<typeof falling.advance>, t: number) => void) => { for (let t = 0; t < seconds; t += 1 / 60) each(falling.advance(1 / 60), t); };
beforeEach(() => falling.reset());

describe('Cinder', () => {
  it('is bare rock under hardly any air, whatever the star', () => {
    for (const warmth of [0.6, 1, 1.6]) {
      const p = createCinder(warmth);
      expect(p.atmosphere).toBeLessThan(0.1);
      expect([p.water, p.life, p.lights]).toEqual([0, 0, 0]);
      expect(Math.abs(surfaceTemperature(p, warmth))).toBeLessThan(200);
    }
  });
  it('makes room for itself among other worlds', () => {
    const [a, b] = [createCinder(1), createCinder(1, [createCinder(1)])];
    expect(b.distance).not.toBeCloseTo(a.distance, 2);
  });
});

describe('something falling', () => {
  it('can be seen all the way down, from high on the left to over the horizon', () => {
    for (const tall of [false, true]) {
      const ahead = towards(WATCH, FALL);
      falling.begin(cinder.id, WATCH, ahead, tall);
      const c = falling.current!;
      const eye = times(WATCH, 1.04);
      const seen = (gone: number) => { const at = headAt(c, gone); const to = { x: at.x - eye.x, y: at.y - eye.y, z: at.z - eye.z }; return Math.asin(dot(unit(to), WATCH)); };
      expect(seen(0)).toBeGreaterThan(0.4);
      // Down past the edge of the world, which dips below level from up here.
      expect(seen(1)).toBeLessThan(-Math.acos(1 / 1.04));
      expect(apart(unit(headAt(c, 1)), FALL)).toBeLessThan(1e-6);
    }
  });

  it('gets brighter, goes out when it lands, and never goes backwards', () => {
    expect(streakAt(SHOWS_AT - 0.1)).toEqual({ gone: 0, shine: 0 });
    expect(streakAt(LANDS_AT + 0.01)).toMatchObject({ gone: 1 });
    let last = 0;
    for (let t = SHOWS_AT; t < LANDS_AT; t += 0.05) { const { gone, shine } = streakAt(t); expect(gone).toBeGreaterThanOrEqual(last); expect(shine).toBeLessThan(3); last = gone; }
    expect(streakAt(LANDS_AT - 0.1).shine).toBeGreaterThan(streakAt(SHOWS_AT + 0.3).shine);
  });

  it('lands once, is heard after it is seen, and is over by the end', () => {
    falling.begin(cinder.id, WATCH, towards(WATCH, FALL));
    const at = { lands: [] as number[], rumbles: [] as number[], over: [] as number[] };
    steps(FALLING_SECONDS + 0.05, (h, t) => { for (const k of ['lands', 'rumbles', 'over'] as const) if (h[k]) at[k].push(t); });
    expect(at.lands).toHaveLength(1);
    expect(at.lands[0]).toBeCloseTo(LANDS_AT, 1);
    expect(at.rumbles[0]! - at.lands[0]!).toBeGreaterThan(0.5);
    expect(at.over[0]).toBeCloseTo(FALLING_SECONDS, 1);
    // Nobody can miss the best of it by tapping.
    expect(FALLING_SKIPPABLE).toBeGreaterThan(LANDS_AT + 2);
  });

  it('lights the ground on its way, and less so for anyone who would rather have less going on', () => {
    falling.begin(cinder.id, WATCH, towards(WATCH, FALL));
    let most = 0;
    steps(LANDS_AT - 0.05, () => { most = Math.max(most, falling.light.much); });
    expect(most).toBeGreaterThan(0.3);
    const brightest = (calm: boolean) => { falling.begin(cinder.id, WATCH, towards(WATCH, FALL)); falling.advance(LANDS_AT - 0.01, calm); falling.advance(0.02, calm); falling.since = 0.1; return falling.light.much; };
    expect(brightest(true)).toBeLessThan(brightest(false) * 0.4);
    expect(flashAt(Infinity)).toBe(0);
    expect(flashAt(8)).toBeLessThan(0.001);
  });

  it('is watched from where somebody stands, who comes round to face it', () => {
    const away = times(towards(WATCH, FALL), -1);
    falling.begin(cinder.id, WATCH, away);
    const start = viewAt(falling.current!);
    expect(dot(start.facing, away)).toBeGreaterThan(0.999);
    falling.advance(4);
    const later = viewAt(falling.current!);
    expect(dot(later.facing, towards(WATCH, FALL))).toBeGreaterThan(0.999);
    // No swinging about for those who don't care for it.
    falling.begin(cinder.id, WATCH, away);
    expect(dot(viewAt(falling.current!, false, true).facing, towards(WATCH, FALL))).toBeGreaterThan(0.999);
  });

  it('can only be watched from where it would be over the horizon, but not far away', () => {
    expect(canWatchFrom(WATCH)).toBe(true);
    expect(canWatchFrom(FALL)).toBe(false);
    expect(canWatchFrom(times(FALL, -1))).toBe(false);
  });
});

describe('what it leaves', () => {
  it('is a crater that can be told from any other, even after saving', () => {
    expect(hasLanded(cinder)).toBe(false);
    const p = { ...cinder, land: withCrater(cinder.land) };
    expect(hasLanded(p)).toBe(true);
    expect(hasLanded(JSON.parse(JSON.stringify(p)))).toBe(true);
    expect(hasLanded({ land: { ...cinder.land, shaped: [{ tool: 'crater', size: CRATER, path: [1, 0, 0] }] } })).toBe(false);
    expect(marksAt(countryOf(p), RIM).crater).toBeGreaterThan(0.9);
    expect(marksAt(countryOf(p), WATCH).crater).toBe(0);
    // And there are more bits of iron and beads of glass to be found round it from then on.
    const spot = { above: 1, icy: false, coral: 0, lift: 0, cloud: 0 };
    const lies = (at: typeof FALL) => Array.from({ length: 200 }, (_, i) => findAt(countryOf(p), spot, marksAt(countryOf(p), at), i / 200)).filter((f) => f === 'iron-stone' || f === 'glass-bead').length;
    expect(lies(RIM)).toBeGreaterThan(lies(WATCH) * 3);
  });
  it('is one stone in particular, larger than the rest of its kind, which rings low', () => {
    expect(isFallen(FALLEN)).toBe(true);
    expect(isFallen({ kind: 'iron-stone', own: 0.3 })).toBe(false);
    expect(isFallen(null)).toBe(false);
    expect(noteOf(FALLEN)).toBeLessThanOrEqual(noteOf({ ...FALLEN, size: 0.0036 }));
    expect(CARDS[FALLEN.kind].elements).toEqual(['Fe', 'Ni']);
  });
});

describe('The Fallen Star', () => {
  const def = MISSIONS[FALLEN_STAR]!;
  const with_ = (...flags: string[]): MissionContext => ({ planets: [cinder], selectedId: cinder.id, progress: { missionId: FALLEN_STAR, status: 'active', planetId: cinder.id, flags }, warmth: 1, star: createStar('yellow') });
  const step = (ctx: MissionContext) => def.steps[currentStepIndex(def, ctx)];
  const says = (ctx: MissionContext) => asOf(step(ctx)!.action, ctx)?.label;

  it('comes last, and there is a button for everything', () => {
    expect(def.requires).toBe('deep-sky');
    const all = Object.keys(MISSIONS);
    expect(all.at(-1)).toBe(FALLEN_STAR);
    expect(nextMission(all.slice(0, -1))?.id).toBe(FALLEN_STAR);
    expect(nextMission(all)).toBeNull();
    const far: string[] = [];
    const seen = [says({ ...with_(), planets: [] })];
    for (const flag of ['down', 'fallen', 'found', 'known']) { seen.push(says(with_(...far))); far.push(flag); }
    seen.push(says(with_(...far)));
    expect(seen).toEqual(['Find Cinder', 'Go down', 'Look up', 'Go and see', 'Pick it up', 'Keep it']);
    expect(evaluateMission(def, with_(...far)).status).toBe('active');
    expect(evaluateMission(def, with_(...far, 'kept')).status).toBe('complete');
  });

  it('asks what it is made of once it has been picked up', () => {
    const said = (...flags: string[]) => { const ctx = with_(...flags); return asOf(step(ctx)!.objective, ctx); };
    expect(said('down', 'fallen', 'found')).toMatch(/Pick it up/);
    expect(said('down', 'fallen', 'found', 'lifted')).toMatch(/What is it made of/);
  });

  it('says so when there is nothing left to land on', () => {
    const ctx = { ...with_('down'), planets: [{ ...cinder, type: 'gas' as const }] };
    expect(step(ctx)!.hint(ctx)).toBe('Cinder has nothing to land on now. Make it a Rocky world again.');
  });

  it('puts whoever comes down where the story goes on, and nobody anywhere else', () => {
    const at = (...flags: string[]) => standFor(with_(...flags).progress, cinder.id)?.at;
    expect(at()).toBe(WATCH);
    expect(at('down', 'fallen')).toBe(WATCH);
    expect(at('down', 'fallen', 'found')).toBe(RIM);
    expect(at('down', 'fallen', 'found', 'known', 'kept')).toBeUndefined();
    expect(standFor(with_().progress, 'another')).toBeNull();
    expect(starStory({ ...with_().progress, status: 'complete' }, cinder.id)).toBeNull();
  });

  it('is dark all the way there, at any time of the year', () => {
    const b = { spin: 0, ...axialTilt(cinder) };
    for (let a = 0; a < 6.3; a += 0.3) {
      const sun = unit({ x: Math.cos(a), y: 0, z: Math.sin(a) });
      const own = turned(sun, { ...b, spin: spinForSun(WATCH, sun, b, -0.42) }, 'own');
      for (const at of [WATCH, walk(WATCH, towards(WATCH, FALL), 0.26).at, RIM, FALL]) expect(dot(at, own)).toBeLessThan(-0.24);
    }
  });

  it('leaves room for a walk between the two', () => {
    expect(apart(WATCH, FALL)).toBeGreaterThan(0.45);
    expect(apart(RIM, FALL)).toBeLessThan(CRATER);
    expect(apart(walk(WATCH, towards(WATCH, FALL), apart(WATCH, FALL)).at, FALL)).toBeLessThan(1e-6);
    expect(dot(level(FALL, WATCH), WATCH)).toBeCloseTo(0, 8);
  });

  it('gives a pocket, and there is something for finding every kind of stone', () => {
    expect(def.rewards).toEqual({ unlocks: [], gift: 'pocket', discovery: FALLEN_STAR });
    expect(ACHIEVEMENTS.map((a) => a.id)).toContain('every-stone');
  });
});
