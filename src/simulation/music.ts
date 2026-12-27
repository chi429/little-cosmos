/**
 * What each world plays as it goes round. Every note belongs to one five-note
 * scale, so nothing anybody builds can sound wrong. Halving a lap always lifts
 * a world by the same three steps, which is why worlds that keep time also
 * sound as if they belong together.
 */
import type { Planet, PlanetType, Voice } from '../types/planet';
import { clamp, seeded } from '../utils/math';
import { HOME, orbitalPeriod } from './orbitalPhysics';
import type { Body } from './runtime';

const TAU = Math.PI * 2;
export const NOTES_PER_LAP = 8;
/** Seconds between notes past which a world hums instead, at normal speed. That is about 5 AU. */
export const HUM_AFTER = 110;
/** Real seconds from one hum to the next. They overlap, so it never quite stops. */
export const HUM_EVERY = 11;

/** C, D, E, G and A, counted up from a low C. */
const SCALE = [0, 2, 4, 7, 9] as const;
const LOW_C = 65.406;
/** The name of a step's note, for anyone who can't see how high it sits. */
export const noteName = (step: number) => ['C', 'D', 'E', 'G', 'A'][((step % 5) + 5) % 5]!;
export const hertz = (step: number) => LOW_C * 2 ** (Math.floor(step / SCALE.length) + SCALE[((step % SCALE.length) + SCALE.length) % SCALE.length]! / 12);
const TOP_STEP = 20;
const LOWEST_TUNE = 4;
const QUICKEST = orbitalPeriod(HOME);

type Lapper = Pick<Planet, 'distance' | 'orbitSpeed'>;
export const noteEvery = (p: Lapper) => orbitalPeriod(p.distance, p.orbitSpeed) / NOTES_PER_LAP;
export const hums = (p: Lapper) => noteEvery(p) > HUM_AFTER;
/** The step of the scale a world's tune is built on: quick worlds high, slow ones deep. */
export function homeStep(p: Lapper): number {
  const doublings = Math.log2(orbitalPeriod(p.distance, p.orbitSpeed) / QUICKEST);
  if (hums(p)) return doublings > 10 ? 0 : doublings > 7.4 ? 3 : 5;
  // Nudged off the half, so a pair that keeps time never rounds two different ways.
  return clamp(Math.round(TOP_STEP - 3 * doublings + 0.013), LOWEST_TUNE, TOP_STEP + 3);
}

/** Tunes for one lap, in steps above home. They all start at home and lean back towards it. */
const TUNES = [
  [0, 2, 4, 2, 1, 3, 2, 1],
  [0, 1, 3, 4, 3, 1, 2, 1],
  [0, 4, 2, 3, 1, 2, -1, 1],
  [0, 3, 1, 4, 2, 5, 3, 1],
  [0, -1, 1, 3, 2, 4, 1, 2],
] as const;
/** The lowest and highest a tune can go, in steps from home. */
export const TUNE_RANGE = [-1, 5] as const;
/** How firmly each note of a lap is played. */
export const ACCENTS = [1, 0.5, 0.68, 0.5, 0.84, 0.5, 0.68, 0.58] as const;

export const VOICES: Record<PlanetType, Voice> = {
  rocky: 'wood', dwarf: 'wood',
  ocean: 'bell', lantern: 'bell',
  bloom: 'harp', reef: 'harp', crystal: 'crystal',
  ice: 'glass', aurora: 'glass',
  gas: 'horn', 'hot-jupiter': 'horn', 'super-saturn': 'horn', 'ice-giant': 'horn', pearl: 'horn',
};

export const VOICE_LABELS: Record<Voice, string> = { wood: 'Wood', bell: 'Bell', harp: 'Harp', glass: 'Glass', horn: 'Horn', crystal: 'Crystal' };

type Player = Pick<Planet, 'type' | 'seed' | 'voice' | 'tune' | 'distance' | 'orbitSpeed'>;
/** Whether the player has given this world music of its own. */
export const isTuned = (p: Pick<Planet, 'voice' | 'tune'>) => p.voice !== null || p.tune !== null;
export const voiceOf = (p: Pick<Planet, 'type' | 'voice'>): Voice => p.voice ?? VOICES[p.type];
export const tuneOf = (p: Pick<Planet, 'seed' | 'tune'>): readonly number[] => p.tune ?? TUNES[Math.floor(seeded(p.seed, 90) * TUNES.length)]!;
/** One note of a world's lap, as a step of the scale. Distance still decides how high or deep the whole tune sits. */
export const stepOf = (p: Player, beat: number) => (hums(p) ? LOWEST_TUNE : homeStep(p)) + tuneOf(p)[beat % NOTES_PER_LAP]!;

/** A new tune that wanders up and down, starting from home and ending close to it. */
export function randomTune(random: () => number = Math.random): number[] {
  const [low, high] = TUNE_RANGE;
  let at = 0;
  return Array.from({ length: NOTES_PER_LAP }, (_, i) => {
    if (i === 0) return 0;
    if (i === NOTES_PER_LAP - 1) return [1, 0, 2].filter((n) => n !== at).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]!;
    // Mostly small steps, now and then a leap, and never the same note twice running.
    const leap = (random() < 0.28 ? 3 : random() < 0.5 ? 2 : 1) * (random() < 0.5 ? -1 : 1);
    const to = at + leap;
    return (at = to < low || to > high ? at - leap : to);
  });
}

