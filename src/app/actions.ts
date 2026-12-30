/** Player actions that touch more than one system: state, effects and sound. */
import { sound } from '../audio/engine';
import { choosePlanet, focusBelt, focusPlanet, focusStar } from '../hooks/useFocusPlanet';
import { MISSIONS, hasGift, partnerWanted } from '../missions/catalog';
import { currentStepIndex, type MissionAction, type MissionProgress } from '../missions/missionEngine';
import { carryingStep, redGiant } from '../missions/redGiant';
import { VANISHING_STAR, VESPER } from '../missions/vanishingStar';
import { stableSystem } from '../missions/stableSystem';
import { twoMoons } from '../missions/twoMoons';
import { backup } from '../persistence/saveManager';
import { LOOSER, ageing, giantIs, type Cue } from '../simulation/ageing';
import { carrier, findShelter, isSnug, living, stranded } from '../simulation/carrying';
import { thrown } from '../simulation/comets';
import { beamAngle, eclipses, isLate, shadowsOn, wellPlaced } from '../simulation/eclipse';
import { DRIFT, firstLights } from '../simulation/firstLights';
import { NIGHT_TURN, findLanterns, grounds, lookAt } from '../simulation/ground';
import { PETALS, loom, partnerOf, settle, type Weave } from '../simulation/harmony';
import { hearts } from '../simulation/hearts';
import { cloudSeed, greatStorm } from '../simulation/clouds';
import { takeAfterGiant } from '../simulation/giants';
import { MAX_PLANETS, TRIO, findOpenDistance } from '../simulation/planetFactory';
import { moonMotion, type Break, type Point } from '../simulation/moons';
import { ACCENTS, stepOf, voiceOf } from '../simulation/music';
import { ringBands, ringEdges } from '../simulation/rings';
import { tip } from '../simulation/sculpt';
import { ride } from '../simulation/ride';
import { runtime, type Body } from '../simulation/runtime';
import { FIRST_LIGHT, canAddWater, canSeedLife, canThickenAir } from '../simulation/terraforming';
import { useMissions } from '../store/missionStore';
import { useSettings } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { chosenSun, currentPlacing, currentWarmth, useUniverse, type UniverseState } from '../store/universeStore';
import { DEFAULT_STAR, MAX_STARS, addSun, darkShare, fallsDark, isAlone, isDark, isHanded, removeSun, sunsOf, swapSun, type StarType } from '../simulation/stars';
import { visitors, type VisitorKind } from '../simulation/visitors';
import { wrecks } from '../simulation/wreck';
import type { GiantLike, Planet, PlanetType } from '../types/planet';
import { DEEP_SKY } from '../missions/deepSky';
import { FIRST_FOOTPRINTS } from '../missions/firstFootprints';
import { findStar, keepStar, liftStar, watchSky } from './fallenStar';
import { giveCrumb, kindle, meetTwoStars, pictureHole, story } from './vanishingStar';
import { followSong, goDown, helpAlong, singBack, withCompany } from './wildlife';
import type { Scale } from '../utils/math';
import { turned } from '../utils/sphere';

const planet = (id: string | null) => useUniverse.getState().planets.find((p) => p.id === id);
const isFull = () => {
  useUi.getState().toast('The system is full', `Remove a world to make room. ${MAX_PLANETS} is the limit.`);
  return null;
};

export function createWorld(type: PlanetType) {
  const id = useUniverse.getState().addPlanet(type);
  if (!id) return isFull();
  useUi.getState().pulse({ kind: 'create', planetId: id });
  choosePlanet(id);
  sound.create();
  return id;
}

export function removeWorld(id: string) {
  const b = runtime.bodies.get(id);
  if (b) useUi.getState().pulse({ kind: 'remove', planetId: id, at: { x: b.x, y: b.y, z: b.z, radius: b.radius } });
  const eggs = planet(id)?.nests?.length ?? 0;
  useUniverse.getState().removePlanet(id);
  if (eggs) useUi.getState().toast('Everybody is safe', `Their eggs are back in the basket.`);
  stepBack();
  sound.remove();
}

/** A world the star has just taken hold of, until the camera has gone in to see it. */
let worthSeeing: string | null = null;

