/** What a player can do with the animals on a world, and what the animals do about it. */
import { sound } from '../audio/engine';
import { useMissions } from '../store/missionStore';
import { useSettings } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import { focusPlanet } from '../hooks/useFocusPlanet';
import { hasGift } from '../missions/catalog';
import {
  EGG_WARM_C, KINDS, MAX_FAMILIES, canLay, createNest, familiesOf, isExpecting, isWarm, layEggs, placeOf, settleEgg,
} from '../simulation/creatures';
import { grounds } from '../simulation/ground';
import { LIFE_MAX_C, surfaceTemperature } from '../simulation/habitability';
import { firstLights } from '../simulation/firstLights';
import { hatching } from '../simulation/hatching';
import { ROCK_SECONDS, herds, type Animal, type Happening } from '../simulation/herds';
import { homeStep, voiceOf } from '../simulation/music';
import { hasGround } from '../simulation/planetFactory';
import { runtime, type Body } from '../simulation/runtime';
import { USUAL_REACH, stroll } from '../simulation/stroll';
import { supportsLife } from '../simulation/terraforming';
import { FIRST_FOOTPRINTS } from '../missions/firstFootprints';
import type { Creature, Planet } from '../types/planet';
import { apart, dot, level, towards, turn, turned, type Point } from '../utils/sphere';

const worldOf = (id: string | null) => useUniverse.getState().planets.find((p) => p.id === id);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The way to the star, from a world. */
export const sunFrom = (b: Body): Point => {
  const far = Math.hypot(b.x, b.y, b.z) || 1;
  return { x: -b.x / far, y: -b.y / far, z: -b.z / far };
};

/** Remembers something for First Footprints, if this is the world it is about. */
const mark = (flag: string, planetId: string) => {
  const { progress, mark: note } = useMissions.getState();
  if (progress.status === 'active' && progress.missionId === FIRST_FOOTPRINTS && progress.planetId === planetId) note(flag);
};

/** How loud somebody sounds from where the player is, and from which side. */
export function hearing(a: Animal): { level: number; pan: number } {
  if (stroll.planetId !== herds.planetId) return { level: 0.1, pan: 0 };
  const right = turn(stroll.facing, stroll.at, -Math.PI / 2);
  return { level: 0.2 / (1 + (apart(a.at, stroll.at) / 0.13) ** 2), pan: Math.max(-1, Math.min(1, dot(level(a.at, stroll.at), right) * Math.min(1, apart(a.at, stroll.at) / 0.05))) };
}
export function callOf(a: Animal, soft = 1, delay = 0) {
  const p = worldOf(herds.planetId);
  const { level: loud, pan } = hearing(a);
  if (p && loud * soft > 0.006) sound.call(voiceOf(p), a.kind, homeStep(p), a.young, loud * soft, pan, delay);
}

/** A world somebody could stand on. */
export const canGoDown = (p: Planet | undefined): p is Planet => !!p && hasGround(p.type) && grounds.has(p.id);

/** Somewhere worth arriving at: by the family nearest to what the player was looking at, or on the nearest shore. */
function landing(p: Planet, view: Point): { at: Point; facing: Point; lit?: boolean } {
  const families = herds.planetId === p.id ? herds.families : [];
  const near = [...families].sort((a, b) => dot(b.members[0]!.at, view) - dot(a.members[0]!.at, view))[0];
  if (near) {
    const at = near.members[0]!.at;
    // Eggs are seen from the side their family lives on the far side of, so that following is straight ahead.
    return { at, facing: apart(at, near.middle) > 0.05 ? towards(at, near.middle) : turn(near.heading, at, 0.9) };
  }
  const ground = grounds.get(p.id)?.();
  const places = Array.from({ length: 900 }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / 900;
    const flat = Math.sqrt(1 - y * y);
    return { x: Math.cos(i * 2.39996) * flat, y, z: Math.sin(i * 2.39996) * flat };
  });
  let best = view;
  let most = -Infinity;
  for (const at of places) {
    const spot = ground?.(at);
    if (!spot) break;
    const shore = spot.above > 0.004 && spot.above < 0.06 ? 0.5 : spot.above < 0 ? -0.4 : 0;
    const score = dot(at, view) + shore - (spot.icy ? 0.25 : 0) - Math.abs(at.y) * 0.2;
    if (score > most) { most = score; best = at; }
  }
  return { at: best, facing: level({ x: -best.z, y: 0.2, z: best.x }, best) };
}

/** How high the sun stands when somebody arrives, and once they have asked for the night or the day. */
const MORNING = 0.5;
const DAY = 0.62;
const NIGHT = -0.42;
/** Seconds the sky takes to turn from day to night. */
const WHEEL_SECONDS = 5;

