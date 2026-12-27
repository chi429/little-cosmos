import * as THREE from 'three';
import { createBelt } from '../simulation/belts';
import { facesOf } from '../simulation/crystal';
import { createPlanet } from '../simulation/planetFactory';
import { currentWarmth } from '../store/universeStore';
import { createAirMaterial } from './atmosphere/Atmosphere';
import { createBeltMaterials, rockGeometry } from './belts/Belts';
import { cloud, createBurstMaterial } from './effects/Bursts';
import { createDustMaterials, createStreamMaterial, specks } from './effects/StarDust';
import { ribbon } from './orbits/Orbit';
import { createAxisMaterial, rod } from './planets/Axis';
import { createGlintMaterial, createInsideMaterial, createRingMaterial, createSurfaceMaterial, createSurfaceUniforms } from './planets/appearance';
import { OWN, seaMaterial } from './planets/billows';
import { gemGeometry } from './planets/gem';
import { cast, holding } from './prepare';
import { Cabin } from './ride/cabin';
import { createRideMaterial } from './ride/Ride';
import { quad, sphereLow } from './shared';

/**
 * Stand-ins for what may join the scene later: the first gas giant, the first belt. Nobody ever sees
 * them. They are made the same way as the real thing, so when that comes along its shaders are ready.
 */
export function createUnderstudies() {
  const [ocean, gas, crystal] = (['ocean', 'gas', 'crystal'] as const).map((type) => {
    const p = createPlanet(type);
    const surface = createSurfaceUniforms(p, currentWarmth());
    return { p, surface, material: createSurfaceMaterial(p, surface) };
  }) as [World, World, World];
  // Until somebody goes down into real clouds, theirs are the clouds of the stand-in.
  for (const k of OWN) seaMaterial.uniforms[k]!.value ??= gas.surface[k].value;
  const { rocks, dust } = createBeltMaterials(createBelt([], []));
  const { haze, grains } = createDustMaterials();
  const few = specks(1, 1);
  return {
    /** Worlds and their rings, which also have their picture taken. */
    worlds: [
      new THREE.Mesh(sphereLow, ocean.material), new THREE.Mesh(sphereLow, gas.material), new THREE.Mesh(gemGeometry(facesOf(crystal.p.seed)), crystal.material),
      new THREE.Mesh(sphereLow, createRingMaterial(ocean.surface)),
    ],
    /** The way down through a world, and the ship. */
    ride: [holding(createRideMaterial()), ...cast(new Cabin().scene).showing],
    others: [
      new THREE.Mesh(sphereLow, createAirMaterial(ocean.p, ocean.surface)), new THREE.Mesh(quad, createGlintMaterial(ocean.surface)),
      new THREE.Mesh(rod, createAxisMaterial()), new THREE.Mesh(rockGeometry(1, 1).near, rocks), new THREE.Mesh(ribbon, dust),
      new THREE.Points(cloud, createBurstMaterial('create')),
      new THREE.Mesh(ribbon, haze), new THREE.Points(few, grains), new THREE.Points(few, createStreamMaterial()),
      ...[ocean, gas, crystal].map(({ p, surface }) => new THREE.Mesh(sphereLow, createInsideMaterial(p, surface))),
    ],
  };
}
interface World {
  p: ReturnType<typeof createPlanet>;
  surface: ReturnType<typeof createSurfaceUniforms>;
  material: THREE.ShaderMaterial;
}