/** The star pulls at whatever is too close to it. It waits for anybody busy on a world, or looking at something else that only happens once. */
export function letStarPull(dt: number) {
  const ui = useUi.getState();
  if (ui.down || ui.sculpting || ui.spectacle || ui.photo || ui.dialog || ride.id) return;
  const u = useUniverse.getState();
  const watched = u.selectedId;
  const pulled = u.pull(dt);
  if (!pulled) return;
  // Not while a hand is still on the slider, or the view would swing away from under it.
  if (worthSeeing && !ui.tuningOrbit) {
    const going = planet(watched);
    // Something this close to a black hole is best seen from beside the black hole.
    if (worthSeeing === watched && ui.view === 'system') ui.setView(going && isHanded(going.distance, u.star) ? 'star' : 'planet');
    worthSeeing = null;
  }
  // A black hole takes hold as a star does, and no harder.
  const dark = fallsDark(u.star);
  for (const p of pulled.caught) {
    if (p.id === watched) worthSeeing = p.id;
    ui.toast(`The ${dark ? 'black hole' : 'star'} has hold of ${p.name}`, p.nests?.length ? 'Everybody who lives there got away in time. Move it further out to save what is left.' : `${p.atmosphere > 0.02 ? 'Its air is going first. ' : ''}Move it further out to save it, or stay and watch.`);
    navigator.vibrate?.([20, 50, 20]);
  }
  for (const p of pulled.lost) {
    const b = runtime.bodies.get(p.id);
    if (b) ui.pulse({ kind: 'remove', planetId: p.id, at: { x: b.x, y: b.y, z: b.z, radius: b.radius * 1.6 } });
    sound.shatter();
    // The first one it is ever given is what the whole story has been leading up to.
    const first = dark && story()?.pictured && !story()?.ring;
    if (!first) ui.toast(`${p.name} is a ring of dust now`, dark
      ? 'It goes round the black hole, and shines as it falls in. You can bring it back from the black hole’s panel.'
      : 'It goes round its star with the rest. You can bring it back from the star’s panel.');
    useMissions.getState().discover('star-ring');
    noticeStars();
    if (first) return kindle();
    if (p.id !== watched) continue;
    if (ui.view === 'sizes') stepBack();
    else focusStar();
  }
}

/** Takes a world out of the star's reach, to the nearest place with room for it. */
export function moveToSafety(id: string) {
  const { planets, updatePlanet } = useUniverse.getState();
  const p = planet(id);
  if (!p) return;
  updatePlanet(id, { distance: findOpenDistance(p.type, planets.filter((o) => o.id !== id), currentPlacing()) });
  sound.safe(0);
}

/** Gives a world back what the star took. */
export function bringBack(id: string) {
  const here = !!planet(id);
  if (!useUniverse.getState().gatherDust(id)) return isFull();
  useUi.getState().pulse({ kind: 'create', planetId: id });
  if (!here) choosePlanet(id);
  sound.create();
  return id;
}

export function createAsteroidBelt() {
  const id = useUniverse.getState().addBelt();
  if (!id) return;
  focusBelt(id);
  sound.create();
}

export function removeAsteroidBelt(id: string) {
  useUniverse.getState().removeBelt(id);
  sound.remove();
}

/** What the stars there are now may show for the first time. */
function noticeStars() {
  const { star, dust } = useUniverse.getState();
  const dark = darkShare(star);
  const { discover } = useMissions.getState();
  if (dark > 0 && dark < 1) discover('dark-partner');
  if (dark > 0 && dust.length) discover('ring-of-light');
}

/** Changes the kind of whichever star is chosen. */
export function changeStar(type: StarType) {
  const u = useUniverse.getState();
  if (chosenSun(u).type === type) return;
  u.setStar(swapSun(u.star, u.starIndex, type));
  sound.create();
  noticeStars();
}

/** Why there can't be another star just now, or null if there can. */
export const noMoreStars = ({ star, mode }: Pick<UniverseState, 'star' | 'mode'>, { missionId, status }: MissionProgress): 'full' | 'story' | null =>
  sunsOf(star).length >= MAX_STARS ? 'full'
    // One is the story of a single star, whose warm zone everybody has to follow. In the other nothing may change but the giant.
    : mode === 'discovery' && (missionId === redGiant.id || missionId === VANISHING_STAR) && status === 'active' ? 'story' : null;

/** Gives the star some company. */
export function createSun() {
  const u = useUniverse.getState();
  if (noMoreStars(u, useMissions.getState().progress)) return;
  const star = addSun(u.star);
  u.setStar(star);
  const count = sunsOf(star).length;
  focusStar(count - 1);
  sound.create();
  if (isDark(u.star)) useUi.getState().toast('A partner for the black hole', 'They circle each other, and the worlds have a star to warm them again.');
  else useUi.getState().toast(count === MAX_STARS ? 'Three suns' : 'A second sun', 'Every world feels their light together, so it’s warmer now.');
  if (count === MAX_STARS) useMissions.getState().discover('three-suns');
  noticeStars();
}

