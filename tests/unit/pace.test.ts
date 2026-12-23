import { describe, expect, it } from 'vitest';
import { Pace, type Change } from '../../src/scene/pace';

/** Plays a computer for some seconds. It is told how sharp the picture is, and whether it is in Light, and says how long a frame takes. */
function play(seconds: number, frame: (sharpness: number, light: boolean) => number, { auto = true, light = false, work = 0.015 } = {}) {
  let pace = new Pace();
  let sharpness = 1;
  const log: { at: number; change: Change }[] = [];
  for (let at = 0; at < seconds;) {
    const length = frame(sharpness, light);
    at += length;
    const change = pace.frame(length, work, auto && !light);
    if (!change) continue;
    log.push({ at, change });
    if (change === 'light') {
      light = true;
      sharpness = 1;
      pace = new Pace();
    } else sharpness = change.sharpness;
  }
  return { log, sharpness, light };
}
/** Rounds up to whole frames of a 60 Hz screen, as a browser does. */
const shown = (length: number) => Math.ceil(length * 60 - 1e-6) / 60;

describe('keeping things moving on slow computers', () => {
  it('leaves a computer that keeps up alone, at 60 or 120 frames a second', () => {
    expect(play(120, () => 1 / 60).log).toEqual([]);
    expect(play(120, () => 1 / 120).log).toEqual([]);
  });

  it('pays no attention to the odd long frame, or to having been away', () => {
    let n = 0;
    expect(play(60, () => (++n % 40 === 0 ? 0.2 : 1 / 60)).log).toEqual([]);
    n = 0;
    expect(play(60, () => (++n % 200 === 0 ? 5 : 1 / 60)).log).toEqual([]);
  });

  it('gives up pixels within a few seconds when that is enough', () => {
    const { log, sharpness, light } = play(8, (s) => shown(0.012 + 0.012 * s));
    expect(sharpness).toBeLessThan(1);
    expect(light).toBe(false);
    expect(log[0]!.at).toBeLessThan(4);
  });

  it('goes all the way to Light within ten seconds when it is not', () => {
    const { log, light } = play(30, (s, light) => (light ? 1 / 60 : shown(0.03 + 0.02 * s)));
    expect(light).toBe(true);
    expect(log.find((l) => l.change === 'light')!.at).toBeLessThan(10);
  });

  it('never leaves High when that was asked for by name', () => {
    expect(play(60, () => 0.05, { auto: false }).light).toBe(false);
  });

  it('gives the pixels back when a browser is only holding frames back to save battery', () => {
    const { sharpness, light } = play(60, () => 1 / 30, { work: 0.003 });
    expect(sharpness).toBe(1);
    expect(light).toBe(false);
  });

  it('tries for more after a while, but not over and over', () => {
    const { log } = play(300, (s) => shown(s > 0.5 ? 0.03 : 0.012));
    const changes = log.map((l) => (l.change as { sharpness: number }).sharpness);
    expect(changes.length).toBeLessThanOrEqual(5);
    expect(changes.at(-1)).toBe(0.5);
  });

  it('gets its pixels back once whatever slowed it down is over', () => {
    let t = 0;
    const { sharpness } = play(90, () => { const f = t < 10 ? 0.025 : 1 / 60; t += f; return shown(f); }, { auto: false });
    expect(sharpness).toBe(1);
  });
});
