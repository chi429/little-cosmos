/** Player actions that touch more than one system: state, effects and sound. */
import { sound } from '../audio/engine';
import { focusBelt, focusPlanet } from '../hooks/useFocusPlanet';
import { MISSIONS } from '../missions/catalog';
import type { MissionAction } from '../missions/missionEngine';
import { MAX_PLANETS } from '../simulation/planetFactory';
import { runtime } from '../simulation/runtime';
import { canAddWater, canSeedLife, canThickenAir } from '../simulation/terraforming';
import { useMissions } from '../store/missionStore';
import { useUi } from '../store/uiStore';
import { currentWarmth, useUniverse } from '../store/universeStore';
import { createStar, type StarType } from '../simulation/stars';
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
  focusPlanet(id);
  sound.create();
  return id;
}

export function removeWorld(id: string) {
  const b = runtime.bodies.get(id);
  if (b) useUi.getState().pulse({ kind: 'remove', planetId: id, at: { x: b.x, z: b.z, radius: b.radius } });
  useUniverse.getState().removePlanet(id);
  useUi.getState().setView('system');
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
  useUi.getState().setView('system');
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

export function startMission(id: string) {
  useMissions.getState().start(id);
  useUniverse.getState().setMode('discovery');
  useUi.getState().close();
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
  }
}
