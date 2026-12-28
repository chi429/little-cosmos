import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sound } from '../../audio/engine';
import { focusStar } from '../../hooks/useFocusPlanet';
import {
  DUST_RING_FRAGMENT, DUST_RING_VERTEX, GRAIN_FRAGMENT, GRAIN_VERTEX, STREAM_FRAGMENT, STREAM_VERTEX,
} from '../../shaders/dust';
import { orbitalPeriod } from '../../simulation/orbitalPhysics';
import { isGiant } from '../../simulation/planetFactory';
import { dustEdges, dustiness, dustShares, grips, pullOn } from '../../simulation/pull';
import { runtime } from '../../simulation/runtime';
import { darkShare, fallsDark } from '../../simulation/stars';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { Dust, Planet } from '../../types/planet';
import { damp, lerp, seeded } from '../../utils/math';
import { pixelAt } from '../lens';
import { ribbon } from '../orbits/Orbit';
import { sharedUniforms } from '../shared';
import { followed } from './BentLight';

const WRAP = Math.PI * 2 * 64;
/** How far round the inside of the ring goes in a simulation second: as fast as a world would there. */
const TURN = (Math.PI * 2) / orbitalPeriod(0.014);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** How much of what the dust goes round is black hole. Round one, it shines by itself. Shared by all of it. */
const heat = { value: 0 };

/** Points with nothing but four random numbers each; shaders decide where they go. */
export function specks(count: number, channel: number) {
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < rand.length; i++) rand[i] = seeded(i + 1, channel);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
  return g;
}

/** Ground to powder, everything is duller than it was, and a little browner. */
const EARTHY = new THREE.Color('#8d7762');
export const powder = (color: string, into = new THREE.Color()) => into.set(color).lerp(EARTHY, 0.5);

const ACROSS = 96;
/** What is where across the ring. Each world's dust lies thickest in a lane of its own, and mixes with the rest at the edges. */
function paintBands(data: Float32Array, dust: readonly Dust[]) {
  const shares = dustShares(dust);
  const lanes = dust.map(({ world }, i) => {
    const at = 0.24 + 0.42 * seeded(world.seed, 71);
    return { at, wide: 0.2 + 0.16 * seeded(world.seed, 72), much: shares[i]!, color: powder(world.color) };
  });
  for (let k = 0; k < ACROSS; k++) {
    const x = (k + 0.5) / ACROSS;
    let [r, g, b, all, thick] = [0, 0, 0, 1e-6, 0];
    for (const { at, wide, much, color } of lanes) {
      const here = much * (0.12 + Math.exp(-(((x - at) / wide) ** 2)));
      r += color.r * here;
      g += color.g * here;
      b += color.b * here;
      all += here;
      thick += here;
    }
    data.set([r / all, g / all, b / all, Math.min(1.2, thick)], k * 4);
  }
}

export function createDustMaterials() {
  const bands = new THREE.DataTexture(new Float32Array(ACROSS * 4), ACROSS, 1, THREE.RGBAFormat, THREE.FloatType);
  bands.minFilter = bands.magFilter = THREE.NearestFilter;
  const uniforms = {
    uBands: { value: bands }, uSun: sharedUniforms.uSun, uDirect: sharedUniforms.uDirect, uPixel: sharedUniforms.uClose,
    uInner: { value: 2.6 }, uOuter: { value: 4.8 }, uTurn: { value: 0 }, uDusty: { value: 0 }, uReveal: { value: 1 }, uFine: { value: 1 }, uPerPixel: { value: 0.001 }, uChip: { value: 2.6 },
    uGaps: { value: Array.from({ length: 4 }, () => new THREE.Vector3()) }, uHeat: heat,
  };
  const see = { uniforms, transparent: true, depthWrite: false } as const;
  return {
    uniforms, bands,
    haze: new THREE.ShaderMaterial({ vertexShader: DUST_RING_VERTEX, fragmentShader: DUST_RING_FRAGMENT, side: THREE.DoubleSide, ...see }),
    grains: new THREE.ShaderMaterial({ vertexShader: GRAIN_VERTEX, fragmentShader: GRAIN_FRAGMENT, ...see }),
  };
}

export const createStreamMaterial = () => new THREE.ShaderMaterial({
  vertexShader: STREAM_VERTEX, fragmentShader: STREAM_FRAGMENT, transparent: true, depthWrite: false,
  uniforms: {
    uTime: { value: 0 }, uSun: sharedUniforms.uSun, uPixel: sharedUniforms.uClose, uPerPixel: { value: 0.001 }, uColor: { value: new THREE.Color() },
    uGrip: { value: 0 }, uRadius: { value: 1 }, uStretch: { value: 1 }, uHeading: { value: 0 }, uAway: { value: 4 }, uInner: { value: 2.6 }, uOuter: { value: 4.8 }, uGas: { value: 0 }, uChip: { value: 2.6 }, uHeat: heat,
  },
});

/** A world pulled towards its star is as much longer as this, and that much thinner across. */
export const stretchOf = (grip: number) => ({ long: 1 + 0.3 * grip, across: 1 - 0.1 * grip });

/** What the size of a chip of rock goes by. Larger stars have wider rings, but not larger rocks. */
const chips = () => lerp(Math.min(2.7, dustEdges(runtime.core)[0]), 0.12, runtime.real);

/** Worlds sweep up the dust around them, so it never cuts straight through one. */
function sweepGaps(gaps: THREE.Vector3[], inner: number, outer: number) {
  let n = 0;
  for (const { x, z, radius } of runtime.bodies.values()) {
    const away = Math.hypot(x, z);
    if (n < gaps.length && away > inner - radius * 2.5 && away < outer + radius * 2.5) gaps[n++]!.set(x, z, radius);
  }
  while (n < gaps.length) gaps[n++]!.set(0, 0, 0);
}

