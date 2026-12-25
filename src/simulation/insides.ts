/**
 * What is inside a world, worked out from what is already known about it: its kind, its size, its sea and its warmth.
 * Nothing here draws anything. Depths are shares of the way from the middle (0) to the outside (1).
 */
import type { Planet } from '../types/planet';
import { clamp, lerp, smoothstep } from '../utils/math';
import type { Ring } from './finds';
import { surfaceTemperature } from './habitability';
import { LIMITS, hasGround } from './planetFactory';
import type { Point } from './crystal';

/** Everything a world can have in it. The painter knows each by its place in this list; see shaders/inside.ts. */
export const LAYERS = [
  'sea', 'shell', 'dark-sea', 'hot-ice', 'frost', 'hard-ice', 'crust', 'pockets', 'rock', 'iron', 'heart', 'old-rock', 'cold-iron',
  'cloud', 'gas', 'helium', 'metal', 'blur', 'slush', 'diamonds', 'black-ice', 'stone-heart', 'shells', 'seed', 'gem',
] as const;
export type LayerId = (typeof LAYERS)[number];

export interface Layer {
  id: LayerId;
  /** Where it begins, going down. It goes on to where the next one begins, or to the middle. */
  top: number;
}
export interface Inside {
  /** From the outside in. */
  layers: readonly Layer[];
  /** Everything below this is cut open less far, so that it stands out like a stone in a fruit. 0 when there is nothing like that. */
  step: number;
  /** A ball in the middle that is left whole, or 0. */
  whole: number;
}

/** How a tremor goes through it: how slowly, next to rock, and whether it is a liquid, which half of a tremor cannot cross. And how it sounds. */
export const NATURE: Record<LayerId, { slow: number; wet?: boolean; ring: Ring; color: string }> = {
  sea: { slow: 2.2, wet: true, ring: 'sing', color: '#2f8fb8' },
  shell: { slow: 1.5, ring: 'chime', color: '#cfe8f4' },
  'dark-sea': { slow: 2.2, wet: true, ring: 'sing', color: '#1d4a70' },
  'hot-ice': { slow: 1.3, ring: 'chime', color: '#a9c9d6' },
  frost: { slow: 1.9, ring: 'click', color: '#f0e2d2' },
  'hard-ice': { slow: 1.5, ring: 'chime', color: '#bcd3df' },
  crust: { slow: 1.4, ring: 'click', color: '#7a6455' },
  pockets: { slow: 1.3, ring: 'crunch', color: '#ff8a3c' },
  rock: { slow: 1, ring: 'knock', color: '#c4531c' },
  iron: { slow: 1.25, wet: true, ring: 'hum', color: '#ffc34d' },
  heart: { slow: 0.95, ring: 'toll', color: '#fff3d8' },
  'old-rock': { slow: 1.15, ring: 'knock', color: '#8b7566' },
  'cold-iron': { slow: 1.05, ring: 'toll', color: '#c9b6a2' },
  cloud: { slow: 2.6, wet: true, ring: 'hum', color: '#ecd9b8' },
  gas: { slow: 2, wet: true, ring: 'hum', color: '#c79a63' },
  helium: { slow: 1.6, wet: true, ring: 'chime', color: '#ffe2a6' },
  metal: { slow: 1.2, wet: true, ring: 'sing', color: '#b9b4c4' },
  blur: { slow: 1.1, wet: true, ring: 'toll', color: '#ffd9a0' },
  slush: { slow: 1.6, wet: true, ring: 'sing', color: '#4fa6b8' },
  diamonds: { slow: 1.4, wet: true, ring: 'chime', color: '#e6f6ff' },
  'black-ice': { slow: 1.1, ring: 'toll', color: '#6b5bd0' },
  'stone-heart': { slow: 1, ring: 'knock', color: '#ffb061' },
  shells: { slow: 1.2, ring: 'chime', color: '#ecdcea' },
  seed: { slow: 1, ring: 'click', color: '#6d5a62' },
  gem: { slow: 0.9, ring: 'chime', color: '#b9a2f4' },
};

