/** Player actions that touch more than one system: state, effects and sound. */
import { sound } from '../audio/engine';
import { choosePlanet, focusBelt, focusPlanet } from '../hooks/useFocusPlanet';
import { MISSIONS } from '../missions/catalog';
import type { MissionAction } from '../missions/missionEngine';
import { DRIFT, firstLights } from '../simulation/firstLights';
import { NIGHT_TURN, findLanterns, grounds, lookAt } from '../simulation/ground';
import { MAX_PLANETS } from '../simulation/planetFactory';
import { moonMotion, type Break, type Point } from '../simulation/moons';
import { ringBands, ringEdges } from '../simulation/rings';
import { runtime, type Body } from '../simulation/runtime';
import { FIRST_LIGHT, canAddWater, canSeedLife, canThickenAir } from '../simulation/terraforming';
import { useMissions } from '../store/missionStore';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import { createStar, type StarType } from '../simulation/stars';
import { wrecks } from '../simulation/wreck';
import type { PlanetType } from '../types/planet';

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
  useUniverse.getState().removePlanet(id);
  stepBack();
  sound.remove();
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

export function changeStar(type: StarType) {
  const u = useUniverse.getState();
  if (u.star.type === type) return;
  u.setStar(createStar(type));
  sound.create();
}

export function closeInspector() {
  useUniverse.getState().select(null);
  stepBack();
}

/** Back to the whole system, or to the line-up if sizes are being compared. */
function stepBack() {
  const ui = useUi.getState();
  if (ui.view !== 'sizes' || !useUniverse.getState().planets.length) ui.setView('system');
}

/** Lines the worlds up at their real sizes, or sends them back to their orbits. */
export function toggleSizes() {
  const ui = useUi.getState();
  const { planets, selectedId } = useUniverse.getState();
  if (ui.spectacle || (ui.view !== 'sizes' && !planets.length)) return;
  ui.setView(ui.view !== 'sizes' ? 'sizes' : selectedId ? 'planet' : 'system');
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

/** Undoes a world's spin and lean, or puts them back. Spin comes first, then lean about x and roll about z. */
function turned(p: Point, b: Body, into: 'own' | 'scene'): Point {
  const spin = (q: Point, a: number) => ({ x: Math.cos(a) * q.x + Math.sin(a) * q.z, y: q.y, z: -Math.sin(a) * q.x + Math.cos(a) * q.z });
  const lean = (q: Point, a: number) => ({ x: q.x, y: Math.cos(a) * q.y - Math.sin(a) * q.z, z: Math.sin(a) * q.y + Math.cos(a) * q.z });
  const roll = (q: Point, a: number) => ({ x: Math.cos(a) * q.x - Math.sin(a) * q.y, y: Math.sin(a) * q.x + Math.cos(a) * q.y, z: q.z });
  return into === 'scene' ? lean(roll(spin(p, b.spin), b.roll), b.lean) : spin(roll(lean(p, -b.lean), -b.roll), -b.spin);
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
  useMissions.getState().start(id);
  useUniverse.getState().setMode('discovery');
  useUi.getState().close();
  useUi.getState().setView('system');
  closeInspector();
}

export function runMissionAction(kind: MissionAction) {
  const { missionId, planetId } = useMissions.getState().progress;
  switch (kind) {
    case 'create-world': {
      const id = useUniverse.getState().addWorld(MISSIONS[missionId]!.createWorld(currentWarmth()));
      if (!id) return void isFull();
      useMissions.getState().assignPlanet(id);
      useUi.getState().pulse({ kind: 'create', planetId: id });
      useUi.getState().setView('system');
      sound.create();
      return;
    }
    case 'select-world':
      return void (planetId && focusPlanet(planetId));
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
  }
}
