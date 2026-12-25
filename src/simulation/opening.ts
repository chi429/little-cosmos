/** Which world is open, what has been picked out inside it, and any tremor still on its way through. */
import { create } from 'zustand';
import type { Point } from './crystal';
import { TREMOR, type LayerId } from './insides';

interface Opened { id: string | null; picked: LayerId | null }
/** What the panel needs to know. Everything that changes from one moment to the next is in `opening`. */
export const useOpening = create<Opened>(() => ({ id: null, picked: null }));

/** How long until nothing is left of a tremor, in seconds. */
const SETTLED = TREMOR * 3.4;

class Opening {
  /** Which way the hole faces, before the world's own turning is added. */
  bearing = 0;
  /** How far it is open at the moment, 0-1, and which way the hole faces in the world's turning space. Written by whoever draws it. */
  open = 0;
  cut = 0;
  /** Where the world was knocked on, as a direction in its turning space, and how many seconds ago; less than 0 when all is still. */
  readonly knock = { x: 0, y: 1, z: 0, age: -1 };

  get id() { return useOpening.getState().id; }
  isOpen(id: string) { return this.id === id; }
  start(id: string) {
    this.open = 0;
    this.knock.age = -1;
    useOpening.setState({ id, picked: null });
  }
  shut() {
    this.knock.age = -1;
    if (this.id) useOpening.setState({ id: null, picked: null });
  }
  pick(picked: LayerId | null) { useOpening.setState({ picked }); }
  strike({ x, y, z }: Point) { Object.assign(this.knock, { x, y, z, age: 0 }); }
  advance(real: number) {
    if (this.knock.age < 0) return;
    this.knock.age += real;
    if (this.knock.age > SETTLED) this.knock.age = -1;
  }
}
export const opening = new Opening();
