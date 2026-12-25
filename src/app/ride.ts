/** Going into a world, all the way to the middle, and coming out again. */
import { sound } from '../audio/engine';
import { insideOf } from '../simulation/insides';
import { opening } from '../simulation/opening';
import { ride, useRide } from '../simulation/ride';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import { ring } from './insides';

const world = () => useUniverse.getState().planets.find((p) => p.id === ride.id);

export function goIn(id: string) {
  const { spectacle, dialog, photo } = useUi.getState();
  const p = useUniverse.getState().planets.find((x) => x.id === id);
  if (!p || ride.id || spectacle || dialog || photo) return;
  ride.start(p, insideOf(p, currentWarmth()));
  sound.air();
}
/** Back outside, where the world is still open, with the layer picked out that the ship got to. */
export function goOut() {
  if (!ride.id || ride.leaving) return;
  opening.pick(useRide.getState().layer);
  ride.leave();
  sound.descent(0, 0);
  sound.lift(false);
}
/** Every layer has its own note, and says it as the ship comes in. */
export function arrive() {
  const p = world();
  const { layer } = useRide.getState();
  if (p && layer) ring(p, layer, 0.7);
  navigator.vibrate?.(6);
}
