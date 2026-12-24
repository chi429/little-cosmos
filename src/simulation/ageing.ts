/**
 * A star growing old. It swells twice, and each time its warm zone sweeps further out. Then it breathes
 * out its outer layers as a glowing cloud, and a tiny white star is all that is left of it. Each part
 * starts only when it is asked for, and like a moon breaking up it runs in real time.
 */
import { clamp, lerp, smoothstep } from '../utils/math';
import { createStar, heatStar, isAlone, starWarmth, type Star } from './stars';

export type Stage = 'amber' | 'red' | 'cloud';

/** What the star turns into, how long there is to watch, and when in that time it changes, in seconds. */
const STAGES: Record<Stage, { to: Star; seconds: number; change: readonly [number, number] }> = {
  amber: { to: { type: 'red-giant', size: 10 }, seconds: 8.4, change: [1.6, 7.2] },
  red: { to: { type: 'red-giant', size: 90 }, seconds: 8.4, change: [1.6, 7.2] },
  cloud: { to: createStar('white-dwarf'), seconds: 26, change: [9.5, 17.5] },
};
/** Anyone who has seen it before can bring the interface back after this long. */
export const SKIPPABLE_AFTER = 5;
/** A star that has lost its outer layers has less of a hold, and every orbit widens. */
export const LOOSER = 1.6;

/** When the cloud sets off, when it reaches the worlds, and when the view goes in among them and comes away again. */
export const CLOUD = { leaves: 3.4, arrives: 14.6, close: 2.8, back: 20.6 } as const;

/** Stars like our Sun do this, and the story is about one by itself. Anything hotter would have a warm zone further out than a red giant's to begin with. */
export const canGrowOld = (star: Star) => isAlone(star) && (star.type === 'yellow' || star.type === 'orange') && starWarmth(star) <= 1.6;

export interface Moment {
  stage: Stage;
  age: number;
  from: Star;
  to: Star;
  /** The world the cloud is watched from. */
  leadId: string | null;
  /** The change has started, so there is no going back to how things were. */
  changed: boolean;
}

/** What has to happen outside, in the frame that it should. */
export interface Cue {
  /** The star as it is by now, if it has changed enough to matter. */
  star: Star | null;
  /** The change is starting. */
  changing: boolean;
  /** Time for the view to go in close, or to come away. */
  view: 'close' | 'back' | null;
  over: boolean;
}
const QUIET: Cue = { star: null, changing: false, view: null, over: false };

class Ageing {
  current: Moment | null = null;
  /** How much of what is left of the change happens in this frame, so that everything keeps step with it. Null at other times. */
  share: number | null = null;
  /** Living worlds are waiting to be looked after. The climate holds its breath, so none of them comes to look the worse for it. */
  sheltering = false;
  /** The view that gathers in every world round the white star, by its number in the interface. */
  hearth = -1;
  private told = 0;

  begin(stage: Stage, from: Star, leadId: string | null) {
    this.current = { stage, age: 0, from, to: STAGES[stage].to, leadId, changed: false };
    this.told = 0;
  }

  private along(age: number) {
    const [start, end] = STAGES[this.current!.stage].change;
    return smoothstep(start, end, age);
  }

  advance(real: number): Cue {
    const c = this.current;
    this.share = null;
    if (!c) return QUIET;
    const { change: [start], seconds } = STAGES[c.stage];
    const before = c.age;
    c.age += real;
    const was = this.along(before);
    const now = this.along(c.age);
    const passes = (at: number) => before < at && c.age >= at;
    const changing = passes(start);
    if (changing) c.changed = true;
    if (c.age >= start && was < 1) this.share = clamp((now - was) / (1 - was), 0, 1);
    let star: Star | null = null;
    // Ten times a second is plenty for the climate and the warm zone.
    if (this.share !== null && (changing || now >= 1 || c.age - this.told >= 0.1)) {
      this.told = c.age;
      star = now >= 1 ? c.to : heatStar(c.to, Math.exp(lerp(Math.log(starWarmth(c.from)), Math.log(starWarmth(c.to)), now)));
    }
    const view = c.stage !== 'cloud' ? null : passes(CLOUD.close) ? 'close' : passes(CLOUD.back) ? 'back' : null;
    return { star, changing, view, over: c.age >= seconds };
  }

  /** The star's last deep breaths, as a share of its size. They come slower and deeper until it lets go. */
  get throb() {
    const c = this.current;
    if (c?.stage !== 'cloud') return 0;
    const deep = smoothstep(0, 3, c.age) * smoothstep(12, 8, c.age);
    return deep * 0.055 * Math.sin(c.age * 3.1);
  }

  /** How far the cloud has rolled: 0 at the star, 1 at the worlds, and on past them. */
  get rolled() {
    const c = this.current;
    if (c?.stage !== 'cloud' || c.age < CLOUD.leaves) return 0;
    return ((c.age - CLOUD.leaves) / (CLOUD.arrives - CLOUD.leaves)) ** 1.45;
  }

  /** How brightly it glows as it goes. */
  get glowing() {
    const c = this.current;
    return c?.stage === 'cloud' ? smoothstep(CLOUD.leaves, CLOUD.leaves + 1.6, c.age) * smoothstep(21.5, 16, c.age) : 0;
  }

  /** How much of the cloud has settled in the sky, while it is on its way there. */
  get settled() {
    const c = this.current;
    return c?.stage === 'cloud' ? smoothstep(13, 20.5, c.age) : null;
  }

  finish() {
    this.current = null;
    this.share = null;
  }

  reset() {
    this.finish();
    this.sheltering = false;
    this.hearth = -1;
  }
}
export const ageing = new Ageing();
