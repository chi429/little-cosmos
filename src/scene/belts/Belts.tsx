import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { focusBelt } from '../../hooks/useFocusPlanet';
import { DUST_FRAGMENT, DUST_VERTEX, ROCK_FRAGMENT, ROCK_VERTEX } from '../../shaders/belt';
import { beltEdges, beltSpeed, clearing } from '../../simulation/belts';
import { MAX_WORLDS } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { AsteroidBelt } from '../../types/planet';
import { damp, lerp, seeded } from '../../utils/math';
import { lens, pixelAt } from '../lens';
import { ribbon } from '../orbits/Orbit';
import { rock, sharedUniforms, speck } from '../shared';

/** A full turn of every rock's own lap; see the shader. */
const WRAP = Math.PI * 2 * 64;

/** The largest rock's size, and how many pixels that has to be for its shape to show. */
const LARGEST = 0.217;
const SHAPELY = 3;

/** How much smaller rocks are when everything is at its real size. */
const ROCK_REAL = 0.06;

/** Rocks in random order, so drawing fewer of them thins the belt evenly. The same ones twice: to see up close, and from afar. */
export function rockGeometry(count: number, seed: number) {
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
  const places = new THREE.InstancedBufferAttribute(place, 4);
  const shapes = new THREE.InstancedBufferAttribute(shape, 4);
  const made = (from: THREE.BufferGeometry) => {
    const g = new THREE.InstancedBufferGeometry();
    g.setIndex(from.getIndex()!.clone());
    g.setAttribute('position', from.getAttribute('position').clone());
    g.setAttribute('aPlace', places);
    g.setAttribute('aShape', shapes);
    return g;
  };
  return { near: made(rock), far: made(speck) };
}

const createBeltUniforms = (b: AsteroidBelt) => {
  const [inner, outer] = beltEdges(b, runtime.room(useUniverse.getState().star));
  return {
    uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect, uSun: sharedUniforms.uSun,
    uInner: { value: inner }, uOuter: { value: outer }, uTurn: { value: 0 }, uPerPixel: { value: 0.001 }, uScale: { value: 1 },
    uDensity: { value: b.density }, uReveal: { value: 0 }, uSelected: { value: 0 },
    uColor: { value: new THREE.Color(b.color) },
    uWorlds: { value: Array.from({ length: MAX_WORLDS }, () => new THREE.Vector3()) }, uNearby: { value: 0 },
  };
};
export function createBeltMaterials(b: AsteroidBelt) {
  const uniforms = createBeltUniforms(b);
  return {
    uniforms,
    rocks: new THREE.ShaderMaterial({ vertexShader: ROCK_VERTEX, fragmentShader: ROCK_FRAGMENT, uniforms }),
    dust: new THREE.ShaderMaterial({
      vertexShader: DUST_VERTEX, fragmentShader: DUST_FRAGMENT, uniforms,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }),
  };
}

const Belt = memo(function Belt({ belt }: { belt: AsteroidBelt }) {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const count = low ? 1200 : 3200;
  const latest = useRef(belt);
  latest.current = belt;
  const clock = useRef(runtime.time);

  const geometry = useMemo(() => rockGeometry(count, belt.seed), [count, belt.seed]);
  useEffect(() => () => { geometry.near.dispose(); geometry.far.dispose(); }, [geometry]);
  const mesh = useRef<THREE.Mesh>(null);
  const band = useRef<THREE.Mesh>(null);

  const { uniforms, rocks, dust } = useMemo(() => createBeltMaterials(latest.current), []);
  useEffect(() => () => { rocks.dispose(); dust.dispose(); }, [rocks, dust]);
  const tint = useMemo(() => new THREE.Color(), []);

  useFrame(({ camera, size }, dt) => {
    const b = latest.current;
    const u = uniforms;
    const { selectedBeltId, planets, star } = useUniverse.getState();
    const [inner, outer] = beltEdges(b, runtime.room(star));
    u.uInner.value = damp(u.uInner.value, inner, 5, dt);
    u.uOuter.value = damp(u.uOuter.value, outer, 5, dt);
    u.uDensity.value = damp(u.uDensity.value, b.density, 5, dt);
    u.uColor.value.lerp(tint.set(b.color), 1 - Math.exp(-6 * dt));
    u.uReveal.value = Math.min(1, u.uReveal.value + Math.min(dt, 0.05) / 1.6);
    u.uSelected.value = damp(u.uSelected.value, selectedBeltId === b.id ? 1 : 0, 6, dt);
    u.uTurn.value = (u.uTurn.value + Math.max(0, runtime.time - clock.current) * beltSpeed(b.distance)) % WRAP;
    clock.current = runtime.time;
    u.uPerPixel.value = pixelAt(camera, size);
    // Usually as large as small worlds, to be worth looking at; really none is wider than Ceres.
    u.uScale.value = lerp(1, ROCK_REAL, runtime.real);
    u.uNearby.value = 0;
    for (const p of planets) {
      const body = runtime.bodies.get(p.id);
      if (!body) continue;
      const clear = clearing(p, body.radius);
      const at = Math.hypot(body.x, body.z);
      // Rocks near either edge stray a little over it.
      const stray = (u.uOuter.value - u.uInner.value) * 0.05 + clear * 1.35;
      if (at > u.uInner.value - stray && at < u.uOuter.value + stray) u.uWorlds.value[u.uNearby.value++]!.set(body.x, body.z, clear);
    }
    const out = Math.hypot(camera.position.x, camera.position.z);
    const nearest = Math.hypot(Math.max(0, u.uInner.value - out, out - u.uOuter.value), camera.position.y);
    // A wallpaper is looked at for longer, and from closer.
    const g = lens.paper || LARGEST * u.uScale.value > SHAPELY * u.uPerPixel.value * nearest ? geometry.near : geometry.far;
    g.instanceCount = Math.round(count * u.uDensity.value);
    // Lined-up worlds stand in front of nothing but the sky.
    const shown = runtime.gathered < 1;
    if (mesh.current) { mesh.current.geometry = g; mesh.current.visible = shown; }
    if (band.current) band.current.visible = shown;
  });

  const raycast = useMemo(() => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
    return function (this: THREE.Mesh, caster: THREE.Raycaster, hits: THREE.Intersection[]) {
      const point = caster.ray.intersectPlane(plane, new THREE.Vector3());
      const r = point ? Math.hypot(point.x, point.z) : 0;
      if (!point || r < uniforms.uInner.value || r > uniforms.uOuter.value) return;
      // Reported as far away, so a world in front of or inside the belt is always picked first.
      hits.push({ distance: caster.ray.origin.distanceTo(point) + 1e9, point, object: this });
    };
  }, [uniforms]);

  return (
    <>
      <mesh ref={mesh} geometry={geometry.near} material={rocks} frustumCulled={false} raycast={() => null} />
      <mesh
        ref={band}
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
