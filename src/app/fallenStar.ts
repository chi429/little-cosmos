/** What a player can do in The Fallen Star, from looking up to picking it up. */
import { sound } from '../audio/engine';
import { starStory } from '../missions/fallenStar';
import { homeStep, voiceOf } from '../simulation/music';
import { FALL, FALLEN, LANDS_AT, RIM, RUMBLES_AFTER, SHOWS_AT, WATCH, canWatchFrom, falling, hasLanded, withCrater } from '../simulation/falling';
import { runtime } from '../simulation/runtime';
import { stones } from '../simulation/stones';
import { stroll } from '../simulation/stroll';
import { useMissions } from '../store/missionStore';
import { useUi } from '../store/uiStore';
import { useUniverse } from '../store/universeStore';
import { damp } from '../utils/math';
import { apart, dot, towards, turned, walk } from '../utils/sphere';
import { keepStone, pickUp } from './stones';
import { hearingOf, isDownOn, mark, sunFrom, turnSky } from './wildlife';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const worldOf = (id: string | null) => useUniverse.getState().planets.find((p) => p.id === id);
const storyOf = (id: string | null) => (useUniverse.getState().mode === 'discovery' ? starStory(useMissions.getState().progress, id) : null);
/** Whether what fell is lying on a world, for whoever gets there. */
export const fallenOn = (id: string) => { const s = storyOf(id); return !!s?.fallen && !s.kept; };
/** Out for a walk, with nothing in the way. */
const about = () => { const ui = useUi.getState(); return ui.down && !ui.spectacle && !ui.dialog && !ui.photo && !ui.held; };

/** Seconds somebody can stand there in the dark before it comes by itself. */
const PATIENCE = 9;
/** How much nearer one press of the button goes. */
const LEG = 0.27;
/** How near is near enough to have found it. */
const FOUND = 0.1;
/** How dark it has to be, as the sine of how high the sun is. */
const DARK = -0.24;
/** How far its humming carries, how often it hums, and how hot the ground stays until somebody comes. */
const CARRIES = 0.75;
const HUMS_EVERY = 3.4;
const EMBERS = 0.62;
let waited = 0;
let hum = 0;
/** Whether night has been brought on already. Once is enough, however light it still is. */
let darkened = false;
/** How far round the world is. It holds still until the story is over, so that the night doesn't end before that does. */
let night: { id: string; spin: number } | null = null;
export function holdNight() {
  const id = stroll.planetId;
  const b = id ? runtime.bodies.get(id) : undefined;
  night = b && storyOf(id)?.kept === false ? { id: id!, spin: b.spin } : null;
}

/** Looks up, as soon as it is dark and the player is somewhere it can be seen from. */
export function watchSky(planetId: string) {
  if (!isDownOn(planetId) || falling.current || falling.due) return;
  falling.due = true;
  sound.select();
}
/** Gets the player to the right place, at the right time of the day, and lets go of it. */
function getReady() {
  const id = stroll.planetId!;
  const b = runtime.bodies.get(id);
  if (!b || stroll.trip || stroll.wheel) return;
  if (!canWatchFrom(stroll.at)) return stroll.go(WATCH, towards(WATCH, FALL), 0.2);
  const sun = turned(sunFrom(b), b, 'own');
  // It has to be dark over there too, or there would be no glow to follow.
  if (!darkened && Math.max(dot(stroll.at, sun), dot(FALL, sun)) > DARK) {
    if (apart(stroll.at, WATCH) > 0.05) return stroll.go(WATCH, towards(WATCH, FALL), 0.2);
    darkened = true;
    return turnSky(false);
  }
  darkened = false;
  const ui = useUi.getState();
  falling.begin(id, stroll.at, stroll.facing, innerWidth < innerHeight);
  ui.setSpectacle(true);
  ui.setBasket(null);
  sound.fall(SHOWS_AT, LANDS_AT, LANDS_AT + RUMBLES_AFTER);
}
/** The moment is over, or has been cut short. The glow over the horizon stays. */
export function endFalling() {
  const c = falling.current;
  if (!c) return;
  falling.finish();
  mark('fallen', c.planetId);
  useUi.getState().setSpectacle(false);
}

/** Goes some of the way to where it fell. */
export function findStar(planetId: string) {
  if (useUi.getState().spectacle || !isDownOn(planetId)) return;
  const far = apart(stroll.at, FALL);
  // The last of it ends at the edge, looking in.
  if (far < LEG * 1.35) stroll.go(RIM, towards(RIM, FALL), 0.12);
  else stroll.go(walk(stroll.at, towards(stroll.at, FALL), LEG).at, undefined, 0.2);
  sound.select();
}
/** Picks it up, from beside it. */
export function liftStar(planetId: string) {
  if (useUi.getState().spectacle || !isDownOn(planetId)) return;
  if (apart(stroll.at, FALL) > FOUND) return findStar(planetId);
  pickUp(FALLEN);
}
/** Into the pocket with it. */
export function keepStar(planetId: string) {
  if (useUi.getState().spectacle || !isDownOn(planetId)) return;
  keepStone();
}

/** Everything that happens by itself, once a frame. */
export function followStar(dt: number) {
  const { lands, rumbles, over } = falling.advance(dt, calm());
  const c = falling.current;
  if (c && !worldOf(c.planetId)) { falling.reset(); useUi.getState().setSpectacle(false); return; }
  if (c && lands) {
    const p = worldOf(c.planetId)!;
    if (!hasLanded(p)) useUniverse.getState().updatePlanet(p.id, { land: withCrater(p.land) });
  }
  if (rumbles) navigator.vibrate?.([40, 30, 90, 40, 160, 60, 60]);
  if (over) endFalling();

  const id = stroll.planetId;
  const b = id ? runtime.bodies.get(id) : undefined;
  if (b && night?.id === id && !stroll.wheel) { b.spin = night!.spin; b.swing = 0; }
  const story = storyOf(id);
  falling.since += dt;
  // Red hot until somebody finds it, and then it cools while they look on.
  const embers = story?.fallen && !story.found ? EMBERS : 0;
  if (falling.planetId !== id && story) { falling.planetId = id; falling.heat = embers; }
  if (!falling.current) falling.heat = damp(falling.heat, embers, story?.found ? 0.13 : 0.35, dt);
  if (!story || !about()) { waited = 0; if (!story) falling.due = false; return; }
  if (!story.fallen) {
    waited += dt;
    if (waited > PATIENCE) falling.due = true;
    if (falling.due) getReady();
    return;
  }
  if (!story.found && !stroll.trip && apart(stroll.at, FALL) < FOUND) {
    mark('found', id!);
    stones.choose(FALLEN);
    sound.found();
    hum = -1.2;
    return;
  }
  // It hums, so that anyone who listens can tell which way to go.
  if (story.kept || (hum += dt) < HUMS_EVERY) return;
  hum = 0;
  const { level, pan } = hearingOf(FALL, CARRIES);
  sound.stone('toll', voiceOf(worldOf(id)!), homeStep(worldOf(id)!), 0.1, level * 1.3, pan);
}
