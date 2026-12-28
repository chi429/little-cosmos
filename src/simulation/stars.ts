/** The kinds and sizes of star a system can have, and how each one changes the space around it. */
import type { Planet } from '../types/planet';
import { FOREVER, alongLog, bigNumber, clamp, endless, logScale } from '../utils/math';
import { choreograph, type Dance } from './dance';
import { auToScene } from './orbitalPhysics';
import { realStarRadius, trueRadius } from './sizes';

export type StarType =
  | 'red-dwarf' | 'orange' | 'yellow' | 'white'
  | 'blue-giant' | 'red-giant' | 'white-dwarf' | 'pulsar' | 'black-hole';

export interface Sun {
  type: StarType;
  /** Radius compared with the Sun's. */
  size: number;
  /** For a black hole with gas falling towards it, which shines in a ring. Left out for one that has none, and is dark. */
  gas?: true;
}
/** What a system goes round: a star, and any others that keep it company. */
export interface Star extends Sun {
  /** How far out its heat reaches, if the player has moved the warm zone. Left out, it is whatever suits its kind and size. With company, this is for all of them together. */
  warmth?: number;
  /** Left out for a star by itself. */
  others?: readonly Sun[];
  /**
   * The first of them is the giant of The Vanishing Star, or what is left of it. The others keep as far off
   * from beginning to end as it takes when it is at its largest. So whatever becomes of it, they go on
   * exactly as they were, and so does every world.
   */
  vanishing?: true;
}
/** How far out the giant's warmth reaches, from first to last. Its mild orbits are a little further out than Saturn's. */
const GIANT_WARMTH = 10;
/** A blue giant, with a small yellow star going round it. */
export const giantPair = (): Star => ({ ...createStar('blue-giant'), warmth: GIANT_WARMTH, others: [createStar('yellow')], vanishing: true });
/** How large that giant is when it has grown old: as large as they come. */
export const GIANT_AT_ITS_LARGEST: Sun = { type: 'red-giant', size: 600 };
/** Most stars in one system. */
export const MAX_STARS = 3;

/** Smallest, typical and largest. */
type Spread = readonly [number, number, number];

export interface StarInfo {
  label: string;
  blurb: string;
  /** Real sizes for this kind of star, in Suns. */
  size: Spread;
  /** Radius in scene units at each of those sizes. Stylised, or a red giant would swallow the screen. */
  radius: Spread;
  /**
   * How much further out its warmth reaches than our Sun's, at each size.
   * Stylised, but in the right order, and every star can warm an orbit the game allows.
   */
  warmth: Spread;
  /** For drawing it in the interface. */
  color: string;
}

/**
 * How wide a black hole is for each Sun of its weight, in Suns: about 3 km from its middle to its edge.
 * Its size is its weight and nothing else, so one number says both.
 */
const HOLE_PER_SUN = 2.953 / 695_700;
const hole = (suns: number) => Number((suns * HOLE_PER_SUN).toPrecision(4));
/**
 * A black hole gives no warmth. This is as good as none: its warm zone would be far inside the closest
 * orbit there is. It isn't nothing at all, so that sums which divide by a star's warmth still come out.
 */
export const NO_WARMTH = 1e-4;