/** Comes down to the ground of the world being visited, in morning light. */
export function goDown() {
  const ui = useUi.getState();
  const { selectedId } = useUniverse.getState();
  const b = selectedId ? runtime.bodies.get(selectedId) : undefined;
  if (!canGoDown(worldOf(selectedId)) || !b || ui.spectacle || ui.dialog || ui.down) return;
  if (isExpecting(worldOf(selectedId)!, currentWarmth()) && !firstLights.waiting.has(selectedId!)) layFirstEggs(worldOf(selectedId)!);
  const p = worldOf(selectedId)!;
  const ground = grounds.get(p.id)?.();
  if (ground) herds.visit(p, ground, currentWarmth());
  const { at, facing } = landing(p, turned(viewer.from(b), b, 'own'));
  stroll.arrive(p.id, at, facing, USUAL_REACH);
  // Someone who was looking at the dark side has come to see the night.
  stroll.wheelTo(ui.night ? NIGHT : MORNING, sunFrom(b), b, calm() ? 0 : 2.4, !ui.night);
  ui.setDown(true);
  mark('down', p.id);
  sound.air();
}
export function goUp() {
  if (useUi.getState().spectacle) return;
  useUi.getState().setDown(false);
  sound.select();
}
export function toggleDown() {
  if (useUi.getState().down) goUp();
  else if (useUi.getState().view === 'planet') goDown();
}
/** Which way the camera is from a world, kept up to date by the scene. */
export const viewer = { x: 0, y: 0, z: 1, from(b: Body): Point { const [x, y, z] = [this.x - b.x, this.y - b.y, this.z - b.z]; const far = Math.hypot(x, y, z) || 1; return { x: x / far, y: y / far, z: z / far }; } };

/** Whether the sun is up where the player is standing. */
export function isDay() {
  const b = stroll.planetId ? runtime.bodies.get(stroll.planetId) : undefined;
  return !b || dot(turned(sunFrom(b), b, 'own'), stroll.at) > 0;
}
/** Brings on the night, or the day. */
export function turnSky(day: boolean) {
  const b = stroll.planetId ? runtime.bodies.get(stroll.planetId) : undefined;
  if (!b || useUi.getState().spectacle) return;
  stroll.wheelTo(day ? DAY : NIGHT, sunFrom(b), b, calm() ? 0 : WHEEL_SECONDS);
  if (day) sound.dawn(); else sound.shade(1);
}

/** The first eggs of a world that is ready for them, on the side the player can see. */
export function layFirstEggs(p: Planet) {
  const b = runtime.bodies.get(p.id);
  const ground = grounds.get(p.id)?.();
  if (!b || !ground) return;
  const { progress } = useMissions.getState();
  // Tansy has only one egg, and finding it is up to the player.
  const alone = progress.status === 'active' && progress.missionId === FIRST_FOOTPRINTS && progress.planetId === p.id;
  const nests = layEggs(ground, turned(viewer.from(b), b, 'own'), alone ? ['grazer'] : undefined);
  if (!nests.length) return;
  useUniverse.getState().updatePlanet(p.id, { nests });
  if (alone) return;
  sound.life();
  useUi.getState().toast(nests.length > 1 ? `Somebody has laid eggs on ${p.name}` : `Somebody has laid an egg on ${p.name}`, 'Look for the lights along the shore, and tap one.');
}

let grumbled = 0;
/** Says why an egg won't hatch, but not every time. */
function tooCold(p: Planet) {
  const now = performance.now();
  const { progress } = useMissions.getState();
  // The mission says so already.
  if (now - grumbled < 5000 || (progress.status === 'active' && progress.missionId === FIRST_FOOTPRINTS && progress.planetId === p.id)) return;
  grumbled = now;
  const warmth = currentWarmth();
  const t = surfaceTemperature(p, warmth);
  const [title, body] = t < EGG_WARM_C ? ['It’s too cold to hatch', `Somebody is awake in there. Bring ${p.name} a little closer to its star.`]
    : t > LIFE_MAX_C ? ['It’s too hot to hatch', `Move ${p.name} a little further from its star.`]
      : ['Not just yet', `${p.name} needs air and water before anybody can come out.`];
  useUi.getState().toast(title, body);
}