export function removeChosenSun() {
  const u = useUniverse.getState();
  if (isAlone(u.star)) return;
  runtime.releaseSun(u.starIndex);
  u.setStar(removeSun(u.star, u.starIndex));
  u.selectStar(0);
  sound.remove();
}

export function closeInspector() {
  useUniverse.getState().select(null);
  stepBack();
}

/** Back to the whole system, or to the line-up if sizes are being compared. */
function stepBack() {
  const ui = useUi.getState();
  const empty = !useUniverse.getState().planets.length;
  if (empty) ui.setRealSizes(false);
  if (ui.view !== 'sizes' || empty) ui.setView('system');
}

/** Shows real sizes with the worlds side by side, or as they go round the star. */
export function compareSizes(how: 'side-by-side' | 'orbiting') {
  const ui = useUi.getState();
  if (ui.spectacle || !useUniverse.getState().planets.length) return;
  ui.setRealSizes(how === 'orbiting'); // first, so the camera knows how large everything will be
  ui.setView(how === 'orbiting' ? 'system' : 'sizes');
  sound.select();
}

/** Compares real sizes, or puts everything back to the size it usually is. */
export function toggleSizes() {
  const ui = useUi.getState();
  const { view } = ui;
  if (view !== 'sizes' && !ui.realSizes) return compareSizes('side-by-side');
  if (ui.spectacle) return;
  ui.setRealSizes(false);
  ui.setView(view !== 'sizes' ? view : useUniverse.getState().selectedId ? 'planet' : 'system');
  sound.select();
}

export function addWaterTo(id: string) {
  const p = planet(id);
  if (!p || !canAddWater(p, currentWarmth()).ok) return;
  useUniverse.getState().addWater(id);
  useUi.getState().pulse({ kind: 'water', planetId: id });
  focusPlanet(id);
  sound.water();
}

export function thickenAirOn(id: string) {
  const p = planet(id);
  if (!p || !canThickenAir(p, currentWarmth()).ok) return;
  useUniverse.getState().thickenAir(id);
  useUi.getState().pulse({ kind: 'air', planetId: id });
  focusPlanet(id);
  sound.air();
}

export function seedLifeOn(id: string) {
  const p = planet(id);
  if (!p || !canSeedLife(p, currentWarmth()).ok) return;
  const giant = giantIs(useUniverse.getState().star);
  if (giant && giant !== 'dark') return useUi.getState().toast('There isn’t time for life here', 'Earth was hundreds of millions of years old before there was any sign of life. A giant like this is gone long before that.');
  useUniverse.getState().seedLife(id);
  useUi.getState().pulse({ kind: 'life', planetId: id });
  focusPlanet(id);
  sound.life();
}

/** Steps back far enough to see a world's moons. The furthest out decides how far. */
export function showMoons(id: string) {
  const p = planet(id);
  if (!p) return;
  focusPlanet(id);
  useUi.getState().setMoon(p.moons ? p.moons - 1 : null);
}

/** Sends a moon spiralling in by itself, for anyone who would rather not drag it. */
export function sendMoonIn(id: string, moon: number) {
  const ui = useUi.getState();
  if (ui.spectacle || !moonMotion.sendIn(id, moon)) return;
  if (ui.view !== 'planet') ui.setView('planet');
  ui.setMoon(moon);
}

/** A moon has come too close. Its world gains a band of rings, and everything else steps aside to watch. */
export function breakMoon({ planetId, index, look, x, y, z }: Break) {
  const ui = useUi.getState();
  ui.setSpectacle(true); // first, so whatever this earns is announced afterwards
  useUniverse.getState().shatterMoon(planetId, index);
  moonMotion.remove(planetId, index);
  const p = planet(planetId);
  if (!p) return;
  const edges = ringEdges(ringBands(p));
  wrecks.begin({ planetId, at: { x, y, z }, look, inner: edges.at(-2) ?? 0, seed: Math.random() * 100 });
  ui.setMoon(null);
  if (ui.view === 'sizes') focusPlanet(planetId);
  sound.shatter();
  navigator.vibrate?.([40, 30, 160]);
}