export const STAR_INFO: Record<StarType, StarInfo> = {
  yellow: {
    label: 'Yellow star', blurb: 'Steady and golden, like our Sun.', color: '#ffc95e',
    size: [0.8, 1, 1.4], radius: [1.95, 2.15, 2.4], warmth: [0.85, 1, 1.5],
  },
  orange: {
    label: 'Orange star', blurb: 'A little cooler than the Sun, and it lives far longer.', color: '#ff9b45',
    size: [0.6, 0.75, 0.9], radius: [1.65, 1.85, 2], warmth: [0.6, 0.7, 0.8],
  },
  'red-dwarf': {
    label: 'Red dwarf', blurb: 'Small, dim and spotted. The most common star of all.', color: '#f0553a',
    size: [0.1, 0.35, 0.6], radius: [0.85, 1.25, 1.6], warmth: [0.35, 0.45, 0.55],
  },
  white: {
    label: 'White star', blurb: 'Hot and brilliant, like Sirius.', color: '#f3f6ff',
    size: [1.4, 1.8, 2.6], radius: [2.4, 2.7, 3.1], warmth: [3, 5, 8],
  },
  'blue-giant': {
    label: 'Blue giant', blurb: 'So fierce that its mild orbits are out past Saturn.', color: '#7fb0ff',
    size: [4, 8, 20], radius: [3.1, 3.6, 4.6], warmth: [12, 20, 50],
  },
  'red-giant': {
    label: 'Red giant', blurb: 'An old star, swollen to many times its first size.', color: '#ff6a3c',
    size: [10, 40, 600], radius: [3.8, 4.7, 7], warmth: [4, 10, 150],
  },
  'white-dwarf': {
    label: 'White dwarf', blurb: 'The glowing core of a dead star, no bigger than a planet.', color: '#dcebff',
    size: [0.008, 0.01, 0.02], radius: [0.65, 0.8, 1.05], warmth: [0.36, 0.4, 0.46],
  },
  pulsar: {
    label: 'Pulsar', blurb: 'Only as wide as a city, sweeping the dark with two beams.', color: '#b7a8ff',
    size: [0.000017, 0.000017, 0.000017], radius: [0.55, 0.55, 0.55], warmth: [0.35, 0.35, 0.35],
  },
  'black-hole': {
    label: 'Black hole', blurb: 'What is left when a giant star goes out. It gives no light of its own, and pulls no harder than a star just as heavy.', color: '#9fb4e6',
    // From the lightest one known to about the heaviest found among the stars of our galaxy.
    size: [hole(4), hole(10), hole(33)], radius: [0.42, 0.5, 0.66], warmth: [NO_WARMTH, NO_WARMTH, NO_WARMTH],
  },
};

/** A new black hole comes with gas to shine by, like the ones in the pictures everybody knows. */
export const createStar = (type: StarType): Star => ({ type, size: STAR_INFO[type].size[1], ...(type === 'black-hole' && { gas: true }) });
export const DEFAULT_STAR = createStar('yellow');
export const resizeStar = <T extends Sun>(star: T, size: number): T => {
  const [least, , most] = STAR_INFO[star.type].size;
  return { ...star, size: clamp(size, least, most) };
};
/** Pulsars are all alike. */
export const canResize = (type: StarType) => STAR_INFO[type].size[0] < STAR_INFO[type].size[2];

/** One that gives no light or warmth of its own. */
export const isDarkSun = (sun: Sun) => sun.type === 'black-hole';
/** How heavy a black hole is, in Suns. */
export const holeWeight = (sun: Sun) => sun.size / HOLE_PER_SUN;

/** Whatever is pulled apart here goes to a black hole and shines as it falls in, rather than drifting round as dust. */
export const fallsDark = (star: Star) => isDark(star) || (!!star.vanishing && isDarkSun(star));

/** Every star in the system, the first one first. */
export const sunsOf = (star: Star): readonly Sun[] => (star.others?.length ? [star, ...star.others] : [star]);
export const isAlone = (star: Star) => !star.others?.length;
/** Nothing in the system shines, so it has no warm zone and no daylight. */
export const isDark = (star: Star) => sunsOf(star).every(isDarkSun);
/** How much of the middle is black hole: 0 for none, 1 where there is nothing else. */
export const darkShare = (star: Star) => sunsOf(star).filter(isDarkSun).length / sunsOf(star).length;
const bare = ({ type, size, gas }: Sun): Sun => ({ type, size, ...(gas && { gas }) });
const together = ([first, ...others]: readonly Sun[], warmth?: number, vanishing?: true): Star => ({
  ...bare(first!), ...(warmth !== undefined && { warmth }), ...(others.length && { others: others.map(bare) }), ...(others.length && vanishing && { vanishing }),
});

