/** What a player can do with the inside of a world. */
import { sound } from '../audio/engine';
import { NATURE, WIDE, arrivals, insideOf, type LayerId } from '../simulation/insides';
import type { Point } from '../simulation/crystal';
import { homeStep, voiceOf } from '../simulation/music';
import { opening } from '../simulation/opening';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import type { Planet } from '../types/planet';

const world = (id: string | null) => useUniverse.getState().planets.find((p) => p.id === id);

/** The note of each layer: the world's own tune-up, one step lower for every layer further down. */
export function ring(p: Planet, id: LayerId, level = 1, pan = 0, delay = 0) {
  const { layers } = insideOf(p, currentWarmth());
  const deep = layers.findIndex((l) => l.id === id);
  if (deep < 0) return;
  sound.stone(NATURE[id].ring, voiceOf(p), homeStep(p) + 6 - deep * 2, 0.55 - deep * 0.09, level, pan, delay);
}

export function lookInside(id: string) {
  const ui = useUi.getState();
  if (ui.spectacle || opening.isOpen(id)) return;
  // From close by, and from the side that the star lights.
  if (ui.view !== 'planet' || ui.night) ui.setView('planet');
  opening.start(id);
  sound.lift(true);
}
export function closeUp() {
  if (!opening.id) return;
  opening.shut();
  sound.lift(false);
}
/** Picks out a layer, or lets go of the one that was. */
export function pickLayer(id: LayerId, pan = 0) {
  const p = world(opening.id);
  if (!p) return;
  opening.pick(id);
  ring(p, id, 1, pan);
  navigator.vibrate?.(8);
}
/** Knocks on the outside, and lets every layer sound as the tremor gets there. */
export function knockOn(at: Point, pan = 0) {
  const p = world(opening.id);
  if (!p) return;
  opening.strike(at);
  const inside = insideOf(p, currentWarmth());
  const when = arrivals(inside);
  // Very thin layers have nothing to say for themselves: they would all speak at once.
  inside.layers.forEach(({ id, top }, i) => {
    if (top - (inside.layers[i + 1]?.top ?? 0) > 0.03 || i === 0) ring(p, id, i ? 0.5 : 0.75, pan * (1 - i / inside.layers.length), when[i]!);
  });
  navigator.vibrate?.([10, 40, 6]);
}
/** For whoever has no finger on the world itself: a knock just beside the opening, where it can be seen going in. */
export function knock() {
  const a = opening.cut + WIDE + 0.14;
  const y = 0.3;
  const flat = Math.sqrt(1 - y * y);
  knockOn({ x: Math.cos(a) * flat, y, z: Math.sin(a) * flat }, -0.3);
}