/** Sends a moon round to where its shadow falls well onto its world. */
function intoBeam(id: string, moon: number) {
  const p = planet(id);
  const b = runtime.bodies.get(id);
  return !!p && !!b && moon < p.moons && moonMotion.turnTo(p, moon, runtime.time, beamAngle(p, b, moon, moonMotion.of(id), runtime.time));
}

/** Sends a moon round between its world and the star, where its shadow falls on the world. */
export function castShadow(id: string, moon: number, look = false) {
  if (intoBeam(id, moon)) eclipses.place(moon, true);
  if (look) useUi.getState().setNight(false); // comes round to the day side
}

/** Two shadows on one world at once: everything else steps aside, and the camera comes round to face them. */
export function showEclipse(id: string) {
  const ui = useUi.getState();
  if (ui.spectacle || ui.dialog || ui.photo || ui.sculpting || ui.down) return;
  // Shadows that were nearly over the edge come back, to have their moment in full view.
  const b = runtime.bodies.get(id);
  if (b) for (const s of shadowsOn(b, moonMotion.of(id))) if (isLate(s)) intoBeam(id, s.moon);
  eclipses.begin(id);
  ui.setSpectacle(true); // first, so whatever this earns is announced afterwards
  ui.setMoon(null);
  ui.setNight(false);
  sound.eclipse();
  navigator.vibrate?.([30, 60, 30]);
  const { progress, mark } = useMissions.getState();
  if (progress.status === 'active' && progress.planetId === id) mark('lined-up');
}

/** The moment is over, or has been skipped. If a mission wants a picture of it, the camera is ready and waiting. */
export function endEclipse() {
  eclipses.finish();
  const { missionId, status, flags } = useMissions.getState().progress;
  const wanted = missionId === twoMoons.id && status === 'active' && useUniverse.getState().mode === 'discovery' && flags.includes('lined-up') && !flags.includes('pictured');
  if (wanted) useUi.getState().setPhoto(true);
  else useUi.getState().setSpectacle(false);
}

/** Lets the worlds play, or quietens them. */
export function playMusic(on = !useSettings.getState().music) {
  // Muted, or with time standing still, nothing would seem to happen.
  useSettings.getState().set(on ? { music: true, soundOn: true } : { music: false });
  if (!on) return;
  sound.unlock();
  if (useUniverse.getState().paused) useUniverse.getState().togglePaused();
}

/** Plays one note of a world's tune straight away, whether or not the worlds are playing. */
export function tryNote(id: string, beat: number) {
  const p = planet(id);
  if (p) sound.play(voiceOf(p), stepOf(p, beat), 0.1 + 0.18 * ACCENTS[beat]!, 0, true);
}

/** The step a mission is on, if one is being played. */
function missionStep() {
  const { progress } = useMissions.getState();
  const { planets, selectedId, mode, star } = useUniverse.getState();
  if (mode !== 'discovery' || progress.status !== 'active') return undefined;
  const def = MISSIONS[progress.missionId]!;
  return def.steps[currentStepIndex(def, { planets, selectedId, progress, warmth: currentWarmth(), star })];
}

/** Moves a world nearer or further out. With the music on, it is caught gently wherever it would keep time with a neighbour. */
export function moveWorld(id: string, distance: number, dragged: boolean, scale?: Scale) {
  const { mode, planets, updatePlanet } = useUniverse.getState();
  const wanted = partnerWanted(mode, useMissions.getState().progress, id);
  const listening = useSettings.getState().music || !!wanted;
  updatePlanet(id, { distance: listening ? settle(planets, id, distance, dragged, wanted, scale) : distance });
  if (!listening || !partnerOf(useUniverse.getState().planets, id) || partnerOf(planets, id)) return;
  sound.inStep();
  navigator.vibrate?.(14);
}

/** Selects a world with its whole orbit in view, ready to be moved. */
export function tuneWorld(id: string) {
  useUniverse.getState().select(id);
  const ui = useUi.getState();
  ui.setSheet('half');
  ui.setView('system');
  sound.select();
}

/** Two worlds have gone round often enough to finish what they were drawing. */
export function patternClosed({ inner, outer, fit }: Weave) {
  const [a, b] = [planet(inner), planet(outer)];
  if (a && b) useUi.getState().toast(`${a.name} and ${b.name} drew ${fit.shape}`, `${fit.quick} laps to ${fit.slow}, every time.`);
  if (fit === PETALS) useMissions.getState().discover('five-petals');
}

