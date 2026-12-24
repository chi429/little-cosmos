import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { grounds } from '../../simulation/ground';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { Point } from '../../utils/sphere';
import { surfaces } from '../planets/appearance';
import { intoWorld, ontoLand } from '../planets/touch';
import { CORAL_KINDS, CORAL_ROOM, CORAL_SPOTS, createCoralMaterial, plantCorals } from './coral';
import { FROM_WORLD, TUFTS, createMeadowMaterial, needsPlanting, plant, tuftGeometry } from './grass';

/** The meadow underfoot, and the corals in the shallows of a Reef world. They are only there while somebody is down on it. */
export function Meadow() {
  const low = useIsLowQuality();
  const outer = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const planted = useRef<{ at: Point; id: string } | null>(null);
  const reef = useRef<{ at: Point; id: string; life: number } | null>(null);
  const { mesh, spots, corals, places } = useMemo(() => {
    const geometry = tuftGeometry(low ? 3 : 5);
    const spots = new THREE.InstancedBufferAttribute(new Float32Array(TUFTS[low ? 'low' : 'high'] * 4), 4);
    spots.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute('aSpot', spots);
    geometry.instanceCount = 0;
    const mesh = new THREE.Mesh(geometry, createMeadowMaterial());
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    const kind = low ? 'low' : 'high';
    const coat = createCoralMaterial(mesh.material.uniforms);
    const corals = CORAL_KINDS.map((shape) => {
      const own = shape(low);
      const [spots, hues] = [0, 1].map(() => new THREE.InstancedBufferAttribute(new Float32Array(CORAL_ROOM[kind] * 4), 4).setUsage(THREE.DynamicDrawUsage)) as [THREE.InstancedBufferAttribute, THREE.InstancedBufferAttribute];
      own.setAttribute('aSpot', spots);
      own.setAttribute('aHue', hues);
      const one = new THREE.Mesh(own, coat);
      one.frustumCulled = false;
      one.raycast = () => {};
      one.visible = false;
      return { mesh: one, spots, hues };
    });
    reef.current = null;
    planted.current = null;
    return { mesh, spots, corals, places: new Float32Array(CORAL_SPOTS[kind] * 4) };
  }, [low]);
  useEffect(() => () => {
    for (const { geometry, material } of [mesh, ...corals.map((c) => c.mesh)]) { geometry.dispose(); material.dispose(); }
  }, [mesh, corals]);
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
    if (!shown) { if (!stroll.planetId) planted.current = reef.current = null; return; }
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
      const ground = planet.type === 'reef' ? grounds.get(id!)?.() : null;
      const life = skin.uLife.value;
      if (ground && (!reef.current || reef.current.id !== id || Math.abs(reef.current.life - life) > 0.03 || needsPlanting(reef.current.at, stroll.at))) {
        reef.current = { at: stroll.at, id: id!, life };
        const counts = plantCorals(stroll.at, places, corals.map((c) => ({ spots: c.spots.array as Float32Array, hues: c.hues.array as Float32Array })), ground, skin.uSeed.value);
        corals.forEach((c, i) => { c.mesh.geometry.instanceCount = counts[i]!; c.spots.needsUpdate = c.hues.needsUpdate = true; });
      }
      uniforms.uFocus!.value.copy(stroll.at as THREE.Vector3);
    }
    for (const c of corals) c.mesh.visible = skin.uReef.value > 0.02 && reef.current?.id === id;
    uniforms.uBig!.value = low ? 1.35 : 1;
    uniforms.uStar!.value.copy(ontoLand(b, intoWorld(b, s.eye.set(-b.x, -b.y, -b.z).normalize())));
    uniforms.uEyeAt!.value.copy(ontoLand(b, intoWorld(b, s.eye.copy(camera.position).sub(outer.current.position))).divideScalar(b.radius));
  });

  return <group ref={outer} visible={false}><group ref={spin} name="meadow"><primitive object={mesh} />{corals.map((c, i) => <primitive key={i} object={c.mesh} />)}</group></group>;
}