function DustRing() {
  const low = useIsLowQuality();
  const ring = useRef<THREE.Mesh>(null);
  const points = useRef<THREE.Points>(null);
  const { uniforms: u, bands, haze, grains } = useMemo(createDustMaterials, []);
  useEffect(() => () => { haze.dispose(); grains.dispose(); bands.dispose(); }, [haze, grains, bands]);
  const geometry = useMemo(() => specks(low ? 4500 : 22000, 83), [low]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  const painted = useRef<{ dust: readonly Dust[] | null; clock: number }>({ dust: null, clock: runtime.time });
  /** How much of a ring there is to see, and to tap, however it is drawn. */
  const open = useRef(1);

  useFrame(({ camera, size }, dt) => {
    const { dust, star } = useUniverse.getState();
    heat.value = damp(heat.value, fallsDark(star) ? 1 : darkShare(star), 2, dt);
    const now = painted.current;
    if (dust !== now.dust) {
      // The last of it keeps its colour while it is swept away.
      if (dust.length) { paintBands(bands.image.data as Float32Array, dust); bands.needsUpdate = true; }
      now.dust = dust;
    }
    [u.uInner.value, u.uOuter.value] = dustEdges(runtime.core);
    sweepGaps(u.uGaps.value, u.uInner.value, u.uOuter.value);
    u.uDusty.value = damp(u.uDusty.value, dustiness(dust), 1.4, dt);
    u.uTurn.value = (u.uTurn.value + Math.max(0, runtime.time - now.clock) * TURN) % WRAP;
    now.clock = runtime.time;
    // From the ground it would be seen edge on, as nothing but a line through the star. And sizes are compared in front of an empty sky.
    open.current = damp(open.current, useUi.getState().down ? 0 : 1, 4, dt) * (1 - runtime.gathered);
    // Round a black hole by itself the ring is glowing gas, and is drawn with the light it bends.
    u.uReveal.value = open.current * (1 - followed.amount);
    u.uChip.value = chips();
    u.uFine.value = low ? 0 : 1;
    u.uPerPixel.value = pixelAt(camera, size);
    const shown = u.uDusty.value * u.uReveal.value > 0.004;
    if (ring.current) ring.current.visible = shown;
    if (points.current) points.current.visible = shown;
  });

  const raycast = useMemo(() => {
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0));
    return function (this: THREE.Mesh, caster: THREE.Raycaster, hits: THREE.Intersection[]) {
      const point = u.uDusty.value > 0.2 && open.current > 0.02 ? caster.ray.intersectPlane(plane, new THREE.Vector3()) : null;
      const r = point ? Math.hypot(point.x, point.z) : 0;
      // Worlds are always picked first, as with belts.
      if (point && r > u.uInner.value && r < u.uOuter.value * 0.9) hits.push({ distance: caster.ray.origin.distanceTo(point) + 1e9, point, object: this });
    };
  }, [u]);

  return (
    <>
      <mesh ref={ring} geometry={ribbon} material={haze} frustumCulled={false} renderOrder={1} visible={false} raycast={raycast}
        onClick={(e) => {
          if (e.delta > 8) return; // a drag, not a tap
          e.stopPropagation();
          focusStar();
        }} />
      <points ref={points} geometry={geometry} material={grains} frustumCulled={false} renderOrder={2} visible={false} raycast={() => null} />
    </>
  );
}

/** What is streaming off one world just now. */
function Stream({ planet, geometry }: { planet: Planet; geometry: THREE.BufferGeometry }) {
  const points = useRef<THREE.Points>(null);
  const material = useMemo(createStreamMaterial, []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ camera, size }) => {
    const b = runtime.bodies.get(planet.id);
    const grip = grips.of(planet.id) * (1 - runtime.gathered);
    if (!points.current) return;
    points.current.visible = !!b && grip > 0.01 && !useUi.getState().down;
    if (!b) return;
    const u = material.uniforms;
    u.uTime!.value = sharedUniforms.uTime.value * (calm.matches ? 0.35 : 1);
    u.uGrip!.value = grip;
    u.uRadius!.value = b.radius;
    u.uStretch!.value = stretchOf(grip).long;
    u.uHeading!.value = Math.atan2(b.z, b.x);
    u.uAway!.value = Math.hypot(b.x, b.z);
    [u.uInner!.value, u.uOuter!.value] = dustEdges(runtime.core);
    u.uChip!.value = chips();
    u.uGas!.value = isGiant(planet.type) ? 1 : 0;
    u.uPerPixel!.value = pixelAt(camera, size);
    powder(planet.color, u.uColor!.value).multiplyScalar(1.15);
  });
  return <points ref={points} geometry={geometry} material={material} frustumCulled={false} renderOrder={3} visible={false} raycast={() => null} />;
}

/** Dust the star has pulled out of worlds that came too close, and whatever is on its way in. */
export function StarDust() {
  const low = useIsLowQuality();
  const planets = useUniverse((s) => s.planets);
  const flow = useMemo(() => specks(low ? 2400 : 10000, 59), [low]);
  useEffect(() => () => flow.dispose(), [flow]);
  const heard = useRef(0);
  useFrame(() => {
    // A low rumble, quiet enough to leave on.
    const { paused } = useUniverse.getState();
    const level = paused ? 0 : 0.5 * Math.min(1, grips.firmest * 1.6);
    if (Math.abs(level - heard.current) < 0.02 && (level || !heard.current)) return;
    heard.current = level;
    sound.strain(level);
  });
  return (
    <>
      <DustRing />
      {planets.map((p) => (pullOn(p) || grips.of(p.id) ? <Stream key={p.id} planet={p} geometry={flow} /> : null))}
    </>
  );
}
