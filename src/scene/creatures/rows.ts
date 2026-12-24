import type { Order } from '../../creatures/workshop';
import type { Creature } from '../../types/planet';

/** How finely they are made, from closest to furthest: the first few that look at least this tall in pixels get each. */
export interface Row extends Omit<Order, 'kind'> { most: number; from: number }
export const ROWS: Record<'high' | 'low', Record<Creature, Row[]>> = {
  high: {
    grazer: [{ cell: 0.028, shells: 11, most: 2, from: 150 }, { cell: 0.031, shells: 7, most: 6, from: 50 }, { cell: 0.034, shells: 0, most: 32, from: 22 }, { cell: 0.055, shells: 0, most: 48, from: 0 }],
    whale: [{ cell: 0.026, shells: 0, most: 4, from: 60 }, { cell: 0.036, shells: 0, most: 18, from: 0 }],
    flyer: [{ cell: 0.016, shells: 4, most: 4, from: 90 }, { cell: 0.022, shells: 0, most: 42, from: 0 }],
    ray: [{ cell: 0.024, shells: 0, most: 6, from: 70 }, { cell: 0.036, shells: 0, most: 36, from: 0 }],
    petal: [{ cell: 0.018, shells: 8, most: 3, from: 110 }, { cell: 0.024, shells: 0, most: 54, from: 0 }],
    firefly: [{ cell: 0.026, shells: 0, most: 6, from: 40 }, { cell: 0.05, shells: 0, most: 156, from: 0 }],
    beetle: [{ cell: 0.022, shells: 0, most: 6, from: 70 }, { cell: 0.036, shells: 0, most: 42, from: 0 }],
    skywhale: [{ cell: 0.026, shells: 0, most: 3, from: 130 }, { cell: 0.044, shells: 0, most: 18, from: 0 }],
  },
  low: {
    grazer: [{ cell: 0.031, shells: 8, most: 2, from: 130 }, { cell: 0.034, shells: 5, most: 4, from: 60 }, { cell: 0.034, shells: 0, most: 32, from: 24 }, { cell: 0.055, shells: 0, most: 48, from: 0 }],
    whale: [{ cell: 0.036, shells: 0, most: 18, from: 0 }],
    flyer: [{ cell: 0.022, shells: 0, most: 42, from: 0 }],
    ray: [{ cell: 0.032, shells: 0, most: 36, from: 0 }],
    petal: [{ cell: 0.022, shells: 4, most: 2, from: 110 }, { cell: 0.026, shells: 0, most: 54, from: 0 }],
    firefly: [{ cell: 0.034, shells: 0, most: 5, from: 40 }, { cell: 0.06, shells: 0, most: 156, from: 0 }],
    beetle: [{ cell: 0.03, shells: 0, most: 42, from: 0 }],
    skywhale: [{ cell: 0.036, shells: 0, most: 18, from: 0 }],
  },
};
