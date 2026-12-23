import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { focusBelt } from '../../hooks/useFocusPlanet';
import { DUST_FRAGMENT, DUST_VERTEX, ROCK_FRAGMENT, ROCK_VERTEX } from '../../shaders/belt';
import { beltEdges, beltSpeed, clearing } from '../../simulation/belts';
import { orbitRoom } from '../../simulation/stars';
import { MAX_PLANETS } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { AsteroidBelt } from '../../types/planet';
import { damp, seeded } from '../../utils/math';
import { ribbon } from '../orbits/Orbit';
import { sharedUniforms } from '../shared';

const rock = (() => {
  const g = new THREE.IcosahedronGeometry(1, 1);
  g.deleteAttribute('normal');
  g.deleteAttribute('uv');
  return mergeVertices(g); // 42 corners instead of 240
})();
/** A full turn of every rock's own lap; see the shader. */
const WRAP = Math.PI * 2 * 64;

/** Rocks in random order, so drawing fewer of them thins the belt evenly. */
function rockGeometry(count: number, seed: number) {
  const place = new Float32Array(count * 4);
  const shape = new Float32Array(count * 4);
  let k = 0;
  const r = () => seeded(seed, 100 + k++);
  for (let i = 0; i < count; i++) {
    // The average of three rolls gathers rocks towards the middle.
    const across = ((r() + r() + r()) / 1.5 - 1) * 1.05;
    const big = Math.pow(r(), 9);
    place.set([across, r() * Math.PI * 2, r() + r() - 1, 0.022 + 0.045 * r() + 0.15 * big], i * 4);
    shape.set([r() - 0.5, r() - 0.5, r() - 0.5 || 0.1, r()], i * 4);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(rock.getIndex()!.clone());
  g.setAttribute('position', rock.getAttribute('position').clone());
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('aShape', new THREE.InstancedBufferAttribute(shape, 4));
  return g;
}

const Belt = memo(function Belt({ belt }: { belt: AsteroidBelt }) {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const count = low ? 1200 : 3200;
  const latest = useRef(belt);
  latest.current = belt;
  const clock = useRef(runtime.time);

  const geometry = useMemo(() => rockGeometry(count, belt.seed), [count, belt.seed]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  const { uniforms, rocks, dust } = useMemo(() => {
    const [inner, outer] = beltEdges(latest.current, orbitRoom(useUniverse.getState().star));
    const uniforms = {
      uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect, uSun: sharedUniforms.uSun,
      uInner: { value: inner }, uOuter: { value: outer }, uTurn: { value: 0 }, uPerPixel: { value: 0.001 },
      uDensity: { value: latest.current.density }, uReveal: { value: 0 }, uSelected: { value: 0 },
      uColor: { value: new THREE.Color(latest.current.color) },
      uWorlds: { value: Array.from({ length: MAX_PLANETS }, () => new THREE.Vector3()) },
    };
    return {
      uniforms,
      rocks: new THREE.ShaderMaterial({ vertexShader: ROCK_VERTEX, fragmentShader: ROCK_FRAGMENT, uniforms }),
      dust: new THREE.ShaderMaterial({
        vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, uniforms,
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }),
    };
  }, []);
  useEffect(() => () => { rocks.dispose(); dust.dispose(); }, [rocks, dust]);
  const tint = useMemo(() => new THREE.Color(), []);

  useFrame(({ camera, size }, dt) => {
    const b = latest.current;
    const u = uniforms;
    const { selectedBeltId, planets, star } = useUniverse.getState();
    const [inner, outer] = beltEdges(b, orbitRoom(star));
    u.uInner.value = damp(u.uInner.value, inner, 5, dt);
    u.uOuter.value = damp(u.uOuter.value, outer, 5, dt);
    u.uDensity.value = damp(u.uDensity.value, b.density, 5, dt);
    u.uColor.value.lerp(tint.set(b.color), 1 - Math.exp(-6 * dt));
    u.uReveal.value = Math.min(1, u.uReveal.value + Math.min(dt, 0.05) / 1.6);
    u.uSelected.value = damp(u.uSelected.value, selectedBeltId === b.id ? 1 : 0, 6, dt);
    u.uTurn.value = (u.uTurn.value + Math.max(0, runtime.time - clock.current) * beltSpeed(b.distance)) % WRAP;
    clock.current = runtime.time;
    u.uPerPixel.value = (2 * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height;
    u.uWorlds.value.forEach((v, i) => {
      const p = planets[i];
      const body = p && runtime.bodies.get(p.id);
      if (body) v.set(body.x, body.z, clearing(p, body.radius));
      else v.setZ(0);
    });
    geometry.instanceCount = Math.round(count * u.uDensity.value);
  });

  const raycast = useMemo(() => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
    return function (this: THREE.Mesh, caster: THREE.Raycaster, hits: THREE.Intersection[]) {
      const point = caster.ray.intersectPlane(plane, new THREE.Vector3());
      const r = point ? Math.hypot(point.x, point.z) : 0;
      if (!point || r < uniforms.uInner.value || r > uniforms.uOuter.value) return;
      // Reported as far away, so a world in front of or inside the belt is always picked first.
      hits.push({ distance: caster.ray.origin.distanceTo(point) + 1e4, point, object: this });
    };
  }, [uniforms]);

  return (
    <>
      <mesh geometry={geometry} material={rocks} frustumCulled={false} raycast={() => null} />
      <mesh
        geometry={ribbon} material={dust} frustumCulled={false} raycast={raycast}
        onClick={(e) => {
          if (e.delta > 8) return; // a drag, not a tap
          e.stopPropagation();
          focusBelt(belt.id);
        }}
        onPointerOver={() => { gl.domElement.style.cursor = 'pointer'; }}
        onPointerOut={() => { gl.domElement.style.cursor = ''; }}
      />
    </>
  );
});

export function Belts() {
  const belts = useUniverse((s) => s.belts);
  return belts.map((b) => <Belt key={b.id} belt={b} />);
}
