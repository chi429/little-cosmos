/**
 * Real sizes, side by side, like a size comparison chart. In orbit, giants and
 * stars are drawn smaller than life so that everything fits; here nothing is.
 */
import type { Planet } from '../types/planet';
import { easeInOutCubic, lerp } from '../utils/math';
import { radiusKm, ringOuter } from './planetFactory';
import type { Sun } from './stars';

/** Chosen so a world as big as Jupiter is the same size here as in orbit. */
const KM_PER_UNIT = 69900 / 1.95;
const SUN_KM = 695_700;

/** A world's radius in scene units when nothing is stylised. */
export const trueRadius = (radius: number) => radiusKm(radius) / KM_PER_UNIT;
export const starKm = (star: Sun) => star.size * SUN_KM;
export const trueStarRadius = (star: Sun) => starKm(star) / KM_PER_UNIT;
/** The widest a star can be with worlds still going round it in view. Only giants are wider. */
const WIDEST_STAR = 51;
/** A star's radius when worlds orbit it at their real sizes. */
export const realStarRadius = (star: Sun) => Math.min(trueStarRadius(star), WIDEST_STAR);

const KM_PER_AU = 149_600_000;
/** How wide a star looks from this many AU away: its radius, one unit away. Our Sun from Earth is about half a degree across. */
export const lookFrom = (star: Sun, au: number) => starKm(star) / (KM_PER_AU * Math.max(au, 1e-6));
/**
 * Real distances would leave every world lost in the dark, so orbits are drawn far closer in than they should be beside
 * a star at its real size. Seen from out in space that is a fair picture, but from beside a world the star would fill
 * the sky. So there it is drawn as wide as it would look from where that world really is. `away` is how far it is from the camera.
 */
export const radiusSeenFrom = (star: Sun, au: number, away: number) => Math.min(realStarRadius(star), lookFrom(star, au) * away);

/** The star's place in the line-up. */
export const STAR_ID = 'star';
/** Stars this many times wider than the largest world stand at the side, with only their edge in view. */
const TOWERING = 2.2;
/** Most of the height the largest world may take up. */
const TALLEST = 0.66;
/** Leftover room goes between worlds, up to this many times the usual gap. */
const LOOSEST = 3;

/** Something to line up. Sizes are in scene units. */
export interface Exhibit {
  id: string;
  radius: number;
  /** Half its width and height on screen, rings included. */
  wide: number;
  tall: number;
}

/** Space to fill, in pixels. */
export interface Room {
  width: number;
  height: number;
  gap: number;
  /** Each name needs this much under its world. */
  label: { width: number; height: number };
  /** Strip along the top for the name of a star that towers over everything. */
  header: number;
}

/** Where something stands, in scene units from the middle of the line-up. */
export interface Spot { x: number; y: number; tall: number }

export interface Plan {
  /** Pixels per scene unit. */
  scale: number;
  spots: Map<string, Spot>;
  /** Half the width and height in use. */
  reach: { x: number; y: number };
  /** Set when only the star's edge shows. */
  towering: { x: number; radius: number } | null;
}

/** Half the width and height of a world seen from `heading`, whose rings may be tipped any way. */
export function exhibit(
  p: Pick<Planet, 'id' | 'rings' | 'type'>, radius: number, tilt: { lean: number; roll: number }, view: Pick<Lineup, 'right' | 'up'>,
): Exhibit {
  if (!p.rings) return { id: p.id, radius, wide: radius, tall: radius };
  const pole = { x: -Math.sin(tilt.roll), y: Math.cos(tilt.roll) * Math.cos(tilt.lean), z: Math.cos(tilt.roll) * Math.sin(tilt.lean) };
  const across = (a: { x: number; y: number; z: number }) => {
    const along = pole.x * a.x + pole.y * a.y + pole.z * a.z;
    // The near side of the rings looks a little larger than the far side.
    return Math.max(radius, radius * ringOuter(p.type) * 1.06 * Math.sqrt(Math.max(0, 1 - along * along)));
  };
  return { id: p.id, radius, wide: across(view.right), tall: across(view.up) };
}

