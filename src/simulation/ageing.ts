/**
 * A star growing old. There are two such stories, and each part of them starts only when it is asked for,
 * and like a moon breaking up it runs in real time.
 *
 * One like our Sun swells twice, and each time its warm zone sweeps further out. Then it breathes
 * out its outer layers as a glowing cloud, and a tiny white star is all that is left of it.
 *
 * A giant swells once, from blue to red, and hardly shines any brighter for it. Then it goes out.
 */
import { clamp, lerp, smoothstep } from '../utils/math';
import { GIANT_AT_ITS_LARGEST, createStar, heatStar, isAlone, isDarkSun, starWarmth, type Star, type StarType } from './stars';

export type Stage = 'amber' | 'red' | 'cloud' | 'swell' | 'gone';
/** The last of a giant's light, on its way from red to nothing. */
export type Look = StarType | 'ember';

interface Part {
  to: (from: Star) => Star;
  seconds: number;
  change: readonly [number, number];
  /** The colours it passes through, and by when it has each of them. Left out, it goes straight to its last. */
  colours?: readonly (readonly [Look, from: number, by: number])[];
}
const always = (star: Star) => () => star;
/** The same system round another first star. */
const swapped = ({ others, vanishing }: Star, star: Star): Star => ({ ...star, ...(others && { others }), ...(vanishing && { vanishing }) });

/** What the star turns into, how long there is to watch, and when in that time it changes, in seconds. */
const STAGES: Record<Stage, Part> = {
  amber: { to: always({ type: 'red-giant', size: 10 }), seconds: 8.4, change: [1.6, 7.2] },
  red: { to: always({ type: 'red-giant', size: 90 }), seconds: 8.4, change: [1.6, 7.2] },
  cloud: { to: always(createStar('white-dwarf')), seconds: 26, change: [9.5, 17.5] },
  swell: {
    // As warm as before: a blue giant cools as it swells, so there is more of it to shine but each part shines less.
    to: (from) => swapped(from, { ...GIANT_AT_ITS_LARGEST, warmth: starWarmth(from) }), seconds: 11.6, change: [2.6, 9.8],
    // By way of white and gold, as hot metal does when it cools. Straight from blue to red would pass through pink.
    colours: [['white', 2.6, 4.6], ['yellow', 4.6, 6.8], ['red-giant', 6.8, 9.8]],
  },
  gone: {
    // Nothing is falling in yet, so there is no ring to see it by.
    to: (from) => swapped(from, { type: 'black-hole', size: createStar('black-hole').size }), seconds: 27.5, change: [5.4, 11],
    colours: [['ember', 1.6, 5.4], ['black-hole', 5.4, 10.4]],
  },
};
/** The parts that call for worlds to be moved. Time waits for whoever has to move them. */
const CALLING: ReadonlySet<Stage> = new Set(['amber', 'red']);
const OF_A_GIANT: ReadonlySet<Stage> = new Set(['swell', 'gone']);
/** Anyone who has seen it before can bring the interface back after this long. */
export const SKIPPABLE_AFTER = 5;
/** A star that has lost its outer layers has less of a hold, and every orbit widens. */
export const LOOSER = 1.6;

/** When the cloud sets off, when it reaches the worlds, and when the view goes in among them and comes away again. */
export const CLOUD = { leaves: 3.4, arrives: 14.6, close: 2.8, back: 20.6 } as const;

/** When a giant's thin veil sets off and has thinned out to nothing, and when the view goes to see a world it warmed, and comes back. */
export const VEIL = { leaves: 5.8, gone: 15 } as const;
export const VISIT = { close: 14.4, back: 22.6 } as const;
/** How long a world keeps its warmth once its star has gone out: until there is somebody there to see it go. */
const CHILLS = [17.4, 21.8] as const;
/** Nothing has changed by then for as long as it takes to see that nothing has. After that, time hurries a little. */
const STILL_GOING = [11, 13] as const;

