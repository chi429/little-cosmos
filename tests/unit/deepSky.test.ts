import { beforeEach, describe, expect, it } from 'vitest';
import { endRising, homesOf } from '../../src/app/wildlife';
import { outlineOf } from '../../src/creatures/outlines';
import { MISSIONS } from '../../src/missions/catalog';
import { DEEP_SKY, VERSES, isStillSecret, sungFlag } from '../../src/missions/deepSky';
import { asOf, currentStepIndex, evaluateMission, type MissionContext } from '../../src/missions/missionEngine';
import type { Animal, Happening } from '../../src/simulation/animals';
import { createNest } from '../../src/simulation/creatures';
import { PAGES } from '../../src/simulation/fieldGuide';
import { cloudTops } from '../../src/simulation/ground';
import { herds } from '../../src/simulation/herds';
import { createAria, createPlanet } from '../../src/simulation/planetFactory';
import { BREAKS_AT, RISING_SECONDS, poseOf, rising, spinAt, viewAt, type Moment } from '../../src/simulation/rising';
import { RIPPLES, ringOf, songs } from '../../src/simulation/songs';
import { createStar } from '../../src/simulation/stars';
import { stroll } from '../../src/simulation/stroll';
import { apart, cross, dot, level, plus, spinForSun, times, turned, unit, walk, type Point, type Stance } from '../../src/utils/sphere';

const view = unit({ x: 0.7, y: 0.2, z: 0.6 });
const aria = createAria(1);
const sun = unit({ x: -1, y: 0, z: 0.2 });
const stance: Stance = { spin: 2.4, lean: 0.3, roll: 0.1 };
const choir = () => ({ ...createPlanet('gas', { id: 'giant', distance: 5 }), nests: [createNest('skywhale', view, 'home')] });
const height = (place: Point, spin: number) => Math.asin(dot(turned(place, { ...stance, spin }, 'scene'), sun));

/** Lives with the singers for so many seconds. */
function live(seconds: number, viewer: Point | null = null, each: () => void = () => {}) {
  const p = choir();
  const all: Happening[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    herds.visit(p, cloudTops, 1);
    herds.advance(1 / 30, t, p, 1, viewer);
    all.push(...herds.happenings.splice(0));
    each();
  }
  return all;
}
beforeEach(() => { herds.leave(); herds.hush = null; herds.led = null; rising.reset(); songs.reset(); stroll.leave(); });

describe('a song in the clouds', () => {
  it('spreads out as a ring, gets fainter, and is gone', () => {
    songs.spread(view);
    let last = 0;
    for (let t = 0; t < 6; t += 0.1) {
      songs.advance(0.1);
      const ring = songs.ripples[0] && ringOf(songs.ripples[0]);
      if (!ring) break;
      expect(ring.far).toBeGreaterThan(last);
      expect(ring.bright).toBeGreaterThanOrEqual(0);
      expect(ring.bright).toBeLessThanOrEqual(1);
      last = ring.far;
    }
    expect(last).toBeGreaterThan(1.2);
    songs.advance(2);
    expect(songs.ripples).toHaveLength(0);
  });

  it('is one of only so many, and the latest is always heard', () => {
    for (let i = 0; i < RIPPLES + 2; i++) songs.spread(walk(view, level({ x: 0, y: 1, z: 0 }, view), i * 0.1).at, i % 2 === 0);
    expect(songs.ripples).toHaveLength(RIPPLES);
    expect(apart(songs.ripples[0]!.at, view)).toBeCloseTo((RIPPLES + 1) * 0.1, 3);
  });

  it('only glows, and doesn’t travel, for anybody who asked for less motion', () => {
    songs.spread(view);
    songs.advance(1);
    const early = ringOf(songs.ripples[0]!, true);
    songs.advance(2);
    expect(ringOf(songs.ripples[0]!, true)).toMatchObject({ far: early.far, wide: early.wide });
  });
});

