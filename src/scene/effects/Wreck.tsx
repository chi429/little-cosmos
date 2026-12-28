import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { CORONA_VERTEX } from '../../shaders/space';
import { CHUNK_FRAGMENT, CHUNK_VERTEX, DEBRIS_FRAGMENT, DEBRIS_VERTEX, FLASH_FRAGMENT } from '../../shaders/wreck';
import { RING_INNER, ringOuter } from '../../simulation/planetFactory';
import { ageing } from '../../simulation/ageing';
import { kindling } from '../../simulation/kindling';
import { eclipses } from '../../simulation/eclipse';
import { firstLights } from '../../simulation/firstLights';
import { hatching } from '../../simulation/hatching';
import { falling } from '../../simulation/falling';
import { rising } from '../../simulation/rising';
import { hearts } from '../../simulation/hearts';
import { runtime } from '../../simulation/runtime';
import { flash, heat, spread, winding, wrecks } from '../../simulation/wreck';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { seeded, smoothstep } from '../../utils/math';
import { quad, rock, sharedUniforms } from '../shared';

const randoms = (count: number, channel: number) => {
  const a = new Float32Array(count * 4);
  for (let i = 0; i < a.length; i++) a[i] = seeded(i + 1, channel);
  return a;
};

function chunkGeometry(count: number) {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(rock.getIndex()!.clone());
  g.setAttribute('position', rock.getAttribute('position').clone());
  g.setAttribute('aRand', new THREE.InstancedBufferAttribute(randoms(count, 11), 4));
  const shape = randoms(count, 23).map((v, i) => (i % 4 === 3 ? v : v - 0.5 || 0.1));
  g.setAttribute('aShape', new THREE.InstancedBufferAttribute(shape, 4));
  g.instanceCount = count;
  return g;
}

function dustGeometry(count: number) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(randoms(count, 37), 4));
  return g;
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A moon coming apart and winding itself into rings. */
export function Wreck() {
  const low = useIsLowQuality();
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.Mesh>(null);
  const chunks = useMemo(() => chunkGeometry(low ? 130 : 420), [low]);
  const dust = useMemo(() => dustGeometry(low ? 2200 : 7500), [low]);
  useEffect(() => () => chunks.dispose(), [chunks]);
  useEffect(() => () => dust.dispose(), [dust]);

  const { u, rocks, grains, burst } = useMemo(() => {
    const u = {
      uSun: sharedUniforms.uSun, uPixel: sharedUniforms.uClose,
      uAge: { value: 0 }, uWind: { value: 0 }, uSpread: { value: 0 }, uHeat: { value: 0 }, uFlash: { value: 0 }, uFade: { value: 1 },
      uInner: { value: 1 }, uOuter: { value: 2 }, uMoon: { value: 0.1 }, uRadius: { value: 1 }, uSize: { value: 1 },
      uFrom: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color() }, uTint: { value: new THREE.Color() },
    };
    const glow = { uniforms: u, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    return {
      u,
      rocks: new THREE.ShaderMaterial({ vertexShader: CHUNK_VERTEX, fragmentShader: CHUNK_FRAGMENT, uniforms: u }),
      grains: new THREE.ShaderMaterial({ vertexShader: DEBRIS_VERTEX, fragmentShader: DEBRIS_FRAGMENT, ...glow }),
      burst: new THREE.ShaderMaterial({ vertexShader: CORONA_VERTEX, fragmentShader: FLASH_FRAGMENT, ...glow }),
    };
  }, []);
  useEffect(() => () => { rocks.dispose(); grains.dispose(); burst.dispose(); }, [rocks, grains, burst]);

  useFrame((_, dt) => {
    const over = wrecks.advance(Math.min(dt, 0.05));
    const w = wrecks.current;
    const b = w && runtime.bodies.get(w.planetId);
    const p = w && useUniverse.getState().planets.find((x) => x.id === w.planetId);
    const ui = useUi.getState();
    if (ui.spectacle && !firstLights.current && !eclipses.current && !hearts.current && !ageing.current && !kindling.current && !hatching.current && !rising.current && !falling.current && (over || !b || !p)) ui.setSpectacle(false);
    if (!group.current || !light.current) return;
    group.current.visible = !!(w && b && p);
    if (!w || !b || !p) return;

    group.current.position.set(b.x, 0, b.z);
    group.current.rotation.set(b.lean, 0, b.roll);
    group.current.scale.setScalar(b.radius);
    const across = ringOuter(p.type) - RING_INNER;
    u.uAge.value = w.age;
    u.uWind.value = winding(w.age);
    u.uSpread.value = Math.min(spread(w.age), Math.PI);
    u.uHeat.value = heat(w.age);
    u.uFlash.value = flash(w.age) * (calm() ? 0.25 : 1);
    u.uFade.value = 1 - smoothstep(6, 13, w.age);
    u.uInner.value = RING_INNER + across * Math.max(w.inner, 0.04);
    u.uOuter.value = RING_INNER + across * 0.97;
    u.uMoon.value = w.look.size;
    u.uRadius.value = b.radius;
    u.uSize.value = b.radius * 7;
    u.uFrom.value.set(w.at.x, w.at.y, w.at.z);
    u.uCenter.value.set(b.x, 0, b.z);
    u.uColor.value.set(w.look.color);
    u.uTint.value.set(w.look.color);
    light.current.position.copy(u.uFrom.value);
    light.current.visible = w.age < 4;
  });

  return (
    <group ref={group} visible={false}>
      <mesh geometry={chunks} material={rocks} frustumCulled={false} raycast={() => null} />
      <points geometry={dust} material={grains} frustumCulled={false} raycast={() => null} renderOrder={3} />
      <mesh ref={light} geometry={quad} material={burst} frustumCulled={false} raycast={() => null} renderOrder={4} />
    </group>
  );
}
