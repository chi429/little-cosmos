import { describe, expect, it } from 'vitest';
import { MAX_THROWN, CometThrower } from '../../src/simulation/comets';
import { createPlanet } from '../../src/simulation/planetFactory';
import { FIRST_WAIT, VISIT_SECONDS, VisitorTracker, WAIT, skyFor, type VisitorKind } from '../../src/simulation/visitors';

const calm = { quiet: false, sky: 'maris', starRadius: 2.15 };
const long = (p: { x: number; y: number; z: number }) => Math.hypot(p.x, p.y, p.z);

/** Plays until something happens, or for this many seconds. */
function play(v: VisitorTracker, seconds: number, how: { quiet?: boolean; sky?: string | null } = {}, speed = 1) {
  for (let t = 0; t < seconds; t += 0.1) {
    const event = v.advance(0.1, speed, { ...calm, ...how });
    if (event) return { event, after: t };
  }
  return null;
}

describe('visitors', () => {
  it('come by themselves, a comet first, and leave again', () => {
    const v = new VisitorTracker();
    const came = play(v, 200)!;
    expect(came.event).toBe('arrived');
    expect(came.after).toBeCloseTo(FIRST_WAIT, 0);
    expect(v.current!.kind).toBe('comet');
    expect(play(v, 200)!.after).toBeCloseTo(VISIT_SECONDS.comet, 0);
    expect(v.current).toBeNull();
    expect(v.wait).toBeGreaterThanOrEqual(WAIT[0]);
    expect(v.wait).toBeLessThanOrEqual(WAIT[1]);
  });

  it('all come back: every kind is seen once before any is seen twice', () => {
    const v = new VisitorTracker();
    const seen: VisitorKind[] = [];
    while (seen.length < 9) if (play(v, 400)?.event === 'arrived') seen.push(v.current!.kind);
    for (let i = 0; i < 9; i += 3) expect(new Set(seen.slice(i, i + 3)).size).toBe(3);
  });

  it('wait while something else has the player’s attention, and while time is paused', () => {
    const v = new VisitorTracker();
    expect(play(v, 300, { quiet: true })).toBeNull();
    expect(play(v, 300, {}, 0)).toBeNull();
    expect(v.wait).toBe(FIRST_WAIT);
  });

  it('never send shooting stars to a sky that has no air', () => {
    const v = new VisitorTracker();
    const seen = new Set<VisitorKind>();
    for (let i = 0; i < 12; i++) if (play(v, 400, { sky: null })?.event === 'arrived') seen.add(v.current!.kind);
    expect([...seen].sort()).toEqual(['comet', 'lost-world']);
  });

  it('stay clear of the star, whatever its size, and fade in and out', () => {
    for (const kind of ['comet', 'lost-world'] as const)
      for (const starRadius of [0.9, 2.15, 6])
        for (let seed = 1; seed < 30; seed++) {
          const v = new VisitorTracker();
          v.begin(kind, { seed, starRadius });
          expect(v.current!.shine).toBe(0);
          let brightest = 0;
          while (v.current) {
            expect(long(v.current)).toBeGreaterThan(starRadius * 1.25);
            expect(Number.isFinite(long(v.current.velocity))).toBe(true);
            brightest = Math.max(brightest, v.current.shine);
            v.advance(1, 1, { ...calm, starRadius });
          }
          expect(brightest).toBe(1);
        }
  });

  it('pick the sky of the chosen world, or else the liveliest one', () => {
    const maris = createPlanet('ocean', { id: 'maris', atmosphere: 0.5, life: 0 });
    const nova = createPlanet('rocky', { id: 'nova', atmosphere: 0.4, life: 1 });
    const bare = createPlanet('rocky', { id: 'bare', atmosphere: 0.02 });
    const giant = createPlanet('gas', { id: 'giant' });
    expect(skyFor([maris, nova, bare, giant], 'maris')).toBe('maris');
    expect(skyFor([maris, nova, bare, giant], 'bare')).toBe('nova');
    expect(skyFor([bare, giant], 'giant')).toBeNull();
  });
});

describe('comets of your own', () => {
  const flick = (t: CometThrower, by = { x: 0.5, z: 0 }) => {
    t.hold({ x: -20, y: 0, z: 12 });
    for (let i = 1; i <= 12; i++) {
      t.moveTo({ x: -20 + by.x * i, y: 0, z: 12 + by.z * i });
      t.advance(0, 1 / 60, 2.15); // even while time is paused
    }
    return t.release()!;
  };

  it('fly off the way they were flicked, at a sensible speed however hard', () => {
    for (const x of [0.05, 0.5, 5]) {
      const c = flick(new CometThrower(), { x, z: 0 });
      expect(c.held).toBe(false);
      expect(long(c.velocity)).toBeGreaterThan(4);
      expect(long(c.velocity)).toBeLessThan(18);
      if (x > 0.1) expect(c.velocity.x).toBeGreaterThan(Math.abs(c.velocity.z));
    }
  });

  it('are bent round by the star, and gone in the end', () => {
    const t = new CometThrower();
    const c = flick(t);
    const heading = Math.atan2(c.velocity.z, c.velocity.x);
    let turned = 0;
    for (let s = 0; s < 90 && t.comets.length; s += 1 / 30) {
      t.advance(1 / 30, 1 / 30, 2.15);
      expect(Number.isFinite(long(c))).toBe(true);
      turned = Math.max(turned, Math.abs(Math.atan2(c.velocity.z, c.velocity.x) - heading));
    }
    expect(turned).toBeGreaterThan(0.5);
    expect(t.comets).toHaveLength(0);
  });

  it('make way for new ones, each drawn in a place of its own', () => {
    const t = new CometThrower();
    for (let i = 0; i < 12; i++) {
      flick(t, { x: 0.3, z: 0.2 });
      t.advance(0.05, 0.05, 2.15);
      expect(new Set(t.comets.map((c) => c.slot)).size).toBe(t.comets.length);
      expect(t.comets.filter((c) => c.fading === null).length).toBeLessThanOrEqual(MAX_THROWN);
    }
  });
});