/** Three worlds in step: everything else steps aside, and the view rises to look straight down on them. */
export function showHearts() {
  const ui = useUi.getState();
  if (ui.spectacle || !hearts.begin(TRIO, runtime.bodies)) return;
  loom.clear();
  useUniverse.getState().select(null);
  ui.setMoon(null);
  ui.setNight(false);
  ui.setRealSizes(false); // hearts need the usual orbits to keep their shape
  ui.setView('system');
  ui.setSpectacle(true);
  navigator.vibrate?.([20, 60, 20]);
}

/** The hearts have closed, or have been skipped. The view stays above them. */
export function endHearts() {
  if (!hearts.current) return;
  hearts.finish();
  loom.finish();
  const { progress, mark } = useMissions.getState();
  if (progress.status === 'active' && progress.missionId === stableSystem.id) mark('hearts');
  useUi.getState().setSpectacle(false);
}

/** Before a star changes for good, the system is put by as it was. Once each time the mission is played. */
function keepAsItWas() {
  const { progress, mark } = useMissions.getState();
  if (progress.flags.includes('kept')) return;
  void backup();
  mark('kept');
}

/** Gives the system a star like our Sun. Every world moves with the warm zone, so none of them feels a thing. */
function startYoung() {
  keepAsItWas();
  const u = useUniverse.getState();
  u.widenOrbits(1 / currentPlacing());
  u.setStar(DEFAULT_STAR);
  u.setSky({ cloud: false });
  useUi.getState().setView('system');
  sound.create();
}

/** The giant grows old, and then it goes out. Watched from beside it, with time running, to see all that doesn't change. */
function ageGiant() {
  const ui = useUi.getState();
  const u = useUniverse.getState();
  const stage = useMissions.getState().progress.flags.includes('swell') ? 'gone' : 'swell';
  const sea = u.planets.find((p) => p.id === VESPER) ?? u.planets.find((p) => p.water > 0.2);
  ageing.begin(stage, u.star, sea?.id ?? null);
  u.select(null);
  if (u.paused) u.togglePaused();
  ui.setMoon(null);
  ui.setNight(false);
  ui.setRealSizes(false);
  ui.setView('star');
  ui.setSpectacle(true);
  if (stage === 'gone') sound.sink();
  else sound.swell(false);
}

/** The star grows older: amber, then red, and at last it breathes itself out. */
export function ageStar() {
  const ui = useUi.getState();
  const u = useUniverse.getState();
  if (ui.spectacle) return;
  const { missionId, flags } = useMissions.getState().progress;
  if (missionId === VANISHING_STAR) return ageGiant();
  const stage = !flags.includes('amber') ? 'amber' : !flags.includes('red') ? 'red' : 'cloud';
  keepAsItWas();
  // First, so the camera knows what it is there for.
  ageing.begin(stage, u.star, living(u.planets)[0]?.id ?? null);
  u.select(null);
  ui.setMoon(null);
  ui.setRealSizes(false);
  ui.setView('system');
  ui.setSpectacle(true);
  if (stage === 'cloud') sound.breathe();
  else sound.swell(stage === 'red');
  navigator.vibrate?.([20, 80, 40]);
}

/** Keeps the universe and the view in step with a star that is growing old. */
export function followAgeing({ star, changing, view, over }: Cue) {
  const u = useUniverse.getState();
  const c = ageing.current;
  if (!c) return;
  if (changing && c.stage === 'cloud') u.widenOrbits(LOOSER);
  if (star) u.setStar(star);
  if (view === 'close' && c.leadId) {
    u.select(c.leadId);
    if (c.stage === 'cloud') useUi.getState().setNight(true); // from behind a world, looking back at the star
    else useUi.getState().setView('planet'); // to see its sea freeze over
  }
  if (view === 'back' && c.leadId) {
    u.select(null);
    useUi.getState().setView(ageing.ofGiant ? 'star' : 'system');
  }
  if (over) endAgeing();
}

/** That part of the star's life is over, or has been skipped. */
export function endAgeing() {
  const c = ageing.current;
  if (!c) return;
  const u = useUniverse.getState();
  if (!c.changed && c.stage === 'cloud') u.widenOrbits(LOOSER);
  u.setStar(c.to);
  if (c.stage === 'cloud') u.setSky({ cloud: true });
  // Whatever the giant had taken went with it, so there is nothing to see it by.
  if (c.stage === 'gone') u.sweepDust();
  const from = ageing.ofGiant ? 'star' : 'system';
  ageing.finish();
  const ui = useUi.getState();
  if (ui.view !== from) {
    u.select(null);
    ui.setView(from);
  }
  useMissions.getState().mark(c.stage);
  ui.setSpectacle(false);
}

