/** What happens in The Vanishing Star that can't be told from the state of the universe alone. */
import { sound } from '../audio/engine';
import { focusStar } from '../hooks/useFocusPlanet';
import { CRUMB, VANISHING_STAR, isTheirs, vanishingStar, vanishingStory } from '../missions/vanishingStar';
import { backup, putBy, restore } from '../persistence/saveManager';
import { giantIs } from '../simulation/ageing';
import { kindling } from '../simulation/kindling';
import { NEAREST } from '../simulation/orbitalPhysics';
import { giantPair } from '../simulation/stars';
import { useMissions } from '../store/missionStore';
import { useUi } from '../store/uiStore';
import { emptyUniverse, useUniverse } from '../store/universeStore';

/** The story as it is being played, if it is. */
export const story = () => vanishingStory(useUniverse.getState().mode, useMissions.getState().progress);

let going = false;
/** Goes to where the two stars are. The player's own system is put by first, and stays there however long they are away. */
export async function meetTwoStars() {
  if (going) return;
  going = true;
  const before = useUniverse.getState();
  // One that began as this story is not their own system, so it must not take the place of the one that is.
  await (isTheirs(before.planets) ? backup() : putBy());
  going = false;
  const { sky, showOrbits } = useUniverse.getState();
  useUniverse.getState().replace({
    ...emptyUniverse(), name: vanishingStar.title, mode: 'discovery', star: giantPair(), sky: { ...sky, cloud: false }, showOrbits,
    planets: vanishingStar.createWorlds(1, []),
  });
  const { progress } = useMissions.getState();
  useMissions.setState({ progress: { ...progress, missionId: VANISHING_STAR, status: 'active', planetId: CRUMB, flags: ['pair'] } });
  useUi.getState().setRealSizes(false);
  useUi.getState().setView('system');
  sound.create();
}

/** Back to the player's own system, with everything they have earned since. */
export async function goHome() {
  if (await restore('own')) useUi.getState().setView('system');
}

/** Somebody has looked at where the giant was. */
export function noticeFound() {
  const { starSelected, starIndex, star } = useUniverse.getState();
  const s = story();
  if (!s?.gone || s.found || !starSelected || starIndex || giantIs(star) !== 'dark') return;
  const { mark, discover } = useMissions.getState();
  mark('found');
  discover('dark-partner');
  // On a phone its panel would cover it up, just as they have found it.
  queueMicrotask(() => useUi.getState().setSheet('collapsed'));
}

/** Opens the camera on the black hole, ready for its picture. */
export function pictureHole() {
  useUi.getState().setPhoto(true); // first, so the camera knows what it is there for
  focusStar(0);
}

/** Sends Crumb in, for anyone who would rather not use the slider, and goes along to watch. */
export function giveCrumb() {
  const u = useUniverse.getState();
  if (!u.planets.some((p) => p.id === CRUMB)) return;
  u.select(CRUMB);
  u.updatePlanet(CRUMB, { distance: NEAREST });
  const ui = useUi.getState();
  ui.setMoon(null);
  if (u.paused) u.togglePaused();
  ui.setView('star');
  sound.whoosh(0.4);
}

/** The last of a world has gone into the ring, and the black hole can be seen for the first time. */
export function kindle() {
  const ui = useUi.getState();
  ui.setSpectacle(true); // first, so whatever this earns is announced afterwards
  kindling.begin(ui.viewNonce + 1);
  useUniverse.getState().select(null);
  ui.setMoon(null);
  ui.setView('star');
}

/** They have had time to look at it, or have skipped ahead. */
export function endKindling() {
  if (!kindling.current) return;
  kindling.finish();
  if (story()) useMissions.getState().mark('ring');
  useUi.getState().setSpectacle(false);
}