/** 0 for the smallest world there can be, 1 for the largest. */
const bulk = (radius: number) => clamp(Math.log(radius / LIMITS.radius[0]) / Math.log(LIMITS.radius[1] / LIMITS.radius[0]), 0, 1);

/** How deep its water goes. Only an ocean world has so much of it that it shows. */
function waterDepth({ type, water }: Planet) {
  if (water < 0.03) return 0;
  if (type === 'ocean') return 0.02 + 0.12 * water * water;
  if (type === 'ice') return 0.1 + 0.06 * water;
  return 0.004 + 0.008 * water;
}
/** How deep water has to be before the bottom of it is squeezed into ice. A larger world pulls harder, so less will do. */
const squeezed = (radius: number) => 0.05 / clamp(radius * radius, 0.2, 6);

/** Water on top: frozen over where it is cold, and squeezed solid at the bottom where it is very deep. */
function waters(p: Planet, warm: number): Layer[] {
  // An ice world has its ice whether or not there is any open water to be seen.
  const depth = waterDepth(p.type === 'ice' ? { ...p, water: Math.max(p.water, 0.05) } : p);
  if (!depth) return [];
  const frozen = smoothstep(-2, -14, warm) * clamp(0.16 + -warm / 420, 0.16, 0.68);
  const floor = squeezed(p.radius);
  const layers: Layer[] = [];
  if (frozen > 0.01) layers.push({ id: 'shell', top: 1 });
  // A thin sea freezes right through before there is anything to see underneath.
  if (frozen <= 0.01 || depth > 0.02) layers.push(frozen > 0.01 ? { id: 'dark-sea', top: 1 - depth * frozen } : { id: 'sea', top: 1 });
  if (depth > floor * 1.12 && floor > depth * frozen) layers.push({ id: 'hot-ice', top: 1 - floor });
  return layers;
}

function solid(p: Planet, warm: number): Inside {
  const size = bulk(p.radius);
  if (p.type === 'dwarf') {
    // So far from any warmth that air lies on the ground. Closer in there is dust instead.
    const layers: Layer[] = [{ id: warm < -150 ? 'frost' : 'crust', top: 1 }, { id: 'hard-ice', top: 0.978 }];
    // The larger it is, the longer it has kept enough warmth for a sea.
    const sea = 0.07 * smoothstep(0.3, 0.45, p.radius);
    if (sea > 0.015) layers.push({ id: 'dark-sea', top: 0.72 + sea });
    return { layers: [...layers, { id: 'old-rock', top: 0.72 }], step: 0.72, whole: 0 };
  }
  const water = waters(p, warm);
  const ground = 1 - (water.length ? waterDepth(p.type === 'ice' ? { ...p, water: Math.max(p.water, 0.05) } : p) : 0);
  if (p.type === 'ice')
    return { layers: [...water, { id: 'old-rock', top: ground }, { id: 'cold-iron', top: 0.3 }], step: ground, whole: 0.3 };
  const crust = lerp(0.024, 0.007, size);
  const iron = 0.545 * ground;
  // A small world loses its heat sooner, so more of its iron has set.
  const heart = iron * clamp(lerp(0.62, 0.1, size), 0.12, 0.62);
  const layers: Layer[] = [...water, { id: 'crust', top: ground }];
  if (p.land.kind === 'volcanoes') layers.push({ id: 'pockets', top: ground - crust }, { id: 'rock', top: ground * 0.86 });
  else layers.push({ id: 'rock', top: ground - crust });
  return { layers: [...layers, { id: 'iron', top: iron }, { id: 'heart', top: heart }], step: iron, whole: heart };
}