describe('those who are singing', () => {
  it('stay where nobody can see them, and only one of them sings', () => {
    herds.hush = { round: null, far: 0.27 };
    let high = -1;
    const all = live(60, null, () => { high = Math.max(high, ...herds.animals.map((a) => a.up)); });
    expect(high).toBeLessThan(-0.02);
    expect(herds.animals.every((a) => a.under === 1)).toBe(true);
    const calls = all.filter((h) => h.kind === 'call');
    expect(calls.length).toBeGreaterThan(5);
    expect(new Set(calls.map((h) => h.animal))).toEqual(new Set([herds.singer]));
    expect(all.some((h) => h.kind === 'splash')).toBe(false);
  });

  it('swim round whoever has found them, closer and closer', () => {
    live(1);
    const found = walk(herds.singer!.at, level({ x: 0, y: 1, z: 0 }, herds.singer!.at), 0.25).at;
    const ends = [0.27, 0.14].map((far) => {
      herds.hush = { round: found, far };
      live(25, found);
      const all: number[] = [];
      live(20, found, () => all.push(apart(herds.families[0]!.middle, found)));
      return { mean: all.reduce((a, b) => a + b, 0) / all.length, most: Math.max(...all) };
    });
    expect(ends[0]!.mean).toBeCloseTo(0.27, 1);
    expect(ends[1]!.mean).toBeCloseTo(0.14, 1);
    expect(ends[1]!.most).toBeLessThan(0.24);
  });

  it('come up to have a look at whoever is near', () => {
    // How much of the time one of them shows. No two choirs do the same, so this lives with several.
    const shown = (near: boolean) => {
      let up = 0, all = 0;
      for (let i = 0; i < 8; i++) {
        herds.leave();
        live(5, near ? view : null);
        live(70, near ? herds.singer!.at : null, () => { all++; if (herds.singer!.up > 0) up++; });
      }
      return up / all;
    };
    expect(shown(true)).toBeGreaterThan(shown(false) + 0.15);
  });
});