/** Settles a living world in the warm zone: as near as can be to where it was let go, or wherever there is most room. */
export function carryWorld(id: string, near?: number) {
  const u = useUniverse.getState();
  const p = planet(id);
  if (!p) return;
  const warmth = currentWarmth();
  const { distance, turn } = findShelter(p, u.planets, warmth, (o) => carrier.heading(o, runtime.bodies), near);
  carrier.held = null;
  carrier.send(id, turn);
  // Those that share an orbit have to keep the same pace, or they would catch each other up.
  u.updatePlanet(id, { distance, ...(isSnug(warmth) ? { eccentricity: 0, orbitSpeed: 1 } : { eccentricity: Math.min(p.eccentricity, 0.04) }) });
  const { planets } = useUniverse.getState();
  useUi.getState().pulse({ kind: 'life', planetId: id });
  sound.safe(living(planets).length - stranded(planets, warmth).length - 1);
  navigator.vibrate?.(14);
}

/** Sends the next world that needs it. Once a few have been moved, the rest follow in a line. */
function carryNext(all: boolean) {
  if (useUi.getState().view !== 'system') useUi.getState().setView('system');
  const { planets } = useUniverse.getState();
  const left = stranded(planets, currentWarmth()).map((p) => p.id);
  const still = () => carryingStep(useUniverse.getState(), useMissions.getState().progress) !== null;
  left.slice(0, all ? undefined : 1).forEach((id, i) => { if (i) setTimeout(() => { if (still()) carryWorld(id); }, i * 260); else carryWorld(id); });
}

/** Everyone is home. The view comes in to gather them all round their little star. */
export function finishHomecoming() {
  const ui = useUi.getState();
  ageing.hearth = ui.viewNonce + 1;
  useUniverse.getState().select(null);
  ui.setView('star');
  useMissions.getState().mark('home');
}

/** What each visitor is called, and what there is to know about it. */
export const VISITOR_INFO: Record<VisitorKind, { name: string; fact: string }> = {
  comet: { name: 'A comet', fact: 'The blue tail is gas, blown away from the star. The pale one is dust.' },
  meteors: { name: 'Shooting stars', fact: 'Grains of comet dust, burning up in the air.' },
  'lost-world': { name: 'A lost world', fact: 'It has no star of its own. The only warmth it has comes from deep inside.' },
};

export function arriveVisitor() {
  const v = visitors.current;
  if (!v) return;
  useUi.getState().setVisitor({ id: v.id, kind: v.kind, planetId: v.planetId });
  sound.visitor(v.kind);
}

/** It has gone on its way. A camera that was travelling with it comes back. */
export function leaveVisitor() {
  const ui = useUi.getState();
  if (ui.visitor) ui.setVisitor(null);
  if (ui.view === 'visitor') ui.setView('system');
}

/** Travels along with whatever is passing through. Shooting stars are watched from their world's night side. */
export function followVisitor() {
  const v = visitors.current;
  const ui = useUi.getState();
  if (!v || ui.spectacle) return;
  if (v.kind === 'meteors') {
    if (v.planetId) showNight(v.planetId);
    return;
  }
  useUniverse.getState().select(null);
  ui.setView('visitor');
  sound.select();
}

/** From now on, dragging on the sky sends a comet. */
export function startThrowing() {
  if (!hasGift('comets', useMissions.getState().completed)) return;
  useUniverse.getState().select(null);
  const ui = useUi.getState();
  ui.close();
  ui.setRealSizes(false);
  ui.setView('system');
  ui.setThrowing(true);
  sound.select();
}

/** Sends one in from the edge of the system, for anyone who would rather not flick. */
export function sendComet() {
  const a = Math.random() * Math.PI * 2;
  const way = Math.random() < 0.5 ? -1 : 1;
  const away = 30 + Math.random() * 8;
  const speed = 5 + Math.random() * 2.5;
  const inwards = 0.55 + Math.random() * 0.3;
  thrown.hold({ x: Math.cos(a) * away, y: 5 + Math.random() * 5, z: Math.sin(a) * away });
  const c = thrown.held!;
  const flick = (x: number, y: number) => ((x * -inwards + y * way * Math.sqrt(1 - inwards * inwards)) * speed) / 0.34;
  c.velocity = { x: flick(Math.cos(a), -Math.sin(a)), y: -2, z: flick(Math.sin(a), Math.cos(a)) };
  thrown.release();
  sound.whoosh(0.5);
}