const bySize = ({ type, size }: Sun, values: Spread) =>
  canResize(type) ? alongLog(size, STAR_INFO[type].size.map((s, i) => [s, values[i]!] as const)) : values[1];

/** One star's radius when it has the middle to itself. */
export const starRadius = (star: Sun) => bySize(star, STAR_INFO[star.type].radius);
/** Larger stars of a kind shine more, so their warmth reaches further. */
const sunWarmth = (sun: Sun) => bySize(sun, STAR_INFO[sun.type].warmth);
/** How brightly each star shines. Light spreads out, so warmth that reaches twice as far takes four times as much. */
const shine = (sun: Sun) => sunWarmth(sun) ** 2;
/** Light from several stars adds up. */
export const ownWarmth = (star: Star) => (isAlone(star) ? sunWarmth(star) : Math.sqrt(sunsOf(star).reduce((sum, s) => sum + shine(s), 0)));
/** How much of all the light comes from each star, 0–1. */
export function lightShares(star: Star): number[] {
  const each = sunsOf(star).map(shine);
  const all = each.reduce((sum, s) => sum + s, 0);
  return each.map((s) => s / all);
}
export const starWarmth = (star: Star) => (isDark(star) ? ownWarmth(star) : star.warmth ?? ownWarmth(star));
/** The warmth to place a new world by. With nothing to warm it, a world goes where it would round a star like our Sun. */
export const placingWarmth = (star: Star) => (isDark(star) ? 1 : starWarmth(star));

/** How far the warm zone can be moved: from as close in as worlds are safe, to wherever they have been sent. */
export const WARMTH_LIMITS = [0.06, FOREVER / 10] as const;
const WARMTH_KNOTS = [[WARMTH_LIMITS[0], 0], [0.35, 0.09], [10, 0.54], [60_000, 1]] as const;
export const WARMTH_SCALE = logScale(WARMTH_KNOTS, 540);
/** The same, growing longer for a zone at the end of it. */
export const warmthScale = endless(WARMTH_KNOTS, 540, WARMTH_LIMITS[1]);
/** Heats a star up or cools it down, which carries the warm zone out or in. */
export const heatStar = (star: Star, warmth: number): Star =>
  // There is nothing to turn up in a black hole.
  (isDark(star) ? restStar(star) : { ...star, warmth: Number(clamp(warmth, ...WARMTH_LIMITS).toPrecision(3)) });
/** Back to the heat that suits its kind and size. */
export const restStar = (star: Star): Star => together(sunsOf(star), undefined, star.vanishing);

/** Changes the kind of one of the stars. They all go back to their own heat. */
export const swapSun = (star: Star, i: number, type: StarType): Star => together(sunsOf(star).map((s, k) => (k === i ? createStar(type) : s)), undefined, i ? star.vanishing : undefined);
export const resizeSun = (star: Star, i: number, size: number): Star => together(sunsOf(star).map((s, k) => (k === i ? resizeStar(s, size) : s)), star.warmth, star.vanishing);
/** Gives a black hole gas to shine by, or takes it away. No other star has any use for it. */
export const setGas = (star: Star, i: number, on: boolean): Star =>
  together(sunsOf(star).map((s, k) => (k === i && isDarkSun(s) ? { type: s.type, size: s.size, ...(on && { gas: true }) } : s)), star.warmth, star.vanishing);
/** A star that has been made to burn harder or softer stays that much out of the ordinary when others come or go. */
const regroup = (star: Star, suns: readonly Sun[]): Star => {
  const next = together(suns);
  // Out of the dark, or into it, there is no "as much again" to keep.
  return star.warmth === undefined || isDark(star) || isDark(next) ? next : heatStar(next, (star.warmth * ownWarmth(next)) / ownWarmth(star));
};
/** Who comes next, given who is there. Our Sun's nearest neighbours are these three. */
const FAMILY: readonly StarType[] = ['yellow', 'orange', 'red-dwarf'];
export const addSun = (star: Star): Star => {
  const suns = sunsOf(star);
  if (suns.length >= MAX_STARS) return star;
  return regroup(star, [...suns, createStar(FAMILY.find((t) => !suns.some((s) => s.type === t)) ?? 'red-dwarf')]);
};
export const removeSun = (star: Star, i: number): Star => (isAlone(star) ? star : regroup(star, sunsOf(star).filter((_, k) => k !== i)));

