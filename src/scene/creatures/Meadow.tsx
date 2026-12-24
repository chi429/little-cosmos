import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { Point } from '../../utils/sphere';
import { surfaces } from '../planets/appearance';
import { intoWorld, ontoLand } from '../planets/touch';
import { FROM_WORLD, TUFTS, createMeadowMaterial, needsPlanting, plant, tuftGeometry } from './grass';

/** The meadow underfoot, which is only there while somebody is down on a world. */
export function Meadow() {
  const low = useIsLowQuality();
  const outer = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const planted = useRef<{ at: Point; id: string } | null>(null);
  const { mesh, spots } = useMemo(() => {
    const geometry = tuftGeometry(low ? 3 : 5);
    const spots = new THREE.InstancedBufferAttribute(new Float32Array(TUFTS[low ? 'low' : 'high'] * 4), 4);
    spots.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aSpot', spots);
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, createMeadowMaterial());
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    planted.current = null;
    return { mesh, spots };
  }, [low]);
  useEffect(() => () => { mesh.geometry.dispose(); mesh.material.dispose(); }, [mesh]);
  const s = useMemo(() => ({ eye: new THREE.Vector3() }), []);

  useFrame(({ camera }) => {
    const id = stroll.planetId ?? planted.current?.id;
    const b = id ? runtime.bodies.get(id) : undefined;
    const skin = id ? surfaces.get(id) : undefined;
    const planet = id ? useUniverse.getState().planets.find((p) => p.id === id) : undefined;
    if (!outer.current || !spin.current) return;
    // It is still there for a moment as somebody leaves.
    const shown = !!b && !!skin && !!planet && skin.uClear.value > 0.02 && skin.uLife.value > 0.05;
    outer.current.visible = shown;
    if (!shown) { if (!stroll.planetId) planted.current = null; return; }
    outer.current.position.set(b.x, b.y, b.z);
    outer.current.rotation.set(b.lean, 0, b.roll);
    outer.current.scale.set(b.radius, b.radius * (1 - planet.flattening), b.radius);
    spin.current.rotation.y = b.spin;
    const { uniforms } = mesh.material;
    for (const name of FROM_WORLD) uniforms[name]!.value = skin[name].value;
    if (stroll.planetId) {
      if (!planted.current || planted.current.id !== id || needsPlanting(planted.current.at, stroll.at)) {
        planted.current = { at: stroll.at, id: id! };
        mesh.geometry.instanceCount = plant(stroll.at, spots.array as Float32Array);
        spots.needsUpdate = true;
      }
      uniforms.uFocus!.value.copy(stroll.at as THREE.Vector3);
    }
    uniforms.uBig!.value = low ? 1.35 : 1;
    uniforms.uStar!.value.copy(ontoLand(b, intoWorld(b, s.eye.set(-b.x, -b.y, -b.z).normalize())));
    uniforms.uEyeAt!.value.copy(ontoLand(b, intoWorld(b, s.eye.copy(camera.position).sub(outer.current.position))).divideScalar(b.radius));
  });

  return <group ref={outer} visible={false}><group ref={spin} name="meadow"><primitive object={mesh} /></group></group>;
}