/** Turns a world until this side of it is there to see, in daylight. */
function turnToView(b: Body, bearing: number, round = 0.5) {
  // Between the middle of the day side and where the camera stands.
  const away = Math.atan2(-b.x, -b.z) + round - bearing - b.spin;
  const turn = Math.atan2(Math.sin(away), Math.cos(away));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) b.spin += turn;
  else b.swing = turn;
}

/** Makes a giant take after a real one, and turns it so that its best known storm, if it has one, is there to see. */
export function makeLikeGiant(planet: Planet, like: GiantLike) {
  const looks = takeAfterGiant(planet, like);
  useUniverse.getState().updatePlanet(planet.id, looks);
  // Rings that have come or gone change how far back there is to stand.
  const ui = useUi.getState();
  if (ui.view !== 'planet' || !!looks.rings !== planet.rings) ui.setView('planet');
  const b = runtime.bodies.get(planet.id);
  if (b && looks.clouds!.storms > 0) turnToView(b, greatStorm(cloudSeed({ ...planet, ...looks })), 0.85);
}

/** Puts the sculpting tools away. The world turns so that the last thing made on it is there to see, in daylight. */
export function finishSculpting() {
  const { selectedId, planets } = useUniverse.getState();
  const last = planets.find((p) => p.id === selectedId)?.land.shaped?.at(-1);
  const b = selectedId ? runtime.bodies.get(selectedId) : undefined;
  if (last && b) {
    const { x, z } = tip(last);
    turnToView(b, Math.atan2(x, z));
  }
  useUi.getState().setSculpting(false);
}

/** Finds a world's lanterns somewhere to stand, on a dark coast to this side of the star, or to either. */
export function placeLanterns(id: string, sides: readonly number[] = [1]): readonly Point[] {
  const b = runtime.bodies.get(id);
  const ground = grounds.get(id)?.();
  if (!b || !ground) return [];
  const outward = Math.atan2(b.x, b.z);
  const own = (bearing: number, y: number) => {
    const flat = Math.sqrt(1 - y * y);
    return turned({ x: Math.sin(bearing) * flat, y, z: Math.cos(bearing) * flat }, b, 'own');
  };
  const side = (NIGHT_TURN[0] + NIGHT_TURN[1]) / 2;
  const places = findLanterns(ground, own(outward + Math.PI, 0), sides.map((s) => own(outward + s * side - DRIFT, 0.2)));
  firstLights.places.set(id, places);
  return places;
}

/** A world's first lights: the view glides to its dark side, and lanterns catch along a coast one by one. */
export function showFirstLights(id: string) {
  const ui = useUi.getState();
  const b = runtime.bodies.get(id);
  if (ui.spectacle || !b || !grounds.has(id)) return false;
  firstLights.begin(id);
  const places = placeLanterns(id, [1, -1]);
  firstLights.aim = { planetId: id, ...lookAt(places.map((p) => turned(p, b, 'scene')), Math.atan2(b.x, b.z), DRIFT) };
  ui.setSpectacle(true); // before the view turns, so the camera knows what it is there for
  ui.setMoon(null);
  ui.setNight(true);
  return true;
}

/** Turns the close-up to a world's dark side, or back again. */
export function showNight(id: string, on = true) {
  if (useUi.getState().spectacle) return;
  if (useUniverse.getState().selectedId !== id) useUniverse.getState().select(id);
  // Its first lights may have been waiting for exactly this.
  if (on && firstLights.waiting.has(id) && showFirstLights(id)) return;
  firstLights.aim = null;
  useUi.getState().setMoon(null);
  useUi.getState().setNight(on);
  sound.select();
}

/** How much of the sea a player draws on, in radians, before a mission calls it a drawing. */
const DRAWING = 1.5;
let sketch = { id: '', length: 0 };
export function drewOnSea(id: string, length: number) {
  sketch = { id, length: (sketch.id === id ? sketch.length : 0) + length };
  if (sketch.length < DRAWING || (planet(id)?.lights ?? 0) < FIRST_LIGHT) return;
  const { progress, mark } = useMissions.getState();
  if (progress.status !== 'active' || progress.planetId !== id || progress.flags.includes('drew')) return;
  sketch.length = 0;
  // Leave a moment to admire it.
  setTimeout(() => mark('drew'), 1400);
}