/** How brightly a real star would have to shine for its warm zone to be there. Light spreads out, so twice as far takes four times as much. */
export function brightnessFor(warmth: number): string {
  const suns = warmth * warmth;
  if (suns < 0.95) return `${Number((suns * 100).toPrecision(2))}% of our Sun’s light`;
  if (suns < 1.05) return 'the light of our Sun';
  return `the light of ${bigNumber(suns, 2)} Suns`;
}

/** How heavy a star is, in Suns, which only decides who swings wider. Old and dead stars weigh far less than their size suggests, or far more. */
const massOf = ({ type, size }: Sun) =>
  type === 'red-giant' ? 1.2 : type === 'white-dwarf' ? 0.6 : type === 'pulsar' ? 1.4 : type === 'blue-giant' ? size * 2.2
    : type === 'black-hole' ? holeWeight({ type, size }) : size;
/** Stars that share the middle are drawn a little smaller, so that worlds needn't move so far out to make room. */
const CROWDED = [1, 0.85, 0.72] as const;
/** The radius of star number `i` as drawn in orbit, in scene units. */
export const sunRadius = (star: Star, i: number, real = false) => {
  const suns = sunsOf(star);
  return real ? realStarRadius(suns[i]!) : starRadius(suns[i]!) * CROWDED[suns.length - 1]!;
};
/** So heavy beside its partner that it stays where it is, and the partner does all the going round. */
const FAR_HEAVIER = 1e6;
const known = { usual: new WeakMap<Star, Dance>(), real: new WeakMap<Star, Dance>() };
/** How the stars go round each other. Asked for in every frame, so it is worked out only once for each system. */
export function danceOf(star: Star, real = false): Dance {
  const book = known[real ? 'real' : 'usual'];
  let dance = book.get(star);
  if (!dance) {
    const kept = star.vanishing ? { ...star, ...GIANT_AT_ITS_LARGEST } : star;
    book.set(star, dance = choreograph(sunsOf(star).map((s, i) => ({ radius: sunRadius(kept, i, real), mass: star.vanishing && !i ? FAR_HEAVIER : massOf(s) }))));
  }
  return dance;
}
/** How far from the middle anything has to stay to be clear of every star. */
export const starReach = (star: Star, real = false) => danceOf(star, real).reach;

/**
 * How far every orbit is pushed out, in scene units, so none dips into a star larger than ours, or into a pair of them.
 * A star at its `real` size needs far more room, but enough is enough: worlds are tiny beside it.
 */
export const orbitRoom = (star: Star, real = false) =>
  Math.max(0, starReach(star, real) - starRadius(DEFAULT_STAR)) * (real ? 1.35 : 2.5);

/** Closer in than this, in AU, a world of rock comes apart. */
export const TAKEN = 0.03;
/** Handed to the black hole itself, inside the circle of whatever goes round that. */
export const isHanded = (distance: number, star: Star) => distance <= TAKEN && !!star.vanishing && isDarkSun(star);

/** A world's orbit in scene units, wide enough that even its closest pass clears the star. */
export const orbitSize = (p: Pick<Planet, 'distance' | 'eccentricity' | 'radius'>, star: Star, real = false) => {
  if (isHanded(p.distance, star) && !real) return auToScene(p.distance);
  const touching = starReach(star, real) + (real ? trueRadius(p.radius) : p.radius);
  return Math.max(auToScene(p.distance, orbitRoom(star, real)), (touching * 1.12) / (1 - p.eccentricity));
};
