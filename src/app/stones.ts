/** What a player can do with the stones on a world. */
import { sound } from '../audio/engine';
import { FINDS, RINGS, noteOf, type Find, type Stone } from '../simulation/finds';
import { CARDS, elementId, hasFound, stoneId } from '../simulation/materials';
import { homeStep, voiceOf } from '../simulation/music';
import { stones } from '../simulation/stones';
import { stroll } from '../simulation/stroll';
import { starStory } from '../missions/fallenStar';
import { useMissions } from '../store/missionStore';
import { useUi } from '../store/uiStore';
import { useUniverse } from '../store/universeStore';
import { apart } from '../utils/sphere';
import { isFallen } from '../simulation/falling';
import { hearingOf, mark } from './wildlife';

/** How far off, in radians, a stone still counts as being here. */
const NEAR = 0.16;
/** How much further somebody will go to see a large one. */
const FOND = 9;
/** How far off one can be heard. */
const CARRIES = 0.12;
const FALLBACK = { size: 0.008, at: { x: 0, y: 0, z: 1 } };

const world = () => useUniverse.getState().planets.find((p) => p.id === stroll.planetId);

/** Rings a stone, or the one in the player's hand. */
export function ringStone(stone?: Stone, soft = 1) {
  const p = world();
  const { held } = useUi.getState();
  if (!p || useUi.getState().spectacle) return;
  const s = stone ?? (held && (stones.held ?? { ...FALLBACK, kind: held.kind, own: held.own }));
  if (!s) return;
  if (stone) stones.choose(stone);
  const small = Math.min(1, Math.max(0, 1 - (s.size - 0.003) / 0.013));
  const { level, pan } = held ? { level: 0.2, pan: 0 } : hearingOf(s.at, CARRIES);
  sound.stone(RINGS[s.kind], voiceOf(p), homeStep(p) + noteOf(s), small, level * 5 * soft, pan);
  navigator.vibrate?.(8);
}

/** Goes over to something worth seeing: a kind nobody has found yet, if there is one, or else something different from the last. */
export function lookAbout() {
  const { discoveries } = useMissions.getState();
  const { chosen } = stones;
  const last = stones.due ?? chosen;
  const other = (s: Stone) => s !== last && apart(s.at, stroll.at) > 0.004;
  const to = stones.nearest(stroll.at, (s) => other(s) && !hasFound(s.kind, discoveries) && s.kind !== last?.kind, FOND)
    ?? stones.nearest(stroll.at, (s) => other(s) && s.kind !== last?.kind, FOND) ?? stones.nearest(stroll.at, other, FOND);
  if (!to) return;
  stroll.go(to.at, undefined, 0);
  stones.due = to;
}

/** The one that was tapped, while it is still close by. */
export const stoneChosen = (): Stone | null => (stones.chosen && apart(stones.chosen.at, stroll.at) < NEAR ? stones.chosen : null);
/** Which one would be picked up: that one, or else the nearest. */
export const stoneHere = () => stoneChosen() ?? stones.nearest(stroll.at);

/** What The Fallen Star wants to know about the one that fell. */
function tell(what: 'lifted' | 'known') {
  if (isFallen(stones.held) && stroll.planetId) mark(what, stroll.planetId);
}
function hold(kind: Find, own: number, from: 'ground' | 'pocket', stone: Stone | null) {
  const { discoveries, discover } = useMissions.getState();
  const fresh = !hasFound(kind, discoveries);
  stones.take(stone);
  useUi.getState().setHeld({ kind, own, from, fresh });
  if (fresh) discover(stoneId(kind));
  tell('lifted');
  if (FINDS.every((f) => hasFound(f, useMissions.getState().discoveries))) discover('every-stone');
  sound.lift(true);
  ringStone(undefined, 0.6);
}
export function pickUp(stone = stoneHere()) {
  const ui = useUi.getState();
  if (!stone || !world() || ui.spectacle || ui.held) return;
  ui.setBasket(null);
  hold(stone.kind, stone.own, 'ground', stone);
}
/** One that has been found before, wherever that was. */
export function takeOut(kind: Find) {
  if (!world() || useUi.getState().spectacle || !hasFound(kind, useMissions.getState().discoveries)) return;
  hold(kind, 0.37, 'pocket', null);
}
/** Whether what is in the hand came down for this player, who knows by now what it is. */
export const canKeep = () => isFallen(stones.held) && !!starStory(useMissions.getState().progress, stroll.planetId)?.known;
export function putBack() {
  const { held, setHeld } = useUi.getState();
  if (!held) return;
  if (canKeep()) return keepStone();
  const stone = stones.held;
  stones.drop();
  setHeld(null);
  sound.lift(false);
  if (stone) stones.choose(stone);
}

/** Puts what fell out of the sky into a pocket, which is how its story ends. */
export function keepStone() {
  if (!stroll.planetId) return;
  stones.drop();
  useUi.getState().setHeld(null);
  sound.keep();
  mark('kept', stroll.planetId);
}

/** Writes down what it is made of, once somebody has looked closely enough to know. */
export function readElements(kind: Find) {
  const { discover } = useMissions.getState();
  for (const e of CARDS[kind].elements) discover(elementId(e));
  tell('known');
}
export function spark(kind: Find) {
  stones.sparked = 0;
  sound.spark();
  navigator.vibrate?.([6, 30, 10]);
  readElements(kind);
}
export function shineTorch(on: boolean) {
  if (stones.torch !== on) sound.select();
  stones.torch = on;
}