/** The first egg to open on a world: everything else steps aside, and the camera comes down to the beach before dawn. */
function showHatching(p: Planet, a: Animal) {
  const b = runtime.bodies.get(p.id);
  const family = herds.families[a.nest];
  if (!b || !family) return;
  const ui = useUi.getState();
  hatching.begin(p.id, a.nest, family.place, family.home, sunFrom(b), b, innerWidth < innerHeight);
  ui.setSpectacle(true); // first, so the camera knows what it is there for
  ui.setBasket(null);
  stroll.arrive(p.id, family.place, hatching.current!.facing);
  ui.setDown(true);
  mark('down', p.id);
  sound.dawn();
}
/** The moment is over, or has been skipped. The player stays down there with whoever it was. */
export function endHatching() {
  const c = hatching.current;
  if (!c) return;
  const b = runtime.bodies.get(c.planetId);
  if (b) b.spin = c.spins[2];
  if (worldOf(c.planetId)?.nests?.[c.nest]?.stage === 'egg') openEgg(c.planetId, c.nest);
  hatching.finish();
  // Wherever it goes now, the player goes too, until they would rather look at something else.
  const little = herds.planetId === c.planetId ? herds.families[c.nest]?.members[0] : undefined;
  if (little) stroll.follow(little);
  useUi.getState().setSpectacle(false);
}

export function openEgg(planetId: string, nest: number) {
  useUniverse.getState().setNest(planetId, nest, 'out');
  mark('hatched', planetId);
  useMissions.getState().discover('hello-world');
  sound.hatch();
  navigator.vibrate?.([12, 60, 12, 90, 30]);
}

/** How many of one family have been said hello to just now. */
let greeting = { nest: -1, count: 0, at: 0 };

/** Somebody has been tapped: an egg rocks, and then opens; anyone awake says hello. */
export function meet(a: Animal) {
  const p = worldOf(herds.planetId);
  if (!p || useUi.getState().spectacle) return;
  const warmth = currentWarmth();
  const unborn = p.nests?.[a.nest]?.stage === 'egg';
  if (a.asleep >= 1) {
    const again = a.rocked < ROCK_SECONDS * 2.2;
    herds.hello(a);
    sound.knock();
    navigator.vibrate?.(10);
    if (!supportsLife(p, warmth) || (unborn && !isWarm(p, warmth))) return tooCold(p);
    if (!again || !unborn) return;
    if (p.nests!.every((n) => n.stage === 'egg')) return showHatching(p, a);
    openEgg(p.id, a.nest);
    return;
  }
  if (a.asleep > 0) return;
  herds.hello(a);
  callOf(a, 1.4);
  navigator.vibrate?.(8);
  mark('hello', p.id);
  const now = performance.now();
  greeting = greeting.nest === a.nest && now - greeting.at < 6000 ? { ...greeting, count: greeting.count + 1, at: now } : { nest: a.nest, count: 1, at: now };
  const family = herds.families[a.nest];
  if (greeting.count < 3 || family?.stage !== 'home') return;
  greeting.count = 0;
  herds.chorus(a);
  family.members.forEach((m, i) => { if (m !== a && m.asleep === 0) callOf(m, 0.8, 0.35 + i * 0.16); });
  useMissions.getState().discover('whole-family');
}

/** A little one has found its family. */
export function comeHome(a: Animal) {
  const p = worldOf(herds.planetId);
  if (!p || p.nests?.[a.nest]?.stage !== 'out') return;
  useUniverse.getState().setNest(p.id, a.nest, 'home');
  sound.discovery();
  // Whatever time it was, it is a fine day by the time they are all up.
  const b = runtime.bodies.get(p.id);
  if (b && stroll.planetId === p.id && !stroll.wheel) stroll.wheelTo(DAY, sunFrom(b), b, calm() ? 0 : 9, true);
  useUi.getState().toast(`Home to the ${KINDS[a.kind].family}`, 'They have been asleep, waiting. Now they are waking up.');
  // Not before everybody has had time to come out and look.
  setTimeout(() => mark('home', p.id), 8000);
}

/** The herd at the end of First Footprints, which has to fit in the picture behind the message. */
export function reunion(): readonly Animal[] | null {
  const { progress } = useMissions.getState();
  if (useUi.getState().dialog !== 'complete' || progress.missionId !== FIRST_FOOTPRINTS || progress.planetId !== herds.planetId) return null;
  return herds.families.find((f) => f.kind === 'grazer' && f.stage === 'home')?.members ?? null;
}

/** Does the next thing for anyone who would rather press a button than find somebody small. */
export function helpAlong(what: 'tap-egg' | 'say-hello' | 'follow-home', planetId: string) {
  const ui = useUi.getState();
  if (ui.spectacle) return;
  if (useUniverse.getState().selectedId !== planetId || (ui.view !== 'planet' && !ui.down)) focusPlanet(planetId);
  // The first tap is worth being there for.
  if (!ui.down) goDown();
  const little = herds.planetId === planetId ? herds.families.find((f) => f.kind === 'grazer' && f.stage !== 'home')?.members[0] : undefined;
  if (what === 'tap-egg') return void (little && meet(little));
  if (!little) return;
  if (what === 'follow-home') return follow(little);
  if (apart(little.at, stroll.at) > 0.05) stroll.follow(little);
  meet(little);
}

