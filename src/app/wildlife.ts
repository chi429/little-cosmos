/** What a player can do with the animals on a world, and what the animals do about it. */
import { sound } from '../audio/engine';
import { useMissions } from '../store/missionStore';
import { animalsOut, useSettings } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import { focusPlanet } from '../hooks/useFocusPlanet';
import { hasGift } from '../missions/catalog';
import {
  CREATURES, EGG_WARM_C, KINDS, MAX_FAMILIES, belongs, canLay, createNest, expected, familiesOf, hasHiddenSea, isWarm, layEggs, layNear, layingAgain, placeOf,
  settleEgg, thrives, type Signs,
} from '../simulation/creatures';
import { faceStep, facesOf, ringing } from '../simulation/crystal';
import { hasMet, knows, metId, oneOf, pageOf, type Page } from '../simulation/fieldGuide';
import { grounds } from '../simulation/ground';
import { LIFE_MAX_C, surfaceTemperature } from '../simulation/habitability';
import { firstLights } from '../simulation/firstLights';
import { hatching } from '../simulation/hatching';
import { BREAKS_AT, rising } from '../simulation/rising';
import { AWAKE_SECONDS, herds, type Animal, type Happening } from '../simulation/herds';
import { homeStep, voiceOf } from '../simulation/music';
import { natureOf, upbringing, type Sort, type Trait } from '../simulation/nature';
import { hasGround, isGiant } from '../simulation/planetFactory';
import { runtime, type Body } from '../simulation/runtime';
import { songs } from '../simulation/songs';
import { USUAL_REACH, stroll } from '../simulation/stroll';
import { DEEP_SKY, VERSES, isStillSecret, sungFlag, versesSung } from '../missions/deepSky';
import type { MissionProgress } from '../missions/missionEngine';
import { FIRST_FOOTPRINTS } from '../missions/firstFootprints';
import { standFor, starStory } from '../missions/fallenStar';
import type { Creature, Nest, Planet } from '../types/planet';
import { apart, between, dot, level, spinForSun, towards, turn, turned, walk, type Point } from '../utils/sphere';

const worldOf = (id: string | null) => useUniverse.getState().planets.find((p) => p.id === id);
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The way to the star, from a world. */
export const sunFrom = (b: Body): Point => {
  const far = Math.hypot(b.x, b.y, b.z) || 1;
  return { x: -b.x / far, y: -b.y / far, z: -b.z / far };
};

/** Whether this is the world that a mission being played is about. */
export const isAbout = (missionId: string, planetId: string) => {
  const { progress } = useMissions.getState();
  return progress.status === 'active' && progress.missionId === missionId && progress.planetId === planetId;
};
/** Whether this world is where a mission about somebody who lives there is being played. */
export const isTheirStory = ({ status, missionId, planetId }: MissionProgress, id: string | null) =>
  status === 'active' && planetId === id && (missionId === FIRST_FOOTPRINTS || missionId === DEEP_SKY);
/** Remembers something for a mission that goes down to a world, if this is the one. */
export const mark = (flag: string, planetId: string) => {
  const { progress } = useMissions.getState();
  if (isTheirStory(progress, planetId) || starStory(progress, planetId)) useMissions.getState().mark(flag);
};

/** Makes a world quiet, or wakes everybody on it. Nobody is lost: they are exactly where they were. */
export function setQuiet(planetId: string, quiet: boolean) {
  if (!quiet) return withCompany(planetId, () => {}, true);
  useUi.getState().setBasket(null);
  useUniverse.getState().updatePlanet(planetId, { quiet: true });
  sound.select();
}
/**
 * Does something that needs somebody to be there. If the player has put them away, they are asked
 * first: nobody ever comes back without being invited. `invited` says that they have been already.
 */