describe('somebody the size of a country', () => {
  const animal = (at: Point, up = -0.05) => ({ at, up, heading: level({ x: 1, y: 0, z: 0 }, at) }) as Animal;
  const family = [0.12, 0.1, 0.22].map((far, i) => animal(walk(view, level({ x: i - 1, y: 1, z: 0 }, view), far).at));
  const begin = (tall: boolean, facing: Point = { x: 0, y: 1, z: 0 }) => {
    rising.begin('giant', 0, view, level(facing, view), sun, stance, family, tall);
    return rising.current!;
  };
  /** Where somebody is in the picture: 0 in the middle, and 1 at the edge. */
  const inPicture = (at: Point, up: number, tall: boolean) => {
    const c = rising.current!;
    const v = viewAt(c);
    const eye = times(walk(c.place, times(v.facing, -1), v.back).at, 1 + v.up);
    const ahead = unit(plus(times(c.place, 1 + v.aim), eye, -1));
    const right = unit(cross(ahead, eye));
    const to = plus(times(at, 1 + up), eye, -1);
    const high = Math.tan(((tall ? 56 : 44) * Math.PI) / 360);
    const wide = high * (tall ? 390 / 844 : 1440 / 900);
    return { x: Math.abs(dot(to, right) / dot(to, ahead) / wide), y: Math.abs(dot(to, cross(right, ahead)) / dot(to, ahead) / high), front: dot(to, ahead) > 0 };
  };
  const play = (each: (age: number) => void) => {
    const moments: (Moment & { at: number })[] = [];
    for (let i = 0; i < 2000; i++) {
      const { moments: now, over } = rising.advance(1 / 60);
      moments.push(...now.map((m) => ({ ...m, at: rising.current!.age })));
      each(rising.current!.age);
      if (over) return moments;
    }
    throw new Error('it never ends');
  };

  for (const tall of [false, true]) {
    describe(tall ? 'on a phone' : 'on a wide screen', () => {
      it('is a secret until it breaks through the clouds', () => {
        begin(tall);
        play((age) => {
          if (age > BREAKS_AT - 0.6) return;
          for (const i of [0, 1, 2]) expect(poseOf(rising.current!, i)!.under).toBeGreaterThan(0.99);
        });
        expect(rising.current!.age).toBeGreaterThanOrEqual(RISING_SECONDS);
      });

      it('leaps right out, one after another, and sings', () => {
        begin(tall);
        const moments = play(() => {});
        const told = (kind: Moment['kind']) => moments.filter((m) => m.kind === kind).map((m) => m.index);
        expect(told('leaves')).toEqual([1, 0, 2]);
        expect(told('lands')).toEqual([1, 0, 2]);
        expect(told('sings')).toEqual([1, 0, 2, 1]);
        expect(moments.find((m) => m.kind === 'leaves')!.at).toBeCloseTo(BREAKS_AT, 0);
      });

      it('is in the picture whenever there is something to see', () => {
        begin(tall);
        const look = (index: number) => { const { at, up } = poseOf(rising.current!, index)!; return inPicture(at, up, tall); };
        play((age) => {
          if (age > BREAKS_AT + 0.3 && age < 10) expect(look(1)).toMatchObject({ front: true });
          if (age > BREAKS_AT + 0.3 && age < 10) { const { x, y } = look(1); expect(Math.max(x, y)).toBeLessThan(0.8); }
          if (age > 8.4 && age < 10.2) { const { x, y } = look(0); expect(Math.max(x, y)).toBeLessThan(0.8); }
          if (age > 10.6 && age < 12.2) { const { x, y } = look(2); expect(Math.max(x, y)).toBeLessThan(0.6); }
        });
        // And it ends with the largest of them right there, out of the clouds.
        const { x, y } = look(1);
        expect(Math.max(x, y)).toBeLessThan(0.4);
        expect(poseOf(rising.current!, 1)!.up).toBeGreaterThan(0.015);
      });

      it('never jumps, and neither does the camera', () => {
        begin(tall);
        const c = rising.current!;
        const all = () => ({ poses: [0, 1, 2].map((i) => poseOf(c, i)!), view: viewAt(c), spin: spinAt(c) });
        let last = all();
        play(() => {
          const now = all();
          now.poses.forEach((p, i) => {
            const q = last.poses[i]!;
            expect([...Object.values(p.at), ...Object.values(p.heading), p.up, p.pitch, p.bank, p.shine].every(Number.isFinite)).toBe(true);
            expect(apart(p.at, q.at)).toBeLessThan(0.008);
            expect(Math.abs(p.up - q.up)).toBeLessThan(0.004);
            expect(dot(p.heading, q.heading)).toBeGreaterThan(0.97);
          });
          expect(dot(now.view.facing, last.view.facing)).toBeGreaterThan(0.9985);
          expect(Math.abs(now.view.back - last.view.back) + Math.abs(now.view.up - last.view.up) + Math.abs(now.view.aim - last.view.aim)).toBeLessThan(0.004);
          expect(Math.abs(now.spin - last.spin)).toBeLessThan(0.03);
          last = now;
        });
      });
    });
  }

  it('turns the sky no further than it has to for a low sun', () => {
    for (const facing of [{ x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: -1 }, { x: 0, y: -1, z: 0.3 }]) {
      const c = begin(false, facing);
      expect(height(view, c.spins[1])).toBeCloseTo(0.18, 2);
      expect(Math.abs(c.spins[1] - c.spins[0])).toBeLessThanOrEqual(Math.PI);
    }
    const [morning, evening] = [false, true].map((late) => spinForSun(view, sun, stance, 0.18, late));
    expect(height(view, morning!)).toBeCloseTo(0.18, 5);
    expect(height(view, evening!)).toBeCloseTo(0.18, 5);
    // The sun is on its way up in one, and on its way down in the other.
    expect(height(view, morning! + 0.05)).toBeGreaterThan(0.18);
    expect(height(view, evening! + 0.05)).toBeLessThan(0.18);
  });

  it('is one still picture for anybody who asked for less motion', () => {
    const c = begin(false);
    const first = viewAt(c, true);
    const spin = spinAt(c, true);
    play(() => {
      expect(viewAt(c, true)).toEqual(first);
      expect(spinAt(c, true)).toBe(spin);
    });
  });

  it('doesn’t go back into hiding when the moment ends', () => {
    herds.hush = { round: view, far: 0.1 };
    live(2, view);
    begin(false);
    herds.led = (a) => poseOf(rising.current!, a.index);
    for (let i = 0; i < 60 * RISING_SECONDS; i++) { rising.advance(1 / 60); if (i % 2) live(1 / 60, view); }
    expect(herds.animals.map((a) => a.under)).toEqual([0, 0, 0]);
    herds.led = null;
    endRising();
    live(0.2, view, () => expect(Math.max(...herds.animals.map((a) => a.under))).toBe(0));
  });

  it('goes on from where it is once the moment is over', () => {
    live(2);
    const { singer } = herds;
    herds.led = (a) => (a === singer ? { at: walk(view, level({ x: 0, y: 1, z: 0 }, view), 0.5).at, up: 0.03 } : null);
    live(0.1);
    herds.led = null;
    herds.goOn(0);
    const before = singer!.at;
    live(1, before);
    expect(apart(before, singer!.at)).toBeLessThan(0.1);
    expect(apart(herds.families[0]!.middle, singer!.at)).toBeLessThan(0.1);
  });
});