export interface Note {
  planetId: string;
  voice: Voice | 'hum' | 'chime';
  step: number;
  /** How firmly it is played, 0–1. */
  force: number;
  /** Which of the lap's notes it is. */
  beat: number;
}

/** A pulse of light on an orbit, set off by a note. */
export interface Ripple {
  /** Where on the orbit it began, as an eccentric anomaly. */
  at: number;
  age: number;
  force: number;
  /** A hum swells and fades in place, rather than running along. */
  slow: boolean;
  /** Which of the lap's notes it is. */
  beat: number;
}
export const RIPPLES = 3;
export const RIPPLE_SECONDS = 2.6;

export class OrbitMusic {
  private readonly beats = new Map<string, number>();
  private readonly hummed = new Map<string, number>();
  /** How far through its tune a distant world has got. It would take years at the pace it goes round. */
  private readonly along = new Map<string, number>();
  readonly ripples = new Map<string, Ripple[]>();
  /** When the music starts, every world plays its first note in turn, from the star outwards. */
  private opening: { id: string; wait: number }[] = [];
  private wasOn = false;

  /** Returns the notes due in this frame. `moving` is false while time stands still. */
  advance(planets: readonly Planet[], bodies: ReadonlyMap<string, Pick<Body, 'phase' | 'anomaly'>>, on: boolean, moving: boolean, real: number): Note[] {
    const notes: Note[] = [];
    for (const list of this.ripples.values()) {
      for (const r of list) r.age += real;
      while (list.length && list[0]!.age > (list[0]!.slow ? HUM_EVERY : RIPPLE_SECONDS)) list.shift();
    }
    if (on && !this.wasOn)
      this.opening = planets.filter((p) => !hums(p)).sort((a, b) => noteEvery(a) - noteEvery(b)).map((p, i) => ({ id: p.id, wait: 0.35 + i * 0.24 }));
    this.wasOn = on;
    this.opening = on ? this.opening.filter((o) => (o.wait -= real) > 0 || !this.open(o.id, planets, bodies, notes)) : [];
    for (const p of planets) {
      const b = bodies.get(p.id);
      if (!b) continue;
      const beat = Math.floor((b.phase / TAU) * NOTES_PER_LAP) % NOTES_PER_LAP;
      const last = this.beats.get(p.id);
      this.beats.set(p.id, beat);
      if (!on) { this.hummed.delete(p.id); continue; }
      if (hums(p)) {
        const waited = (this.hummed.get(p.id) ?? HUM_EVERY - seeded(p.seed, 91) * 5) + (moving ? real : 0);
        this.hummed.set(p.id, waited >= HUM_EVERY ? 0 : waited);
        if (waited >= HUM_EVERY) {
          // Given an instrument or a tune, it plays that instead, one note at a time.
          const place = isTuned(p) ? (this.along.get(p.id) ?? 0) : 0;
          notes.push(isTuned(p)
            ? { planetId: p.id, voice: voiceOf(p), step: stepOf(p, place), force: 0.8, beat: place }
            : { planetId: p.id, voice: 'hum', step: homeStep(p), force: 0.8, beat: 0 });
          this.along.set(p.id, (place + 1) % NOTES_PER_LAP);
          this.ripple(p.id, { at: b.anomaly, age: 0, force: 0.7, slow: true, beat: place });
        }
        continue;
      }
      if (last === undefined || last === beat || !moving) continue;
      const force = ACCENTS[beat]!;
      const home = homeStep(p);
      notes.push({ planetId: p.id, voice: voiceOf(p), step: stepOf(p, beat), force, beat });
      this.ripple(p.id, { at: b.anomaly, age: 0, force, slow: false, beat });
      for (let i = 0; i < Math.min(p.moons, 3); i++)
        if (beat === (i * 3 + 2) % NOTES_PER_LAP)
          notes.push({ planetId: p.id, voice: 'chime', step: Math.min(29, home + 10 + i * 2), force: 0.5, beat });
    }
    for (const id of this.beats.keys())
      if (!bodies.has(id)) { this.beats.delete(id); this.hummed.delete(id); this.along.delete(id); this.ripples.delete(id); }
    return notes;
  }

  private open(id: string, planets: readonly Planet[], bodies: ReadonlyMap<string, Pick<Body, 'phase' | 'anomaly'>>, notes: Note[]) {
    const p = planets.find((q) => q.id === id);
    const b = bodies.get(id);
    if (p && b) {
      notes.push({ planetId: id, voice: voiceOf(p), step: stepOf(p, 0), force: 1, beat: 0 });
      this.ripple(id, { at: b.anomaly, age: 0, force: 1, slow: false, beat: 0 });
    }
    return true;
  }

  private ripple(id: string, r: Ripple) {
    const list = this.ripples.get(id) ?? [];
    list.push(r);
    if (list.length > RIPPLES) list.shift();
    this.ripples.set(id, list);
  }

  reset() {
    this.beats.clear();
    this.hummed.clear();
    this.along.clear();
    this.ripples.clear();
    this.opening = [];
  }
}
export const orbitMusic = new OrbitMusic();