export function withCompany(planetId: string | null, then: () => void, invited = false) {
  const p = worldOf(planetId);
  if (animalsOut(p)) return then();
  const everywhere = !useSettings.getState().showAnimals;
  const wake = () => {
    if (everywhere) useSettings.getState().set({ showAnimals: true });
    if (p?.quiet) useUniverse.getState().updatePlanet(p.id, { quiet: undefined });
    sound.select();
    then();
  };
  if (!everywhere && invited) return wake();
  useUi.getState().ask(everywhere
    ? { title: 'The animals are put away', body: `Nobody can be seen while animals are off in Settings.${p?.quiet ? ` ${p.name} is a quiet world, too.` : ''} Bring everybody back?`, yes: 'Bring them back', no: 'Not now', then: wake }
    : { title: `${p!.name} is a quiet world`, body: 'Wake its families? They are asleep, right where you left them.', yes: 'Wake them', no: 'Keep it quiet', then: wake });
}
/** Whether somebody is singing here who hasn't shown themselves yet, so that nothing else should give them away. */
export const hushed = (planetId: string | null) => isStillSecret(useMissions.getState().progress, planetId);
const hasFlag = (flag: string) => useMissions.getState().progress.flags.includes(flag);
/** What a world is like for anybody laid there today. */
const today = (p: Planet) => upbringing(p, useUniverse.getState().star);
/** What those who hide are waiting for. */
export const signsOn = (p: Planet): Signs => ({ song: useMissions.getState().completed.includes(DEEP_SKY), rung: ringing.heard(p.id) });
/** Whoever is about to lay the first eggs of their kind on a world. */
export const expectedOn = (p: Planet) => expected(p, currentWarmth(), signsOn(p));

/** How far off somebody can be heard, in radians: a song in the clouds goes a very long way. */
const CARRIES = 0.13;
const SONG_CARRIES = 0.6;
/** How loud something there sounds from where the player is, and from which side. */
export function hearingOf(at: Point, carries: number): { level: number; pan: number } {
  const right = turn(stroll.facing, stroll.at, -Math.PI / 2);
  const far = apart(at, stroll.at);
  return { level: 0.2 / (1 + (far / carries) ** 2), pan: Math.max(-1, Math.min(1, dot(level(at, stroll.at), right) * Math.min(1, far / 0.05))) };
}
export const hearing = (a: Animal): { level: number; pan: number } =>
  (stroll.planetId === herds.planetId ? hearingOf(a.at, a.kind === 'skywhale' ? SONG_CARRIES : CARRIES) : { level: 0.1, pan: 0 });
export function callOf(a: Animal, soft = 1, delay = 0) {
  const p = worldOf(herds.planetId);
  const { level: loud, pan } = hearing(a);
  if (!p || loud * soft <= 0.006) return;
  // Those in thick fur would rather hum.
  if (a.kind === 'grazer' && a.form[2] > 0.5) sound.hum(a.young, loud * soft, pan, delay);
  else sound.call(voiceOf(p), a.kind, homeStep(p), a.young, loud * soft, pan, delay);
}

/** A world somebody could stand on, or float over. */
export const canGoDown = (p: Planet | undefined): p is Planet => !!p && grounds.has(p.id);