/** The giant of The Vanishing Star, at each point of its life. */
export const giantIs = (star: Star): 'blue' | 'red' | 'dark' | null =>
  !star.vanishing || isAlone(star) ? null : star.type === 'blue-giant' ? 'blue' : star.type === 'red-giant' ? 'red' : isDarkSun(star) ? 'dark' : null;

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
  /** Which colour the star is turning just now, and how much of what is left of the way there it goes in this frame. Null when it goes straight to its last. */
  colour: { look: Look; share: number } | null = null;
  /** Living worlds are waiting to be looked after. The climate holds its breath, so none of them comes to look the worse for it. */
  sheltering = false;
  /** The view that gathers in every world round the white star, by its number in the interface. */
  hearth = -1;
  private told = 0;

  begin(stage: Stage, from: Star, leadId: string | null) {
    this.current = { stage, age: 0, from, to: STAGES[stage].to(from), leadId, changed: false };
    this.told = 0;
  }

  private along(age: number) {
    const [start, end] = STAGES[this.current!.stage].change;
    return smoothstep(start, end, age);
  }

  advance(real: number): Cue {
    const c = this.current;
    this.share = this.colour = null;
    if (!c) return QUIET;
    const { change: [start], seconds, colours } = STAGES[c.stage];
    const before = c.age;
    c.age += real;
    const was = this.along(before);
    const now = this.along(c.age);
    const passes = (at: number) => before < at && c.age >= at;
    if (colours) {
      const [look, from, by] = colours.findLast(([, at]) => c.age >= at) ?? colours[0]!;
      const [then, here] = [before, c.age].map((t) => clamp((t - from) / (by - from), 0, 1)) as [number, number];
      this.colour = { look, share: then >= 1 ? 1 : (here - then) / (1 - then) };
    }
    const changing = passes(start);
    if (changing) c.changed = true;
    if (c.age >= start && was < 1) this.share = clamp((now - was) / (1 - was), 0, 1);
    let star: Star | null = null;
    // Ten times a second is plenty for the climate and the warm zone.
    if (this.share !== null && (changing || now >= 1 || c.age - this.told >= 0.1)) {
      this.told = c.age;
      star = now >= 1 ? c.to : heatStar(c.to, Math.exp(lerp(Math.log(starWarmth(c.from)), Math.log(starWarmth(c.to)), now)));
    }
    const visit = c.stage === 'cloud' ? CLOUD : c.stage === 'gone' ? VISIT : null;
    const view = !visit ? null : passes(visit.close) ? 'close' : passes(visit.back) ? 'back' : null;
    return { star, changing, view, over: c.age >= seconds };
  }

  /** The warm zone is on the move, and worlds will have to follow it. */
  get calling() {
    return !!this.current && CALLING.has(this.current.stage);
  }

  /** This is the giant's story, which is about how little else changes. */
  get ofGiant() {
    return !!this.current && OF_A_GIANT.has(this.current.stage);
  }

  /** How fast time goes meanwhile. Null while it waits. */
  get pace() {
    const c = this.current;
    return !this.ofGiant ? null : c!.stage === 'gone' ? lerp(1, 2, smoothstep(...STILL_GOING, c!.age)) : 1;
  }

  /** How far a giant has gone out, 0–1. Null when none is about to. */
  get out() {
    const c = this.current;
    return c?.stage === 'gone' ? this.along(c.age) : null;
  }

  /** How warm worlds still look. They hold on to their warmth for a while, so there is time to go and see. */
  keptWarm(warmth: number) {
    const c = this.current;
    if (c?.stage !== 'gone') return warmth;
    return Math.exp(lerp(Math.log(starWarmth(c.from)), Math.log(starWarmth(c.to)), smoothstep(...CHILLS, c.age)));
  }

  /** The star's last deep breaths, as a share of its size. They come slower and deeper until it lets go. */
  get throb() {
    const c = this.current;
    if (c?.stage !== 'cloud') return 0;
    const deep = smoothstep(0, 3, c.age) * smoothstep(12, 8, c.age);
    return deep * 0.055 * Math.sin(c.age * 3.1);
  }

  /** How far the cloud has rolled: 0 at the star, 1 at the worlds, and on past them. A giant's veil only gets to 1. */
  get rolled() {
    const c = this.current;
    if (c?.stage === 'gone') return clamp((c.age - VEIL.leaves) / (VEIL.gone - VEIL.leaves), 0, 1) ** 0.8;
    if (c?.stage !== 'cloud' || c.age < CLOUD.leaves) return 0;
    return ((c.age - CLOUD.leaves) / (CLOUD.arrives - CLOUD.leaves)) ** 1.45;
  }

  /** How brightly it glows as it goes. */
  get glowing() {
    const c = this.current;
    // Next to nothing: most of a star that goes out this way never leaves.
    if (c?.stage === 'gone') return 0.2 * smoothstep(VEIL.leaves, VEIL.leaves + 2.2, c.age) * smoothstep(VEIL.gone, VEIL.leaves + 3, c.age);
    return c?.stage === 'cloud' ? smoothstep(CLOUD.leaves, CLOUD.leaves + 1.6, c.age) * smoothstep(21.5, 16, c.age) : 0;
  }

  /** How much of the cloud has settled in the sky, while it is on its way there. */
  get settled() {
    const c = this.current;
    return c?.stage === 'cloud' ? smoothstep(13, 20.5, c.age) : null;
  }

  finish() {
    this.current = null;
    this.share = this.colour = null;
  }

  reset() {
    this.finish();
    this.sheltering = false;
    this.hearth = -1;
  }
}
export const ageing = new Ageing();