/** Largest first, in as many rows as shows them biggest. */
export function lineUp(worlds: readonly Exhibit[], starRadius: number, room: Room): Plan {
  const largest = Math.max(0, ...worlds.map((w) => w.radius));
  const towers = starRadius > largest * TOWERING;
  const star: Exhibit = { id: STAR_ID, radius: starRadius, wide: starRadius, tall: starRadius };
  const all = (towers ? [...worlds] : [...worlds, star]).sort((a, b) => b.radius - a.radius);
  const edge = towers ? Math.max(34, room.width * 0.1) : 0;
  const width = room.width - (towers ? edge + room.gap : 0);
  const header = towers ? room.header : 0;
  const free = room.height - header;
  const { gap, label } = room;

  const arrange = (scale: number) => {
    const span = (w: Exhibit) => Math.max(w.wide * 2 * scale, label.width);
    const rows: { items: Exhibit[]; width: number; tall: number }[] = [];
    for (const w of all) {
      const row = rows.at(-1);
      if (row && row.width + gap + span(w) <= width) {
        row.items.push(w);
        row.width += gap + span(w);
        row.tall = Math.max(row.tall, w.tall * scale);
      } else rows.push({ items: [w], width: span(w), tall: w.tall * scale });
    }
    const height = rows.reduce((sum, r) => sum + r.tall * 2 + label.height, gap * (rows.length - 1));
    return { rows, height, span, fits: height <= free && rows.every((r) => r.width <= width) };
  };

  // Halve the range until the largest scale that fits is found.
  let low = 1e-4;
  let high = (free * TALLEST) / (2 * Math.max(largest, towers ? 0 : starRadius, 1e-6));
  if (arrange(high).fits) low = high;
  for (let i = 0; i < 40 && high / low > 1.0005; i++) {
    const middle = Math.sqrt(low * high);
    if (arrange(middle).fits) low = middle;
    else high = middle;
  }

  const scale = low;
  const { rows, height, span } = arrange(scale);
  const spots = new Map<string, Spot>();
  const middle = (room.width - width) / 2;
  let y = (height - header) / 2;
  for (const row of rows) {
    const extra = Math.min((width - row.width) / (row.items.length + 1), gap * (LOOSEST - 1));
    let x = middle - (row.width + extra * (row.items.length - 1)) / 2;
    y -= row.tall;
    for (const w of row.items) {
      spots.set(w.id, { x: (x + span(w) / 2) / scale, y: y / scale, tall: w.tall });
      x += span(w) + gap + extra;
    }
    y -= row.tall + label.height + gap;
  }
  return {
    scale, spots,
    reach: { x: room.width / 2 / scale, y: room.height / 2 / scale },
    towering: towers ? { x: (edge - room.width / 2) / scale - starRadius, radius: starRadius } : null,
  };
}

/** The line-up's place in the scene: far enough out that every orbit is behind the camera. */
const AWAY = 600;
/** How far round from the sunlit side worlds are seen, so they keep their volume. */
const SHADE = 0.75;
/** Looking down a little opens up rings that would be edge-on. */
export const LINEUP_POLAR = Math.PI / 2 - 0.2;

type Vec = { x: number; y: number; z: number };
export interface Lineup {
  /** Direction from the middle to the camera, as an angle round the vertical. */
  heading: number;
  centre: Vec;
  right: Vec;
  up: Vec;
  plan: Plan | null;
}

/** Sets a line-up ahead of a camera with this heading. */
export function createLineup(heading: number): Lineup {
  const dip = Math.PI / 2 - LINEUP_POLAR;
  return {
    heading,
    centre: { x: -AWAY * Math.sin(heading - SHADE), y: 0, z: -AWAY * Math.cos(heading - SHADE) },
    right: { x: Math.cos(heading), y: 0, z: -Math.sin(heading) },
    up: { x: -Math.sin(heading) * Math.sin(dip), y: Math.cos(dip), z: -Math.cos(heading) * Math.sin(dip) },
    plan: null,
  };
}