/** Somewhere worth arriving at: by the family the player has come to see, or the one nearest to what they were looking at, or on the nearest shore. */
function landing(p: Planet, view: Point, to?: number): { at: Point; facing: Point } {
  const told = standFor(useMissions.getState().progress, p.id);
  if (told) return told;
  const lost = hushed(p.id) && !hasFlag('found');
  const families = herds.planetId === p.id && !lost ? herds.families.filter((f) => f.members.length) : [];
  const near = families.find((f) => f === herds.families[to ?? -1]) ?? [...families].sort((a, b) => dot(b.members[0]!.at, view) - dot(a.members[0]!.at, view))[0];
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

/** The nearest way to face, to the one given, with the sun to one side once it stands this high. */
export function sidelit(b: Body, at: Point, facing: Point, sun: number): Point {
  const to = towards(at, turned(sunFrom(b), { ...b, spin: spinForSun(at, sunFrom(b), b, sun) }, 'own'));
  const [one, other] = [turn(to, at, ASIDE), turn(to, at, -ASIDE)];
  return dot(one, facing) > dot(other, facing) ? one : other;
}

/** Everything on a giant is so large that it has to be looked at from further off. */
export const GIANT_REACH = 0.62;
/** How high the sun stands when somebody arrives, and once they have asked for the night or the day. */
const MORNING = 0.5;
const DAY = 0.62;
const NIGHT = -0.42;
/** The same over a sea of cloud, which is loveliest by a low sun. */
const EARLY = 0.3;
/** And just before dawn, for anybody who has a light in the clouds to follow. */
const BEFORE_DAWN = -0.13;
/** How far to one side of the player the sun is then, in radians, so that every hill has a bright side and a dark one. */
const ASIDE = 1.2;
/** Seconds the sky takes to turn from day to night. */
const WHEEL_SECONDS = 5;

/** Where the player has asked to go down before the scene had put that world up. It goes there as soon as it can. */
let wish: { id: string; to?: number } | null = null;
export function keepWish() {
  if (!wish) return;
  const { id, to } = wish;
  if (useUniverse.getState().selectedId !== id || useUi.getState().view !== 'planet') wish = null;
  else if (grounds.has(id) && runtime.bodies.has(id)) goDown(to);
}

/** Comes down to the ground of the world being visited, in morning light, by the family of a nest if one is given. */
export function goDown(to?: number) {
  const ui = useUi.getState();
  const { selectedId } = useUniverse.getState();
  const b = selectedId ? runtime.bodies.get(selectedId) : undefined;
  wish = null;
  if (ui.spectacle || ui.dialog || ui.down) return;
  if (!canGoDown(worldOf(selectedId)) || !b) { if (selectedId) wish = { id: selectedId, to }; return; }
  // Some stories can't be told without anybody there.
  const out = animalsOut(worldOf(selectedId));
  if (!out && isTheirStory(useMissions.getState().progress, selectedId)) return withCompany(selectedId, () => goDown(to));
  if (out && expectedOn(worldOf(selectedId)!).length && !firstLights.waiting.has(selectedId!)) layFirstEggs(worldOf(selectedId)!);
  const p = worldOf(selectedId)!;
  const ground = grounds.get(p.id)?.();
  if (ground && out) herds.visit(p, ground, currentWarmth());
  const { at, facing } = landing(p, turned(viewer.from(b), b, 'own'), to);
  // Someone who was looking at the dark side has come to see the night.
  const giant = isGiant(p.type);
  const dark = ui.night || starStory(useMissions.getState().progress, p.id)?.kept === false;
  const sun = hushed(p.id) ? BEFORE_DAWN : dark ? NIGHT : giant ? EARLY : MORNING;
  const ahead = giant ? sidelit(b, at, facing, sun) : facing;
  if (hushed(p.id)) hideChoir(p, at, ahead);
  stroll.arrive(p.id, at, ahead, giant ? GIANT_REACH : USUAL_REACH);
  stroll.wheelTo(sun, sunFrom(b), b, calm() ? 0 : 2.4, !dark);
  ui.setDown(true);
  mark('down', p.id);
  sound.air();
}
/** How far off the singers of The Deep Sky are to begin with, and to which side of straight ahead. */
const FAR_OFF = 1;
const ASTRAY = 0.42;
/** Sees to it that somebody is singing in the clouds: a long way off to begin with, and close by for anyone who has found them once already. */
function hideChoir(p: Planet, at: Point, facing: Point) {
  const [found, others] = [hasFlag('found'), (p.nests ?? []).filter((n) => n.kind !== 'skywhale')];
  if (found && others.length < (p.nests?.length ?? 0)) return;
  const b = runtime.bodies.get(p.id);
  // On the darker side, where their light shows best.
  const side = b && between(facing, towards(at, turned(sunFrom(b), b, 'own')), at) > 0 ? -1 : 1;
  const there = walk(at, turn(facing, at, side * ASTRAY), found ? 0.2 : FAR_OFF).at;
  useUniverse.getState().updatePlanet(p.id, { nests: [...others, createNest('skywhale', there, 'home', today(p))] });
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

/** What to say about eggs that nobody saw being laid. */
function newsOf(p: Planet, laid: readonly Nest[]): [title: string, body: string] {
  const [{ kind }] = laid as [Nest];
  if (kind === 'skywhale') return [`Somebody is singing on ${p.name}`, 'Go down into the clouds and listen.'];
  if (kind === 'beetle') return ['Something in there heard you', `There’s an egg on ${p.name} now. Tap it.`];
  if (kind === 'ray' && laid.length === 1 && hasHiddenSea(p, currentWarmth())) return [`There’s a light under the ice on ${p.name}`, 'Tap it and find out who is down there.'];
  return [laid.length > 1 ? `Somebody has laid eggs on ${p.name}` : `Somebody${p.nests ? ' new' : ''} has laid an egg on ${p.name}`, 'Look for the lights along the shore, and tap one.'];
}
/** The first eggs of a world that is ready for them, on the side the player can see. Says whether there was anywhere to lay any. */
export function layFirstEggs(p: Planet): boolean {
  const b = runtime.bodies.get(p.id);
  const ground = grounds.get(p.id)?.();
  if (!b || !ground) return false;
  // Tansy has only one egg, and finding it is up to the player. It has been there longer than anybody can remember.
  const alone = isAbout(FIRST_FOOTPRINTS, p.id);
  const before = p.nests ?? [];
  let laid = layEggs(ground, turned(viewer.from(b), b, 'own'), alone ? ['grazer'] : expectedOn(p), before, alone ? undefined : today(p));
  if (!laid.length) return false;
  // Sky whales have been there all along, and never needed anybody to wake them.
  laid = laid.map((n) => (n.kind === 'skywhale' ? { ...n, stage: 'home' } : n));
  if (!alone) { sound.life(); useUi.getState().toast(...newsOf(p, laid)); }
  useUniverse.getState().updatePlanet(p.id, { nests: [...before, ...laid] });
  return true;
}

/** What is different about a world, for whoever is laid there next. */
const DIFFERENT: Record<Trait, string> = {
  tall: 'Hardly anything weighs much here now.', wide: 'Everything weighs so much more here now.', fur: 'This one was laid in the cold.', ears: 'This one was laid in the heat.',
  grand: 'There’s so much more room here now.', dark: 'This one was laid in dim red light.', pale: 'This one was laid in fierce blue light.',
};
/** A family whose world has changed lays another egg, for somebody who will be at home in it. Says whether one did. */
export function layAgain(p: Planet): boolean {
  const now = today(p);
  const from = layingAgain(p, currentWarmth(), now);
  const ground = from && grounds.get(p.id)?.();
  if (!from || !ground) return false;
  const nests = p.nests!;
  const family = herds.planetId === p.id ? herds.families[nests.indexOf(from)] : undefined;
  const at = layNear(ground, family?.middle ?? placeOf(from), from.kind, nests);
  if (!at) return false;
  const [was, is] = [natureOf(from.kind, from.raised), natureOf(from.kind, now)];
  const [most] = (Object.keys(is) as Trait[]).sort((a, b) => is[b] - was[b] - (is[a] - was[a]));
  const because = is[most!] - was[most!] > 0.2 ? (most === 'grand' && from.kind === 'flyer' ? 'The air is so much thicker here now.' : DIFFERENT[most!]) : 'Things have changed here.';
  useUniverse.getState().updatePlanet(p.id, { nests: [...nests, createNest(from.kind, at, 'egg', now)] });
  sound.life();
  useUi.getState().toast(`The ${KINDS[from.kind].family} on ${p.name} has laid another egg`, `${because} Who will it be?`);
  return true;
}

let grumbled = 0;
/** Says why an egg won't hatch, but not every time. */
function tooCold(p: Planet) {
  const now = performance.now();
  // The mission says so already.
  if (now - grumbled < 5000 || isAbout(FIRST_FOOTPRINTS, p.id)) return;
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

/** Goes down to a world for whatever a mission wants there. Says whether the player was down there already. */
export function isDownOn(planetId: string): boolean {
  const ui = useUi.getState();
  if (ui.down && stroll.planetId === planetId) return true;
  if (useUniverse.getState().selectedId !== planetId || ui.view !== 'planet') focusPlanet(planetId);
  goDown();
  return false;
}
/** How much nearer to the singers one press of the button goes. */
const LEG = 0.46;
export function followSong(planetId: string): void {
  if (!animalsOut(worldOf(planetId))) return withCompany(planetId, () => followSong(planetId));
  if (useUi.getState().spectacle || !isDownOn(planetId)) return;
  const { singer } = herds;
  if (!singer) return;
  const far = apart(stroll.at, singer.at);
  stroll.go(walk(stroll.at, towards(stroll.at, singer.at), Math.min(far, LEG)).at);
  sound.select();
}

/** Seconds since the player last sang to somebody in the clouds, since the last verse, and since somebody began to sing to the player. */
const chorus = { since: Infinity, wait: 0, sung: 0 };
/** How long they think about it before they answer, and how long there is nothing at all to be heard after the last verse. */
const ANSWERS_AFTER = 1.6;
const COMES_AFTER = 3.4;
/** The player sings to whoever is down there. Says whether there is anybody near enough to sing to. */
export function singBack(planetId: string): boolean {
  if (!animalsOut(worldOf(planetId))) { withCompany(planetId, () => singBack(planetId)); return true; }
  if (useUi.getState().spectacle || !isDownOn(planetId) || !hushed(planetId) || !hasFlag('found')) return false;
  const verse = versesSung(useMissions.getState().progress.flags);
  if (verse >= VERSES || chorus.since < ANSWERS_AFTER) return true;
  chorus.since = 0;
  sound.singBack(verse);
  songs.spread(stroll.at, true);
  navigator.vibrate?.([10, 50, 14]);
  return true;
}
/** Once somebody is this near, the song has been followed to where it comes from. */
const FOUND = 0.26;
/** How closely they swim round whoever has found them, after each verse. */
const ROUNDS = [0.27, 0.2, 0.14, 0.1] as const;
/** How long somebody goes on singing to whoever has said hello: until it has been right out of the clouds and back. */
const SERENADE = 8;
/** Keeps the singers of The Deep Sky out of sight, has them answer, and brings them up when it is time. */
export function minstrels(dt: number) {
  const ui = useUi.getState();
  const { flags, planetId } = useMissions.getState().progress;
  // Wherever the player has got to by then.
  chorus.sung = planetId && isAbout(DEEP_SKY, planetId) && flags.includes('greeted') ? chorus.sung + dt : 0;
  if (chorus.sung > SERENADE) mark('hello', planetId!);
  const id = herds.planetId;
  const secret = hushed(id);
  const verse = versesSung(flags);
  const here = ui.down && stroll.planetId === id;
  herds.hush = secret ? { round: here && flags.includes('found') ? stroll.at : null, far: ROUNDS[verse]! } : null;
  chorus.since += dt;
  // The day waits for them, however long it takes to find them.
  const b = secret && here && !stroll.wheel && !rising.current ? runtime.bodies.get(id!) : undefined;
  if (b) b.spin += Math.atan2(Math.sin(spinForSun(stroll.at, sunFrom(b), b, stroll.hour) - b.spin), Math.cos(spinForSun(stroll.at, sunFrom(b), b, stroll.hour) - b.spin)) * (1 - Math.exp(-1.5 * dt));
  const { singer } = herds;
  const p = worldOf(id);
  if (!secret || !here || !singer || !p || ui.spectacle || ui.photo || ui.dialog) { chorus.wait = 0; return; }
  if (!flags.includes('found')) {
    if (apart(singer.at, stroll.at) > FOUND) return;
    mark('found', p.id);
    herds.sing(singer);
  } else if (verse < VERSES) {
    if (chorus.since < ANSWERS_AFTER || chorus.since - dt >= ANSWERS_AFTER) return;
    mark(sungFlag(verse + 1), p.id);
    // After the last verse nobody answers.
    if (verse + 1 < VERSES) herds.sing(singer); else singer.until = 99;
  } else if ((chorus.wait += dt) > COMES_AFTER) showRising(p, singer);
}

/** They have made up their minds: everything else steps aside, and somebody the size of a country comes up to see who it is. */
function showRising(p: Planet, singer: Animal) {
  const b = runtime.bodies.get(p.id);
  const family = herds.families[singer.nest];
  if (!b || !family) return;
  const ui = useUi.getState();
  rising.begin(p.id, singer.nest, stroll.at, stroll.facing, sunFrom(b), b, family.members, innerWidth < innerHeight);
  ui.setSpectacle(true);
  ui.setBasket(null);
  sound.rise(BREAKS_AT);
}
/** The moment is over, or has been cut short. They stay up where they can be seen, and the player stays with them. */
export function endRising() {
  const c = rising.current;
  if (!c) return;
  const b = runtime.bodies.get(c.planetId);
  if (b) b.spin = c.spins[1];
  rising.finish();
  chorus.wait = 0;
  mark('risen', c.planetId);
  // Nobody hides from here on, not even for the rest of this frame.
  herds.hush = null;
  if (herds.planetId === c.planetId) {
    herds.goOn(c.nest);
    if (herds.singer) stroll.follow(herds.singer);
  }
  useUi.getState().setSpectacle(false);
}

export function openEgg(planetId: string, nest: number) {
  useUniverse.getState().setNest(planetId, nest, 'out');
  mark('hatched', planetId);
  useMissions.getState().discover('hello-world');
  sound.hatch();
  navigator.vibrate?.([12, 60, 12, 90, 30]);
}

/** Writes somebody down in the field guide, the first time that anybody like them has said hello. */
function introduce(a: Animal, p: Planet) {
  const { discoveries, discover } = useMissions.getState();
  const page = pageOf(a.kind, p.nests?.[a.nest]?.raised);
  if (hasMet(page.id, discoveries)) return;
  discover(metId(page.id));
  useUi.getState().toast(`You’ve met ${oneOf(page)}`, page.why);
}

/** The worlds where anybody like this lives, and in which nest. */
export const homesOf = (id: Sort, planets: readonly Planet[]) => planets.flatMap((planet) => {
  const nest = planet.nests?.findIndex((n) => n.stage !== 'egg' && belongs(n.kind, planet.type) && pageOf(n.kind, n.raised).id === id) ?? -1;
  return nest < 0 ? [] : [{ planet, nest }];
});
/** Puts the book away and goes to see them. */
export function visitHome(planetId: string, nest: number): void {
  const ui = useUi.getState();
  if (!animalsOut(worldOf(planetId))) return withCompany(planetId, () => visitHome(planetId, nest));
  ui.close();
  const family = ui.down && stroll.planetId === planetId && herds.planetId === planetId ? herds.families[nest] : undefined;
  if (family?.members.length) return stroll.go(family.members[0]!.at);
  ui.setDown(false);
  focusPlanet(planetId);
  goDown(nest);
}
/** What they sound like, for the page they are on. */
export function hearVoice({ kind, type, raised }: Page) {
  if (kind === 'grazer' && natureOf(kind, raised).fur > 0.5) sound.hum(false, 0.24);
  else sound.call(voiceOf({ type, voice: null }), kind, 13, false, 0.2);
}

/** How many of one family have been said hello to just now. */
let greeting = { nest: -1, count: 0, at: 0 };
/** Somebody who was said hello to while they were still climbing out. They answer as soon as they can. */
let early: Animal | null = null;

/** Somebody has been tapped: an egg rocks, and then opens; anyone awake says hello. */
export function meet(a: Animal) {
  const p = worldOf(herds.planetId);
  if (!p || useUi.getState().spectacle || hushed(p.id)) return;
  const warmth = currentWarmth();
  const nest = p.nests?.[a.nest];
  const unborn = nest?.stage === 'egg';
  if (a.asleep >= 1) {
    const again = a.rocked < AWAKE_SECONDS;
    herds.hello(a);
    sound.knock();
    navigator.vibrate?.(10);
    if (!thrives(a.kind, p, warmth) || (unborn && !isWarm(p, warmth, nest))) return tooCold(p);
    if (!again || !unborn) return;
    if (p.nests!.every((n) => n.stage === 'egg')) return showHatching(p, a);
    openEgg(p.id, a.nest);
    return;
  }
  if (a.asleep > 0) { if (a.waking) early = a; return; }
  herds.hello(a);
  callOf(a, 1.4);
  navigator.vibrate?.(8);
  // On a giant there is somebody's answer to wait for.
  mark(isAbout(DEEP_SKY, p.id) ? 'greeted' : 'hello', p.id);
  introduce(a, p);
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

/** Everybody who was met in the story that has just ended, who have to fit in the picture behind the message. */
export function reunion(): readonly Animal[] | null {
  const { progress: { missionId, planetId } } = useMissions.getState();
  const deep = missionId === DEEP_SKY;
  if (useUi.getState().dialog !== 'complete' || !(deep || missionId === FIRST_FOOTPRINTS) || planetId !== herds.planetId) return null;
  const members = herds.families.find((f) => f.kind === (deep ? 'skywhale' : 'grazer') && f.stage === 'home')?.members ?? null;
  // There is no room for three whales on a phone.
  return deep && innerWidth < innerHeight ? members?.slice(0, 2) ?? null : members;
}

/** Does the next thing for anyone who would rather press a button than find somebody small. */
export function helpAlong(what: 'tap-egg' | 'say-hello' | 'follow-home', planetId: string): void {
  const ui = useUi.getState();
  if (!animalsOut(worldOf(planetId))) return withCompany(planetId, () => helpAlong(what, planetId));
  if (ui.spectacle) return;
  if (useUniverse.getState().selectedId !== planetId || (ui.view !== 'planet' && !ui.down)) focusPlanet(planetId);
  // The first tap is worth being there for.
  if (!ui.down) goDown();
  if (isAbout(DEEP_SKY, planetId)) {
    const a = herds.planetId === planetId ? herds.singer : undefined;
    if (!a) return;
    if (apart(a.at, stroll.at) > 0.12) stroll.follow(a);
    return meet(a);
  }
  const little = herds.planetId === planetId ? herds.families.find((f) => f.kind === 'grazer' && f.stage !== 'home')?.members[0] : undefined;
  if (what === 'tap-egg') return void (little && meet(little));
  if (!little) return;
  if (what === 'follow-home') return follow(little);
  if (apart(little.at, stroll.at) > 0.05) stroll.follow(little);
  meet(little);
}

/** Notes what has just happened, for sound. Sights are up to the scene. */
export function hear(h: Happening) {
  if (h.kind === 'call' && h.animal.kind === 'skywhale') songs.spread(h.animal.at);
  if (h.kind === 'splash') { const { level: loud } = hearing(h.animal); if (loud > 0.012) sound.splash(Math.min(1, loud * 5), h.leaving); }
  else if (h.kind === 'call') callOf(h.animal, h.quiet ? 0.4 : 1);
  else if (h.kind === 'ring') {
    const face = facesOf(worldOf(herds.planetId)?.seed ?? 0)[h.tile];
    const { level: loud, pan } = hearing(h.animal);
    if (face && loud > 0.012) sound.play('crystal', faceStep(face), loud * 0.5, pan, true);
  }
  else if (h.kind === 'woke') {
    callOf(h.animal, h.animal.young ? 1.2 : 0.5);
    if (early !== h.animal) return;
    early = null;
    meet(h.animal);
  }
}

/** Puts an egg from the basket down on a world, as near to where it was dropped as it can lie. */
export function placeEgg(p: Planet, kind: Creature, at: Point, reach?: number): boolean {
  const ui = useUi.getState();
  const nests = p.nests ?? [];
  const { family, where } = KINDS[kind];
  if (familiesOf(nests, kind) >= MAX_FAMILIES) {
    ui.toast(`${p.name} has room for ${MAX_FAMILIES} ${family}s`, 'Try one of the others, or another world.');
    return false;
  }
  const ground = grounds.get(p.id)?.();
  const spot = ground && settleEgg(ground, at, kind, reach);
  if (!spot || nests.some((n) => apart(placeOf(n), spot) < 0.05)) {
    ui.toast(spot ? 'There’s an egg there already' : `That one has to be ${where}`, 'Tap somewhere else.');
    return false;
  }
  useUniverse.getState().updatePlanet(p.id, { nests: [...nests, createNest(kind, spot, 'egg', today(p))] });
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

const COMMON: ReadonlySet<Creature> = new Set(['grazer', 'whale', 'flyer']);
/** The eggs in the basket that suit a world. Those of anybody out of the ordinary are only there once one of them has been met. */
export const eggsFor = (p: Planet, warmth: number, discoveries: readonly string[]): Creature[] =>
  CREATURES.filter((k) => belongs(k, p.type) && (COMMON.has(k) || knows(k, discoveries)) && (!hasGround(p.type) || p.life > 0.1 || (k === 'ray' && hasHiddenSea(p, warmth))));
/** Whether the player has the egg basket, and this is a world to use it on. */
export const canUseBasket = (p: Planet | undefined, warmth: number, completed: readonly string[], discoveries: readonly string[]) =>
  !!p && hasGift('eggs', completed) && eggsFor(p, warmth, discoveries).length > 0;
/** Picks an egg out of the basket, or puts it back. */
export function chooseEgg(kind: Creature | null) {
  const ui = useUi.getState();
  ui.setBasket(ui.basket === kind ? null : kind);
  sound.select();
}

/** Who there is to see from down here: each family in turn, by where its little one is. */
export function nextFamily(by = 1) {
  const families = herds.families.filter((f) => f.members.length);
  if (!families.length || hushed(herds.planetId)) return;
  const here = stroll.following ? families.findIndex((f) => f.members.includes(stroll.following!))
    : families.reduce((best, f, i) => (apart(f.members[0]!.at, stroll.at) < apart(families[best]!.members[0]!.at, stroll.at) ? i : best), 0);
  const close = apart(families[here]!.members[0]!.at, stroll.at) < Math.max(0.09, KINDS[families[here]!.kind].size * 3);
  const to = families[(here + (close ? by : 0) + families.length) % families.length]!.members[0]!;
  stroll.go(to.at, undefined, to.kind === 'skywhale' ? GIANT_REACH : USUAL_REACH);
  sound.select();
}
/** Whoever is closest to the middle of the view, if they are near enough to talk to. */
export function nearest(): Animal | null {
  if (hushed(herds.planetId)) return null;
  let best: Animal | null = null;
  let least = 1;
  for (const a of herds.animals) {
    const { size } = KINDS[a.kind];
    // Next to how far off anybody of that size can be spoken to.
    const far = (apart(a.at, stroll.at) - (a.young ? 0.02 : 0)) / Math.max(0.16, size * 5);
    if (far < least) { least = far; best = a; }
  }
  return best;
}
/** What the camera has in front of it down on a world, if they are up. */
export function companyInView(): string | null {
  const a = useUi.getState().down ? nearest() : null;
  return a && a.asleep < 0.5 ? `${KINDS[a.kind].family} of ${pageOf(a.kind, worldOf(herds.planetId)?.nests?.[a.nest]?.raised).many}` : null;
}
export function follow(a: Animal | null) {
  if (a) stroll.follow(a);
  else stroll.following = null;
  sound.select();
}