/** Notes what has just happened, for sound. Sights are up to the scene. */
export function hear(h: Happening) {
  if (h.kind === 'splash') { const { level: loud } = hearing(h.animal); if (loud > 0.012) sound.splash(Math.min(1, loud * 5), h.leaving); }
  else if (h.kind === 'call') callOf(h.animal, h.quiet ? 0.4 : 1);
  else if (h.kind === 'woke') callOf(h.animal, h.animal.young ? 1.2 : 0.5);
}

/** Puts an egg from the basket down on a world, as near to where it was dropped as it can lie. */
export function placeEgg(p: Planet, kind: Creature, at: Point, reach?: number): boolean {
  const ui = useUi.getState();
  const nests = p.nests ?? [];
  const { family, where } = KINDS[kind];
  if (familiesOf(nests, kind) >= MAX_FAMILIES) {
    ui.toast(`${p.name} has room for ${MAX_FAMILIES} ${kind === 'whale' ? 'pods' : `${family}s`}`, 'Try one of the others, or another world.');
    return false;
  }
  const ground = grounds.get(p.id)?.();
  const spot = ground && settleEgg(ground, at, kind, reach);
  if (!spot || nests.some((n) => apart(placeOf(n), spot) < 0.05)) {
    ui.toast(spot ? 'There’s an egg there already' : `That one has to be ${where}`, 'Tap somewhere else.');
    return false;
  }
  useUniverse.getState().updatePlanet(p.id, { nests: [...nests, createNest(kind, spot)] });
  // One egg at a time: with an empty hand, the next tap can be to see who is in it.
  ui.setBasket(null);
  sound.create();
  navigator.vibrate?.(14);
  return true;
}
/** Puts the egg down as near as it will go to where the player is, without having to point. */
export function placeHere(p: Planet) {
  const kind = useUi.getState().basket;
  if (!kind || stroll.planetId !== p.id || !placeEgg(p, kind, stroll.at, 0.3)) return;
  const laid = useUniverse.getState().planets.find((x) => x.id === p.id)?.nests?.at(-1);
  if (laid) stroll.go(placeOf(laid));
}
/** Whether an egg of this kind could be put down just here. */
export const suits = (p: Planet, kind: Creature, at: Point) => { const s = grounds.get(p.id)?.()?.(at); return !!s && canLay(kind, s); };

/** Whether the player has the egg basket, and this is a world to use it on. */
export const canUseBasket = (p: Planet | undefined, completed: readonly string[]) => !!p && hasGift('eggs', completed) && hasGround(p.type) && p.life > 0.1;
/** Picks an egg out of the basket, or puts it back. */
export function chooseEgg(kind: Creature | null) {
  const ui = useUi.getState();
  ui.setBasket(ui.basket === kind ? null : kind);
  useSettings.getState().set({ showAnimals: true });
  sound.select();
}

/** Who there is to see from down here: each family in turn, by where its little one is. */
export function nextFamily(by = 1) {
  const { families } = herds;
  if (!families.length) return;
  const here = stroll.following ? families.findIndex((f) => f.members.includes(stroll.following!))
    : families.reduce((best, f, i) => (apart(f.members[0]!.at, stroll.at) < apart(families[best]!.members[0]!.at, stroll.at) ? i : best), 0);
  const close = apart(families[here]!.members[0]!.at, stroll.at) < 0.09;
  const to = families[(here + (close ? by : 0) + families.length) % families.length]!.members[0]!;
  stroll.go(to.at, undefined, USUAL_REACH);
  sound.select();
}
/** Whoever is closest to the middle of the view, if they are near enough to talk to. */
export function nearest(): Animal | null {
  let best: Animal | null = null;
  let least = 0.16;
  for (const a of herds.animals) {
    const far = apart(a.at, stroll.at) - (a.young ? 0.02 : 0);
    if (far < least) { least = far; best = a; }
  }
  return best;
}
/** What the camera has in front of it down on a world, if they are up. */
export function companyInView(): string | null {
  const a = useUi.getState().down ? nearest() : null;
  return a && a.asleep < 0.5 ? KINDS[a.kind].family : null;
}
export function follow(a: Animal | null) {
  if (a) stroll.follow(a);
  else stroll.following = null;
  sound.select();
}