function giant({ type, radius }: Planet): Inside {
  const plain = (...layers: Layer[]): Inside => ({ layers: [{ id: 'cloud', top: 1 }, { id: 'gas', top: 0.982 }, ...layers], step: 0, whole: 0 });
  if (type === 'ice-giant')
    return { ...plain({ id: 'slush', top: 0.8 }, { id: 'diamonds', top: 0.58 }, { id: 'black-ice', top: 0.5 }, { id: 'stone-heart', top: 0.2 }), step: 0.5, whole: 0.2 };
  // The larger it is, the sooner it is squeezed hard enough.
  const more = 0.16 * Math.log(radius / 1.9);
  if (type === 'super-saturn') {
    const metal = clamp(0.7 + more, 0.64, 0.84);
    return plain({ id: 'helium', top: metal + 0.045 }, { id: 'metal', top: metal }, { id: 'blur', top: 0.6 });
  }
  const metal = clamp(0.76 + more, 0.56, 0.88);
  // Too hot for helium to come apart from the rest.
  if (type === 'hot-jupiter') return plain({ id: 'metal', top: metal }, { id: 'blur', top: 0.42 });
  return plain({ id: 'helium', top: metal + 0.045 }, { id: 'metal', top: metal }, { id: 'blur', top: 0.46 });
}

export function insideOf(p: Planet, warmth = 1): Inside {
  if (p.type === 'crystal') return { layers: [{ id: 'gem', top: 1 }], step: 0, whole: 0 };
  if (p.type === 'pearl') return { layers: [{ id: 'shells', top: 1 }, { id: 'seed', top: 0.11 }], step: 0.58, whole: 0.11 };
  return hasGround(p.type) ? solid(p, surfaceTemperature(p, warmth)) : giant(p);
}

/** What there is at a depth. */
export function layerAt({ layers }: Inside, r: number): Layer {
  for (let i = layers.length - 1; i > 0; i--) if (r < layers[i]!.top) return layers[i]!;
  return layers[0]!;
}
/** The most layers any world has. */
export const MOST_LAYERS = 8;

/** How wide the opening is to either side of its middle, in radians, for what is further out than the step and for what is not. */
export const WIDE = 0.8;
export const LESS = 0.6;
export const widths = (open: number) => [WIDE * open, LESS * smoothstep(0.35, 1, open)] as const;

/** How far into an opening a place is: above 0 there is nothing there any more. */
function gap(x: number, z: number, cut: number, half: number) {
  const [a, b] = [cut - half, cut + half];
  return Math.min(-Math.sin(a) * x + Math.cos(a) * z, Math.sin(b) * x - Math.cos(b) * z);
}
/**
 * Where a line of sight first meets an opened world, in its own turning space, and how far from the middle that is.
 * The same sums as the painter does, so that a finger always lands on what is drawn under it.
 */
export function meet({ step, whole }: Inside, open: number, cut: number, from: Point, way: Point): (Point & { r: number; outside: boolean }) | null {
  const a = way.x * way.x + way.y * way.y + way.z * way.z;
  const half = from.x * way.x + from.y * way.y + from.z * way.z;
  const far = half * half - a * (from.x * from.x + from.y * from.y + from.z * from.z - 1);
  if (far < 0) return null;
  const [wide, less] = widths(open);
  const long = Math.sqrt(a);
  let t = Math.max(0, (-half - Math.sqrt(far)) / a) * long;
  const at = () => ({ x: from.x + (way.x / long) * t, y: from.y + (way.y / long) * t, z: from.z + (way.z / long) * t });
  for (let i = 0; i < 90; i++) {
    const p = at();
    const r = Math.hypot(p.x, p.y, p.z);
    const s = Math.min(Math.max(r - 1, gap(p.x, p.z, cut, wide)), Math.max(r - step, gap(p.x, p.z, cut, less)), r - whole);
    if (s < 0.002) return { ...p, r, outside: gap(p.x, p.z, cut, wide) < -0.004 && r > 0.99 };
    if (r > 1.004 && i) return null;
    t += s;
  }
  return null;
}

/** How long a tremor takes to cross the whole of rock, in seconds. */
export const TREMOR = 2.6;
/** When a tremor from right above reaches each layer on its way to the middle, in seconds. */
export function arrivals({ layers }: Inside): number[] {
  let t = 0;
  return layers.map(({ id, top }, i) => {
    const when = t;
    t += (top - (layers[i + 1]?.top ?? 0)) * NATURE[id].slow * (TREMOR / 2);
    return when;
  });
}
/** A depth in words. Two figures are as many as anybody knows. */
export const roughly = (km: number) => Number(km.toPrecision(2)).toLocaleString('en');
