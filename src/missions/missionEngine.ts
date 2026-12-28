/**
 * Missions are lists of conditions on the universe. The current step is simply
 * the first unmet condition, so progress follows what the player has really
 * built, and slips back if they undo it.
 */
import type { Star } from '../simulation/stars';
import type { Planet, PlanetType } from '../types/planet';

export type MissionAction = 'create-world' | 'select-world' | 'add-water' | 'thicken-air' | 'seed-life' | 'show-moons' | 'cast-shadow' | 'show-night'
  | 'add-moon' | 'open-camera' | 'play-music' | 'tune-world' | 'young-star' | 'age-star' | 'carry-world'
  | 'go-down' | 'tap-egg' | 'say-hello' | 'follow-home' | 'follow-song' | 'sing-back'
  | 'watch-sky' | 'find-star' | 'lift-star' | 'keep-star'
  | 'two-stars' | 'find-hole' | 'give-world';
/** Something a mission gives that isn't a kind of world. */
export type Gift = 'comets' | 'sky' | 'eggs' | 'pocket';
export type ControlHighlight = 'distance' | 'eccentricity' | 'terraform' | 'water' | 'moons' | null;

export interface MissionProgress {
  missionId: string;
  status: 'idle' | 'active' | 'complete';
  /** The world this mission is about, once it exists. */
  planetId: string | null;
  /** One-off things the player has done, e.g. "selected". */
  flags: string[];
}

export interface MissionContext {
  planets: readonly Planet[];
  selectedId: string | null;
  progress: MissionProgress;
  /** The star's warmth; see surfaceTemperature. */
  warmth: number;
  star: Star;
}

export interface StepAction {
  kind: MissionAction;
  label: string;
  /** For everything that is left, rather than the next one. */
  all?: boolean;
}

export interface MissionStep {
  id: string;
  label: string;
  objective: string | ((ctx: MissionContext) => string);
  hint: (ctx: MissionContext) => string;
  isComplete: (ctx: MissionContext) => boolean;
  /** 0–1 within the step, when it takes time. */
  progress?: (ctx: MissionContext) => number;
  action?: StepAction | ((ctx: MissionContext) => StepAction | undefined);
  highlight?: ControlHighlight;
  /** The world this step is about, when it isn't the mission's main one. */
  about?: string;
  /** A world this one is to be brought into time with. It catches from further off. */
  partner?: { id: string; side: 'inside' | 'outside' };
  /** The range to aim for on the highlighted slider. */
  target?: (ctx: MissionContext) => readonly [number, number] | undefined;
  /** Can be done while time is paused. */
  timeless?: boolean;
  /** Set when reached; the step then stays complete. */
  latch?: boolean;
}

export interface MissionDefinition {
  id: string;
  title: string;
  summary: string;
  /** The summary in a few words, for phones. */
  teaser: string;
  beginLabel: string;
  /** Mission that has to be finished first. */
  requires?: string;
  /** The mission's worlds, placed to suit the star's warmth and whatever is there already. */
  createWorlds: (warmth: number, planets: readonly Planet[]) => Planet[];
  /** The one it is mostly about, if that isn't the first. */
  mainWorld?: string;
  steps: MissionStep[];
  rewards: { unlocks: PlanetType[]; gift?: Gift; discovery: string };
  completion: { title: string; body: string; after: string };
  /** Its ending is about the whole system, so the view stays where it is. */
  wide?: boolean;
}

export const createProgress = (missionId: string): MissionProgress => ({
  missionId,
  status: 'idle',
  planetId: null,
  flags: [],
});

/** What a step says or offers, whether or not it depends on how things are. */
export const asOf = <T extends string | StepAction | undefined>(v: T | ((ctx: MissionContext) => T), ctx: MissionContext): T =>
  typeof v === 'function' ? v(ctx) : v;

export const missionPlanet = (ctx: MissionContext) =>
  ctx.planets.find((p) => p.id === ctx.progress.planetId) ?? null;

const stepDone = (step: MissionStep, ctx: MissionContext) =>
  (step.latch && ctx.progress.flags.includes(step.id)) || step.isComplete(ctx);

export function currentStepIndex(def: MissionDefinition, ctx: MissionContext): number {
  if (ctx.progress.status === 'complete') return def.steps.length;
  const i = def.steps.findIndex((s) => !stepDone(s, ctx));
  return i === -1 ? def.steps.length : i;
}

/** Latch flags and detect completion. Returns the same object if unchanged. */
export function evaluateMission(def: MissionDefinition, ctx: MissionContext): MissionProgress {
  if (ctx.progress.status !== 'active') return ctx.progress;
  const index = currentStepIndex(def, ctx);
  const flags = def.steps
    .slice(0, index)
    .filter((s) => s.latch && !ctx.progress.flags.includes(s.id))
    .map((s) => s.id);
  if (index >= def.steps.length)
    return { ...ctx.progress, status: 'complete', flags: [...ctx.progress.flags, ...flags] };
  return flags.length ? { ...ctx.progress, flags: [...ctx.progress.flags, ...flags] } : ctx.progress;
}
