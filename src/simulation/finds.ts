/**
 * What lies on the ground, and where. It comes from what a world is like, for reasons that are true of real
 * worlds too: lava leaves bubbles, water rounds pebbles, a sea that dries up leaves its salt. Change a world
 * and there are other things to find on it. What each of them is made of is in materials.ts.
 */
import type { Planet, Stroke } from '../types/planet';
import { clamp, smoothstep } from '../utils/math';
import type { Point } from '../utils/sphere';
import type { Spot } from './ground';
import { surfaceTemperature } from './habitability';
import { hasGround } from './planetFactory';

export const FINDS = [
  'bubble-stone', 'night-glass', 'blue-ice', 'pebble', 'singing-sand', 'sharp-stone', 'iron-stone',
  'glass-bead', 'sulphur', 'pumice', 'layer-stone', 'salt', 'nitrogen-frost', 'dark-rubble',
] as const;
export type Find = (typeof FINDS)[number];

/** So little water that the sea has gone. */
const DRIED_UP = 0.08;
/** Air so thin that no wind can move a grain, and air enough for one that can. */
const NO_WIND = 0.04;
const WIND = 0.12;
/** Too warm for frozen nitrogen, which boils away at -196 °C under air like ours, and lies on Pluto at about -230. */
const NITROGEN_C = -170;
/** Worlds no larger than this were never hot enough inside to change what they are made of. */
const TINY = 0.6;

/** Everything about a world that has a say in what lies on it. */
export interface Country {
  temp: number;
  air: number;
  water: number;
  radius: number;
  land: Planet['land']['kind'];
  dwarf: boolean;
  /** It had a sea once, and now it is dry. */
  salted: boolean;
  shaped: readonly Stroke[];
}
const UNTOUCHED: readonly Stroke[] = [];
export const countryOf = (p: Planet, warmth = 1): Country => ({
  temp: surfaceTemperature(p, warmth), air: p.atmosphere, water: p.water, radius: p.radius,
  land: p.land.kind, dwarf: p.type === 'dwarf', salted: !!p.flooded && p.water < DRIED_UP, shaped: p.land.shaped ?? UNTOUCHED,
});
/** The same for two countries where the same things lie. Finer changes than these make no difference that could be seen. */
export const sameCountry = (a: Country, b: Country) =>
  a.shaped === b.shaped && a.land === b.land && a.dwarf === b.dwarf && a.salted === b.salted && a.radius === b.radius &&
  Math.abs(a.temp - b.temp) < 2 && Math.abs(a.air - b.air) < 0.02 && Math.abs(a.water - b.water) < 0.01;

/** Whether there is anything to find on a world: somewhere to stand, that isn't one enormous gem. */
export const hasFinds = (p: Pick<Planet, 'type'> | null | undefined): boolean => !!p && hasGround(p.type);

/** How near each of these is, 0–1, from what the player has shaped by hand. */
export interface Marks { crater: number; volcano: number; dig: number }
export function marksAt({ shaped }: Pick<Country, 'shaped'>, at: Point): Marks {
  const marks: Marks = { crater: 0, volcano: 0, dig: 0 };
  for (const { tool, size, path } of shaped) {
    if (tool === 'mountain') continue;
    let near = 0;
    for (let i = 0; i < path.length; i += 3) {
      const off = Math.hypot(path[i]! - at.x, path[i + 1]! - at.y, path[i + 2]! - at.z);
      near = Math.max(near, smoothstep(size * 1.5, size * 0.9, off));
    }
    // Smoothing clears away whatever was thrown about there.
    if (tool === 'smooth') { marks.crater *= 1 - near; marks.volcano *= 1 - near; marks.dig *= 1 - near; }
    else marks[tool] = Math.max(marks[tool], near);
  }
  return marks;
}

/** How far from one value to another, 0–1. They can run either way. */
const ramp = (v: number, from: number, to: number) => clamp((v - from) / (to - from), 0, 1);

