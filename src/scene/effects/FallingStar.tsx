import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { followStar, holdNight } from '../../app/fallenStar';
import { GLARE_FRAGMENT, SPRAY_FRAGMENT, SPRAY_VERTEX, STREAK_FRAGMENT, STREAK_VERTEX } from '../../shaders/falling';
import { CORONA_VERTEX } from '../../shaders/space';
import { DUST_SECONDS, FALL, LANDS_AT, SHOWS_AT, falling, flashAt, headAt, streakAt, viewAt } from '../../simulation/falling';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import { clamp, smoothstep } from '../../utils/math';
import { apart } from '../../utils/sphere';
import { pixelAt } from '../lens';
import { quad, sharedUniforms } from '../shared';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
const GRAINS = { high: 6000, low: 1900 };
/** Seconds that its trail hangs in the sky. */
const TRAIL_SECONDS = 9;

/** The strips it is drawn with; see STREAK_VERTEX. */
const strips = (() => {
  const steps = 64;
  const position: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < 7; k++) for (let i = 0; i <= steps; i++) {
    const n = position.length / 3;
    position.push(i / steps, -1, k, i / steps, 1, k);
    if (i < steps) index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  g.setIndex(index);
  return g;
})();

/** What comes down in The Fallen Star, the light of it, the dust it throws up, and the glow it leaves over the horizon. */
export function FallingStar() {
  const low = useIsLowQuality();
  const outer = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  const streak = useRef<THREE.Mesh>(null);
  const head = useRef<THREE.Mesh>(null);
  const blow = useRef<THREE.Mesh>(null);
  const dust = useRef<THREE.Points>(null);
  const { grains, streaky, headGlare, blowGlare, spray } = useMemo(() => {
    const many = GRAINS[low ? 'low' : 'high'];
    const grains = new THREE.BufferGeometry();
    grains.setAttribute('position', new THREE.BufferAttribute(new Float32Array(many * 3), 3));
    grains.setAttribute('aThrow', new THREE.BufferAttribute(Float32Array.from({ length: many * 4 }, (_, i) => Math.random() * (i % 4 ? 1 : Math.PI * 2)), 4));
    const { uTime, uDirect } = sharedUniforms;
    const glare = () => ({ uTime, uDirect, uSize: { value: 1 }, uHead: { value: 0 }, uFlash: { value: 0 }, uGlow: { value: 0 }, uSince: { value: 0 } });
    return {
      grains,
      streaky: new THREE.ShaderMaterial({
        vertexShader: STREAK_VERTEX, fragmentShader: STREAK_FRAGMENT, side: THREE.DoubleSide, ...additive,
        uniforms: { uDirect, uFrom: { value: new THREE.Vector3() }, uTo: { value: new THREE.Vector3(FALL.x, FALL.y, FALL.z) }, uGone: { value: 0 }, uAge: { value: 0 }, uSeconds: { value: LANDS_AT - SHOWS_AT }, uShine: { value: 0 }, uMin: { value: 0 } },
      }),
      headGlare: new THREE.ShaderMaterial({ vertexShader: CORONA_VERTEX, fragmentShader: GLARE_FRAGMENT, uniforms: glare(), ...additive }),
      blowGlare: new THREE.ShaderMaterial({ vertexShader: CORONA_VERTEX, fragmentShader: GLARE_FRAGMENT, uniforms: glare(), ...additive }),
      spray: new THREE.ShaderMaterial({
        vertexShader: SPRAY_VERTEX, fragmentShader: SPRAY_FRAGMENT, ...additive,
        uniforms: { uDirect, uAt: { value: new THREE.Vector3(FALL.x, FALL.y, FALL.z) }, uColor: { value: new THREE.Color() }, uSince: { value: 0 }, uGlow: { value: 0 }, uTall: { value: 1 }, uSoft: { value: 1 } },
      }),
    };
  }, [low]);
  useEffect(() => () => { grains.dispose(); for (const m of [streaky, headGlare, blowGlare, spray]) m.dispose(); }, [grains, streaky, headGlare, blowGlare, spray]);

  // Before anybody moves, and before the camera does.
  useFrame(({ size }, raw) => {
    followStar(Math.min(raw, 0.1));
    const c = falling.current;
    if (!c) return;
    const { facing, ...pose } = viewAt(c, size.width < size.height, calm());
    stroll.direct(c.at, facing, pose, Math.min(raw, 0.1), calm());
  }, -2.85);

  useFrame(({ camera, size, viewport }) => {
    holdNight();
    const { planetId: id, current: c, since } = falling;
    const b = id ? runtime.bodies.get(id) : undefined;
    const planet = id ? useUniverse.getState().planets.find((p) => p.id === id) : undefined;
    if (!outer.current || !spin.current || !streak.current || !head.current || !blow.current || !dust.current) return;
    const shown = !!b && !!planet && stroll.planetId === id;
    outer.current.visible = shown;
    if (!shown) return;
    outer.current.position.set(b.x, b.y, b.z);
    outer.current.rotation.set(b.lean, 0, b.roll);
    outer.current.scale.set(b.radius, b.radius * (1 - planet.flattening), b.radius);
    spin.current.rotation.y = b.spin;
    const still = calm();

    const age = c ? c.age - SHOWS_AT : Infinity;
    const { gone, shine } = streakAt(c?.age ?? 0);
    streak.current.visible = age > 0 && age < TRAIL_SECONDS;
    head.current.visible = !!c && shine > 0.01;
    if (c) {
      const { uFrom, uGone, uAge, uShine, uMin } = streaky.uniforms;
      uFrom!.value.set(c.start.x, c.start.y, c.start.z);
      uGone!.value = gone;
      uAge!.value = age;
      uShine!.value = shine;
      uMin!.value = pixelAt(camera, size) * 0.7;
      const at = headAt(c, gone);
      head.current.position.set(at.x, at.y, at.z);
      headGlare.uniforms.uHead!.value = shine * (still ? 0.6 : 1);
      headGlare.uniforms.uSize!.value = b.radius * 0.62;
    }

    // From close by it is the ground that glows, and not the sky.
    const from = stroll.planetId === id ? smoothstep(0.14, 0.34, apart(stroll.at, FALL)) : 0;
    const flash = flashAt(since) * (still ? 0.35 : 1);
    blowGlare.uniforms.uFlash!.value = flash;
    blowGlare.uniforms.uSince!.value = clamp(since, 0, 20);
    blowGlare.uniforms.uGlow!.value = falling.heat * from;
    blowGlare.uniforms.uSize!.value = b.radius * 1.1;
    blow.current.visible = flash > 0.002 || falling.heat * from > 0.004;
    dust.current.visible = since < DUST_SECONDS;
    if (dust.current.visible) {
      const u = spray.uniforms;
      u.uSince!.value = since;
      u.uGlow!.value = Math.max(falling.heat, flash);
      u.uColor!.value.set(planet.color);
      u.uTall!.value = camera.projectionMatrix.elements[5]! * size.height * viewport.dpr * 0.5;
      u.uSoft!.value = viewport.dpr;
    }
  });

  return (
    <group ref={outer} visible={false}>
      <group ref={spin} name="falling star">
        <mesh ref={streak} geometry={strips} material={streaky} frustumCulled={false} raycast={() => null} />
        <mesh ref={head} geometry={quad} material={headGlare} frustumCulled={false} raycast={() => null} />
        <mesh ref={blow} position={[FALL.x * 1.02, FALL.y * 1.02, FALL.z * 1.02]} geometry={quad} material={blowGlare} frustumCulled={false} raycast={() => null} />
        <points ref={dust} geometry={grains} material={spray} frustumCulled={false} raycast={() => null} />
      </group>
    </group>
  );
}
