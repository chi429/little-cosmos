/**
 * The first light a black hole ever has: the last of a world has just gone into the ring round it.
 * Everything else steps aside for as long as it takes to look at it. It runs in real time.
 */
export const KINDLING_SECONDS = 8;
/** Anyone who has seen it before can bring the interface back after this long. */
export const KINDLING_SKIPPABLE = 3;

class Kindling {
  current: { age: number } | null = null;
  /** The view it is seen from, by its number in the interface. It stays there until the player goes somewhere else. */
  view = -1;

  begin(view: number) {
    this.current = { age: 0 };
    this.view = view;
  }

  /** True once, when it is over. */
  advance(real: number) {
    if (!this.current) return false;
    this.current.age += real;
    return this.current.age >= KINDLING_SECONDS;
  }

  finish() {
    this.current = null;
  }

  reset() {
    this.finish();
    this.view = -1;
  }
}
export const kindling = new Kindling();