/** How likely each thing is to be what lies here. Nothing at all lies out at sea. */
export function likely(c: Country, spot: Spot, marks: Marks): Record<Find, number> {
  const none = Object.fromEntries(FINDS.map((f) => [f, 0])) as Record<Find, number>;
  const sea = c.water > 0.02;
  if (sea && spot.above < 0.003 && !spot.icy) return none;
  const { temp, air, land } = c;
  const hot = ramp(temp, 90, 220);
  const frozen = temp < 0 ? Math.max(ramp(-temp, 8, 45), spot.icy ? 1 : 0) : 0;
  const still = ramp(air, 0.13, NO_WIND);
  const windy = ramp(air, NO_WIND, WIND) * ramp(c.water, 0.5, 0.2);
  const volcanic = Math.max(marks.volcano * 2.4, land === 'volcanoes' ? 0.9 : 0);
  const cratered = Math.max(marks.crater * 2.6, land === 'craters' ? 0.9 : 0);
  const shore = sea && !spot.icy && temp > 0 ? smoothstep(0.075, 0.02, spot.above) : 0;
  const bare = (1 - shore) * (spot.icy ? 0.15 : 1);
  return {
    'bubble-stone': (1 + volcanic * 0.3) * bare,
    'night-glass': (hot * 2.6 + volcanic * 0.35) * bare,
    'blue-ice': frozen * (c.dwarf ? 0.7 : spot.icy ? 3.4 : 0.9),
    pebble: shore * 4,
    'singing-sand': windy * (land === 'dunes' ? 3.6 : 0.8) * bare * (1 - frozen * 0.5),
    'sharp-stone': still * 1.6 * bare,
    'iron-stone': (cratered + still * 0.07) * bare,
    'glass-bead': (cratered * 0.85 + still * 0.05) * bare,
    // It melts at 115 °C, so it only gathers round vents where the ground is cooler than that.
    sulphur: volcanic * bare * ramp(temp, 125, 95),
    pumice: volcanic * 0.85 * bare,
    'layer-stone': Math.max(land === 'canyons' ? 3 : 0, marks.dig * 1.6) * bare,
    // It gathers where the last of the water was.
    salt: c.salted ? 5 * smoothstep(0.62, 0.42, spot.above) + 0.8 : 0,
    'nitrogen-frost': c.dwarf && temp < NITROGEN_C ? 2.4 : 0,
    'dark-rubble': c.radius < TINY && air < WIND ? 1.3 : 0,
  };
}
/** What lies here, if something does. `luck` is a number of the spot's own, 0–1, so it is always the same thing. */
export function findAt(c: Country, spot: Spot, marks: Marks, luck: number): Find | null {
  const all = likely(c, spot, marks);
  let left = luck * FINDS.reduce((sum, f) => sum + all[f], 0);
  if (left <= 0) return null;
  for (const f of FINDS) if ((left -= all[f]) <= 0 && all[f] > 0) return f;
  return null;
}

/** How tall each is, in world radii, at its smallest and its largest. Most are nearer the smallest. */
const SIZES: Record<Find, readonly [number, number]> = {
  'bubble-stone': [0.0036, 0.016], 'night-glass': [0.0040, 0.014], 'blue-ice': [0.0044, 0.022], pebble: [0.0022, 0.0050], 'singing-sand': [0.0050, 0.015],
  'sharp-stone': [0.0034, 0.017], 'iron-stone': [0.0036, 0.0085], 'glass-bead': [0.0020, 0.0034], sulphur: [0.0040, 0.011], pumice: [0.0034, 0.010],
  'layer-stone': [0.0050, 0.021], salt: [0.0034, 0.0095], 'nitrogen-frost': [0.0040, 0.0105], 'dark-rubble': [0.0038, 0.013],
};
/** A stone lying somewhere. */
export interface Stone {
  kind: Find;
  /** Where, as a direction from the world's centre in its own turning space. */
  at: Point;
  /** Its height, in world radii. */
  size: number;
  /** A number of its own, 0–1, for which way round it lies and how it rings. */
  own: number;
}
/** A number of its own for each question that is asked about a spot. */
const fate = (own: number, n: number) => { const x = Math.sin(own * 91.7 + n * 37.3) * 43758.5; return x - Math.floor(x); };

/** How thickly things lie, 0–1. They come in drifts, with open ground in between to walk on. */
const drift = ({ x, y, z }: Point) => smoothstep(-0.12, 0.62, (Math.sin(x * 23 + y * 9) * Math.sin(z * 21 - y * 13) + Math.sin(y * 26 + z * 7) * Math.sin(x * 17 - z * 11)) * 0.75 + 0.1);

/** What lies at each of these places: x, y, z and a number of its own, four to a place. The same things lie in the same places, whoever comes by. */
export function scatter(c: Country, places: ArrayLike<number>, many: number, ground: (at: Point) => Spot, alive = 0): Stone[] {
  const stones: Stone[] = [];
  for (let i = 0; i < many; i++) {
    const [x, y, z, own] = [places[i * 4]!, places[i * 4 + 1]!, places[i * 4 + 2]!, places[i * 4 + 3]!];
    // Grass and flowers have grown over some of them.
    if (fate(own, 31) < alive * 0.45) continue;
    const at = { x, y, z };
    if (fate(own, 35) > 0.16 + 0.84 * drift(at)) continue;
    const kind = findAt(c, ground(at), marksAt(c, at), fate(own, 32));
    if (!kind) continue;
    const [small, large] = SIZES[kind];
    stones.push({ kind, at, size: small + (large - small) * fate(own, 33) ** 3.6, own });
  }
  return stones;
}

/** How each sounds when it is tapped, for the engine to play on the world's own instrument. */
export type Ring = 'chime' | 'sing' | 'toll' | 'knock' | 'hum' | 'click' | 'crunch';
export const RINGS: Record<Find, Ring> = {
  'bubble-stone': 'knock', 'night-glass': 'sing', 'blue-ice': 'chime', pebble: 'click', 'singing-sand': 'hum', 'sharp-stone': 'click', 'iron-stone': 'toll',
  'glass-bead': 'sing', sulphur: 'chime', pumice: 'knock', 'layer-stone': 'knock', salt: 'crunch', 'nitrogen-frost': 'crunch', 'dark-rubble': 'crunch',
};
/** Big stones ring low and small ones high, so a field of them is something to play. In steps above the world's own note. */
export function noteOf({ kind, size, own }: Stone): number {
  const [small, large] = SIZES[kind];
  return Math.round(7 * (1 - clamp((size - small) / (large - small), 0, 1) ** 0.4) + fate(own, 34) * 2 - 1);
}