describe('looking up at somebody', () => {
  it('keeps a whale in the picture as it leaps, and looks down again afterwards', () => {
    live(1, view);
    const singer = herds.singer!;
    stroll.arrive('giant', singer.at, level({ x: 0, y: 1, z: 0 }, singer.at), 0.62);
    stroll.follow(singer);
    const { aim } = stroll.stance();
    singer.up = 0.17;
    for (let t = 0; t < 3; t += 0.02) stroll.advance(0.02);
    expect(stroll.stance().aim).toBeGreaterThan(aim + 0.07);
    singer.up = 0;
    for (let t = 0; t < 4; t += 0.02) stroll.advance(0.02);
    expect(stroll.stance().aim).toBeCloseTo(aim, 2);
  });
});

describe('The Deep Sky', () => {
  const def = MISSIONS[DEEP_SKY]!;
  const with_ = (...flags: string[]): MissionContext => ({ planets: [aria], selectedId: aria.id, progress: { missionId: DEEP_SKY, status: 'active', planetId: aria.id, flags }, warmth: 1, star: createStar('yellow') });
  const step = (ctx: MissionContext) => def.steps[currentStepIndex(def, ctx)];
  const verses = Array.from({ length: VERSES }, (_, i) => sungFlag(i + 1));

  it('goes from one step to the next as things happen', () => {
    expect(def.requires).toBe('first-footprints');
    expect(step({ ...with_(), planets: [] })?.id).toBe('create');
    expect(step(with_())?.id).toBe('down');
    expect(step(with_('down'))?.id).toBe('follow');
    expect(step(with_('down', 'found'))?.id).toBe('sing');
    expect(step(with_('down', 'found', ...verses))?.id).toBe('sing');
    expect(step(with_('down', 'found', ...verses, 'risen'))?.id).toBe('hello');
    expect(evaluateMission(def, with_('down', 'found', ...verses, 'risen', 'greeted')).status).toBe('active');
    expect(evaluateMission(def, with_('down', 'found', ...verses, 'risen', 'greeted', 'hello')).status).toBe('complete');
  });

  it('always has a button for whatever comes next, until there is only listening left', () => {
    const says = (ctx: MissionContext) => asOf(step(ctx)!.action, ctx)?.label;
    expect([with_(), with_('down'), with_('down', 'found'), with_('down', 'found', sungFlag(1)), with_('down', 'found', ...verses), with_('down', 'found', ...verses, 'risen')].map(says))
      .toEqual(['Go down', 'Follow it', 'Sing back', 'Sing back', 'Listen', 'Say hello']);
    expect(says(with_('down', 'found', ...verses, 'risen', 'greeted'))).toBeUndefined();
  });

  it('gives nobody away before they have come up, on that world and no other', () => {
    const { progress } = with_('down', 'found');
    expect(isStillSecret(progress, aria.id)).toBe(true);
    expect(isStillSecret(progress, 'another')).toBe(false);
    expect(isStillSecret({ ...progress, flags: [...progress.flags, 'risen'] }, aria.id)).toBe(false);
    expect(isStillSecret({ ...progress, status: 'complete' }, aria.id)).toBe(false);
  });
});

describe('the pages of the field guide', () => {
  it('each have an outline of their own', () => {
    const all = PAGES.map((p) => outlineOf(p.id));
    expect(all.every((d) => d.length > 80)).toBe(true);
    expect(new Set(all).size).toBe(PAGES.length);
  });

  it('know where anybody like that lives', () => {
    const p = choir();
    expect(homesOf('sky-whale', [aria, p])).toEqual([{ planet: p, nest: 0 }]);
    expect(homesOf('lanternhorn', [aria, p])).toEqual([]);
    // Not while they are still in the egg.
    expect(homesOf('sky-whale', [{ ...p, nests: [createNest('skywhale', view)] }])).toEqual([]);
  });
});