export function startMission(id: string) {
  // There has to be somebody to meet.
  if (id === FIRST_FOOTPRINTS || id === DEEP_SKY) withCompany(null, () => begin(id));
  else begin(id);
}
/** Every story here needs a star's warmth, and a black hole has none. So one with no star beside it is given a partner. */
function giveWarmth() {
  const u = useUniverse.getState();
  if (!isDark(u.star)) return;
  // With no room for another, one of them is a star like our Sun again.
  u.setStar(sunsOf(u.star).length < MAX_STARS ? addSun(u.star) : swapSun(u.star, MAX_STARS - 1, 'yellow'));
  useUi.getState().toast('A star for this story', 'Nothing can live by a black hole alone, so it has a partner now.');
  noticeStars();
}
function begin(id: string) {
  // That one brings its own stars.
  if (id !== VANISHING_STAR) giveWarmth();
  useMissions.getState().start(id);
  useUniverse.getState().setMode('discovery');
  useUi.getState().close();
  useUi.getState().setRealSizes(false);
  useUi.getState().setView('system');
  closeInspector();
}

/** `everyoneElse` moves all the worlds that are still waiting, rather than the next one. */
export function runMissionAction(kind: MissionAction, everyoneElse = false) {
  const { missionId, planetId } = useMissions.getState().progress;
  switch (kind) {
    case 'create-world': {
      const { createWorlds, mainWorld } = MISSIONS[missionId]!;
      const worlds = createWorlds(currentPlacing(), useUniverse.getState().planets);
      if (!useUniverse.getState().addWorlds(worlds)) return void isFull();
      const id = mainWorld ?? worlds[0]!.id;
      useMissions.getState().assignPlanet(id);
      useUi.getState().pulse({ kind: 'create', planetId: id });
      useUi.getState().setView('system');
      sound.create();
      return;
    }
    case 'select-world':
      return void (planetId && focusPlanet(planetId));
    case 'play-music':
      playMusic(true);
      return useMissions.getState().mark('music');
    case 'tune-world': {
      const about = missionStep()?.about;
      return about ? tuneWorld(about) : undefined;
    }
    case 'young-star':
      return startYoung();
    case 'age-star':
      return ageStar();
    case 'carry-world':
      return carryNext(everyoneElse);
    case 'add-water':
      return void (planetId && addWaterTo(planetId));
    case 'thicken-air':
      return void (planetId && thickenAirOn(planetId));
    case 'seed-life':
      return void (planetId && seedLifeOn(planetId));
    case 'show-night':
      return void (planetId && showNight(planetId));
    case 'show-moons':
      return void (planetId && showMoons(planetId));
    case 'cast-shadow': {
      if (!planetId) return;
      if (useUi.getState().view !== 'planet' || useUniverse.getState().selectedId !== planetId) return focusPlanet(planetId);
      // One moon at a time, so whoever asked can try the next.
      const b = runtime.bodies.get(planetId);
      const moons = moonMotion.of(planetId);
      const shadows = b ? shadowsOn(b, moons) : [];
      const next = moons.findIndex((_, i) => !wellPlaced(i, shadows, moons));
      return next < 0 ? undefined : castShadow(planetId, next);
    }
    case 'add-moon': {
      const p = planet(planetId);
      if (!p) return;
      useUniverse.getState().updatePlanet(p.id, { moons: p.moons + 1 });
      return showMoons(p.id);
    }
    case 'go-down':
      if (!planetId) return;
      if (useUniverse.getState().selectedId !== planetId || useUi.getState().view !== 'planet') focusPlanet(planetId);
      return goDown();
    case 'tap-egg':
    case 'say-hello':
    case 'follow-home':
      return planetId ? helpAlong(kind, planetId) : undefined;
    case 'follow-song':
      return planetId ? followSong(planetId) : undefined;
    case 'sing-back':
      return void (planetId && singBack(planetId));
    case 'watch-sky':
      return planetId ? watchSky(planetId) : undefined;
    case 'find-star':
      return planetId ? findStar(planetId) : undefined;
    case 'lift-star':
      return planetId ? liftStar(planetId) : undefined;
    case 'keep-star':
      return planetId ? keepStar(planetId) : undefined;
    case 'two-stars':
      return void meetTwoStars();
    case 'find-hole':
      return focusStar(0);
    case 'give-world':
      return giveCrumb();
    case 'open-camera':
      if (missionId === VANISHING_STAR) return pictureHole();
      if (!planetId) return;
      // First, so the camera knows what it is there for.
      useUi.getState().setPhoto(true);
      return focusPlanet(planetId);
  }
}
