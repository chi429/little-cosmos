/**
 * How stars that share a system go round each other. Two circle the point between them where they
 * would balance, so the lighter one swings wider. Of three, the two heaviest keep close, and the
 * lightest circles them both further out, as in real families of three. Everything else in the
 * system goes round all of them.
 */
export interface Dancer { radius: number; mass: number }
export interface Place { x: number; z: number }

/** Two that keep apart by `apart`, each this far from where they balance. */
interface Couple { apart: number; first: number; second: number }
export interface Dance {
  /** Who is in the close pair and who is out beyond it, by their place in the list. */
  pair: readonly [number, number] | null;
  beyond: number | null;
  close: Couple;
  /** The pair, as one, and whoever is beyond it. */
  wide: Couple;
  /** No star ever gets further from the middle than this, its own width included. */
  reach: number;
}

/** Room left between two stars, as a share of their widths and then some. */
const APART = { share: 1.35, more: 0.5 };
const ALONE: Couple = { apart: 0, first: 0, second: 0 };

const couple = (a: Dancer, b: Dancer): Couple => {
  const apart = (a.radius + b.radius) * APART.share + APART.more;
  const first = (apart * b.mass) / (a.mass + b.mass);
  return { apart, first, second: apart - first };
};

export function choreograph(stars: readonly Dancer[]): Dance {
  const [a, b, c] = stars.map((_, i) => i).sort((i, j) => stars[j]!.mass - stars[i]!.mass || i - j);
  if (a === undefined || b === undefined) return { pair: null, beyond: null, close: ALONE, wide: ALONE, reach: stars[0]?.radius ?? 0 };
  const one = stars[a]!;
  const two = stars[b]!;
  const close = couple(one, two);
  const both: Dancer = { radius: Math.max(close.first + one.radius, close.second + two.radius), mass: one.mass + two.mass };
  if (c === undefined) return { pair: [a, b], beyond: null, close, wide: ALONE, reach: both.radius };
  const wide = couple(both, stars[c]!);
  return { pair: [a, b], beyond: c, close, wide, reach: Math.max(wide.first + both.radius, wide.second + stars[c]!.radius) };
}

/** Where star number `i` is, when the pair has turned by `near` and the one beyond by `far`, in radians. */
export function standing({ pair, beyond, close, wide }: Dance, i: number, near: number, far: number): Place {
  if (!pair) return { x: 0, z: 0 };
  if (i === beyond) return { x: wide.second * Math.cos(far), z: wide.second * Math.sin(far) };
  const out = i === pair[0] ? close.first : -close.second;
  return { x: out * Math.cos(near) - wide.first * Math.cos(far), z: out * Math.sin(near) - wide.first * Math.sin(far) };
}

/** Simulation seconds for once round. Wider takes longer, as with worlds, but slowly enough to be restful. */
export const lapOf = (apart: number) => 1.7 * Math.pow(Math.max(apart, 1), 1.5);
