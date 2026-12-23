import * as THREE from 'three';
import { surfaceTemperature } from '../../simulation/habitability';
import { orbitOrientation, pointOnOrbit, solveKepler } from '../../simulation/orbitalPhysics';
import { isGiant, ringOuter } from '../../simulation/planetFactory';
import { sharedUniforms } from '../shared';
import { GAS_FRAGMENT, PLANET_VERTEX, SOLID_FRAGMENT, SOLID_VERTEX } from '../../shaders/planet';
import type { LandKind, Planet, PlanetType } from '../../types/planet';
import { clamp, damp } from '../../utils/math';
import { seaLevel } from './seaLevel';

const target = new THREE.Color();

const icy = (p: Planet) => (p.type === 'ice' || p.type === 'aurora' ? 1 : 0);
/** Ice worlds grow their own aurora once they have thick air and living things. */
export const auroraStrength = (p: Planet) =>
  p.type === 'aurora' ? 1 : p.type === 'ice' ? p.life * THREE.MathUtils.smoothstep(p.atmosphere, 0.35, 0.8) : 0;

const is = (p: Planet, type: PlanetType) => (p.type === type ? 1 : 0);
const made = (land: LandKind, kind: LandKind) => (land === kind ? 1 : 0);

/** Turns a dwarf planet's heart to the sunlit side the camera visits first. */
function heartBearing(p: Planet) {
  const at = pointOnOrbit(1, p.eccentricity, orbitOrientation(p.seed), solveKepler(p.phase, p.eccentricity));
  return Math.atan2(at.z, at.x) + Math.PI - 0.5;
}

/** Even the flattest land keeps a hint of shape, or it and the sea would lie at the same level. */
const landHeight = (p: Planet) => Math.max(0.1, p.land.height);
/** How far the land stands out from the edge of the world. Worlds left as they formed are perfectly smooth. */
const lift = (p: Planet) => 0.075 * (p.land.kind === 'natural' ? clamp(p.land.height - 1, 0, 1) : 1);

export const createSurfaceUniforms = (p: Planet, warmth: number) => ({
  ...sharedUniforms,
  uMap: { value: null as THREE.CubeTexture | null },
  uSeed: { value: p.seed % 997 },
  uColor: { value: new THREE.Color(p.color) },
  uCenter: { value: new THREE.Vector3() },
  uPole: { value: new THREE.Vector3(0, 1, 0) },
  uRadius: { value: p.radius },
  uRings: { value: p.rings ? 1 : 0 },
  uRingOut: { value: ringOuter(p.type) },
  uAtmos: { value: p.atmosphere },
  uFlat: { value: 1 - p.flattening },
  uTemp: { value: surfaceTemperature(p, warmth) },
  uWater: { value: p.water },
  uSea: { value: seaLevel(p.land.kind, p.water) },
  uHeight: { value: landHeight(p) },
  uLift: { value: lift(p) },
  uPeaks: { value: made(p.land.kind, 'mountains') },
  uStrata: { value: made(p.land.kind, 'canyons') },
  uVents: { value: made(p.land.kind, 'volcanoes') },
  uSand: { value: made(p.land.kind, 'dunes') },
  uLife: { value: p.life },
  uBloom: { value: is(p, 'bloom') },
  uDwarf: { value: is(p, 'dwarf') },
  uHeart: { value: heartBearing(p) },
  uFurnace: { value: is(p, 'hot-jupiter') },
  uMethane: { value: is(p, 'ice-giant') },
  uIce: { value: icy(p) },
  uAurora: { value: auroraStrength(p) },
});
export type SurfaceUniforms = ReturnType<typeof createSurfaceUniforms>;

export const createSurfaceMaterial = (p: Planet, uniforms: SurfaceUniforms) =>
  new THREE.ShaderMaterial({
    vertexShader: isGiant(p.type) ? PLANET_VERTEX : SOLID_VERTEX,
    fragmentShader: isGiant(p.type) ? GAS_FRAGMENT : SOLID_FRAGMENT,
    uniforms,
  });

/**
 * Ease every visual property towards the simulated one. `land` is the terrain
 * on show, which trails the player's choice until it has been baked.
 */
export function easeAppearance(u: SurfaceUniforms, p: Planet, dt: number, warmth: number, land: LandKind) {
  const k = 3.2;
  u.uColor.value.lerp(target.set(p.color), 1 - Math.exp(-6 * dt));
  u.uWater.value = damp(u.uWater.value, p.water, k, dt);
  u.uSea.value = seaLevel(land, u.uWater.value);
  u.uHeight.value = damp(u.uHeight.value, landHeight(p), 4, dt);
  u.uLift.value = damp(u.uLift.value, lift(p), 4, dt);
  // These belong to the terrain itself, so they change along with it.
  u.uPeaks.value = made(land, 'mountains');
  u.uStrata.value = made(land, 'canyons');
  u.uVents.value = made(land, 'volcanoes');
  u.uSand.value = made(land, 'dunes');
  u.uFlat.value = damp(u.uFlat.value, 1 - p.flattening, 7, dt);
  u.uLife.value = damp(u.uLife.value, p.life, k, dt);
  u.uAtmos.value = damp(u.uAtmos.value, p.atmosphere, k, dt);
  u.uTemp.value = damp(u.uTemp.value, surfaceTemperature(p, warmth), k, dt);
  u.uRings.value = damp(u.uRings.value, p.rings ? 1 : 0, 4, dt);
  u.uRingOut.value = damp(u.uRingOut.value, ringOuter(p.type), 4, dt);
  u.uBloom.value = damp(u.uBloom.value, is(p, 'bloom'), k, dt);
  u.uDwarf.value = damp(u.uDwarf.value, is(p, 'dwarf'), k, dt);
  u.uFurnace.value = damp(u.uFurnace.value, is(p, 'hot-jupiter'), k, dt);
  u.uMethane.value = damp(u.uMethane.value, is(p, 'ice-giant'), k, dt);
  u.uIce.value = damp(u.uIce.value, icy(p), k, dt);
  u.uAurora.value = damp(u.uAurora.value, auroraStrength(p), k, dt);
}

export function airColor(p: Planet, out: THREE.Color, warmth: number) {
  const t = surfaceTemperature(p, warmth);
  if (p.type === 'hot-jupiter' && t > 45) return out.set('#ff7a3c');
  if (p.type === 'ice-giant') return out.set(p.color).lerp(target.set('#a8e6ff'), 0.5);
  if (isGiant(p.type)) return out.set(p.color).lerp(target.set('#ffdfae'), 0.5);
  if (t > 60) return out.set('#ff9a5c');
  if (icy(p)) return out.set('#a9dcff').lerp(target.set('#6ff0c0'), auroraStrength(p) * 0.75);
  if (p.type === 'bloom') return out.set('#b79dff');
  return out.set('#5f9cff');
}