/** A spot in the line-up as a place in the scene. */
export function standAt({ centre, right, up }: Lineup, { x, y }: { x: number; y: number }): Vec {
  return {
    x: centre.x + right.x * x + up.x * y,
    y: centre.y + right.y * x + up.y * y,
    z: centre.z + right.z * x + up.z * y,
  };
}

/** Moves a world from its orbit towards its spot. `k` runs from 0 to 1. */
export function gather(body: Vec, to: Vec, k: number) {
  body.x = lerp(body.x, to.x, k);
  body.y = lerp(body.y, to.y, k);
  body.z = lerp(body.z, to.z, k);
}

/** Seconds to fly between orbit and line-up, or to change size in orbit. */
export const LINEUP_SECONDS = 2.2;
export const lineupEase = easeInOutCubic;

/** "11", "2.4": how many times wider one thing is than another. */
const times = (ratio: number) => (ratio < 9.95 ? Number(ratio.toFixed(1)).toString() : Math.round(ratio).toLocaleString('en'));

/** The most striking comparison in the line-up, about `chosen` if a world or the star is selected. With several stars, `called` says which it is. */
export function sizeFact(planets: readonly Pick<Planet, 'id' | 'name' | 'radius'>[], star: Sun, chosen: string | null, called = 'the star'): string {
  const byWidth = [...planets].sort((a, b) => b.radius - a.radius);
  const largest = byWidth[0];
  const smallest = byWidth.at(-1);
  if (!largest || !smallest) return '';
  const world = (p: Pick<Planet, 'name' | 'radius'>) => ({ name: p.name, km: radiusKm(p.radius) });
  const sun = { name: called, km: starKm(star) };
  const one = chosen === STAR_ID ? sun : world(planets.find((p) => p.id === chosen) ?? largest);
  // Whichever is most unlike it in size.
  const others = planets.length > 1 || chosen === STAR_ID ? [world(largest), world(smallest)] : [sun];
  const gap = (w: { km: number }) => Math.abs(Math.log(w.km / one.km));
  const other = others.reduce((a, b) => (gap(b) > gap(a) ? b : a));
  const [big, small] = one.km >= other.km ? [one, other] : [other, one];
  const ratio = big.km / small.km;
  const fact = ratio < 1.05 ? `${big.name} and ${small.name} are the same size.` : `${big.name} is ${times(ratio)} times as wide as ${small.name}.`;
  return big === sun ? fact.replace('the', 'The') : fact;
}

/** What to say while worlds orbit at their real sizes: about the star, unless a world is selected. */
export function orbitFact(planets: readonly Pick<Planet, 'id' | 'name' | 'radius'>[], star: Sun, chosen: string | null, called = 'the star'): string {
  const cut = trueStarRadius(star) / WIDEST_STAR;
  const aboutStar = chosen === null || chosen === STAR_ID;
  if (aboutStar && cut > 1.05) return `${called.replace('the', 'The')} is too big to fit. It is really ${times(cut)} times as wide as this.`;
  return sizeFact(planets, star, chosen ?? STAR_ID, called);
}

/** What the star looks like from beside a world at its real size, next to the Sun as we know it. */
export function skyFact(name: string, star: Sun, au: number, called = 'the star'): string {
  const wide = lookFrom(star, au) / lookFrom({ type: 'yellow', size: 1 }, 1);
  const from = `From ${name}, ${called} looks`;
  if (wide > 0.9 && wide < 1.1) return `${from} as wide as our Sun does from Earth.`;
  if (wide > 1) return `${from} ${times(wide)} times as wide as our Sun does from Earth.`;
  return wide < 0.04 ? `${from} like a very bright dot.` : `${from} ${times(1 / wide)} times narrower than our Sun does from Earth.`;
}
