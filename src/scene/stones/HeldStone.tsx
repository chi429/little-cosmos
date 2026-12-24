import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Find } from '../../simulation/finds';
import { CARDS, flashOf } from '../../simulation/materials';
import { runtime } from '../../simulation/runtime';
import { stones } from '../../simulation/stones';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { clamp, damp, easeInOutCubic, lerp } from '../../utils/math';
import { outOfWorld } from '../creatures/finding';
import { grounds } from '../../simulation/ground';
import { stroll } from '../../simulation/stroll';
import { FADES, HeldLight, facingSpot, makeHeld, type HeldShape } from './held';
import { createStoneMaterial } from './look';

/** How much of the room there is it fills, from side to side. */
const FILLS = 0.74;
/** Which way the light comes from, as the player sees it: over their left shoulder. */
const LIGHT = new THREE.Vector3(-0.62, 0.62, 0.55).normalize();
/** How far each is tipped towards the player, to show its top. */
const TIP = 0.3;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The stone in the player's hand, turning in the light in front of everything else. */
export function HeldStone() {
  const group = useRef<THREE.Group>(null);
  const { material, shade, mesh, ready, light } = useMemo(() => {
    const material = createStoneMaterial();
    // Its own light, so that it can be seen by night and a long way from any star.
    material.uniforms.uSun = { value: new THREE.Color(1, 1, 1) };
    material.uniforms.uHeld!.value = 1;
    const shade = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: { uDim: { value: 0 } },
      vertexShader: 'varying vec2 vAt;void main(){vAt=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'varying vec2 vAt;uniform float uDim;void main(){gl_FragColor=vec4(.002,.003,.008,uDim*(.82+.18*min(1.,dot(vAt,vAt))));}',
    });
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    mesh.renderOrder = 1000;
    // In front of everything, however close the ground is.
    mesh.onBeforeRender = (gl) => { gl.clearDepth(); };
    return { material, shade, mesh, ready: new Map<Find, HeldShape>(), light: new HeldLight() };
  }, []);
  useEffect(() => () => { material.dispose(); shade.dispose(); light.dispose(); for (const r of ready.values()) r.geometry.dispose(); }, [material, shade, ready, light]);
  const s = useMemo(() => ({
    kind: null as Find | null, eye: new THREE.Vector3(), from: new THREE.Vector3(), ahead: new THREE.Vector3(), way: new THREE.Quaternion(),
    spot: new THREE.Vector3(), turn: new THREE.Euler(0, 0, 0, 'XYZ'), sparked: Infinity,
  }), []);

  useFrame(({ gl, camera, size }, raw) => {
    const { held, insets } = useUi.getState();
    if (!group.current) return;
    group.current.visible = !!held;
    if (!held) {
      s.kind = null;
      shade.uniforms.uDim!.value = 0;
      // Whatever has been tapped is likely to be picked up next, so it is made while its ring is still in the air.
      const next = stones.chosen?.kind;
      if (next && stones.settled && !ready.has(next)) ready.set(next, makeHeld(next));
      return;
    }
    const dt = Math.min(raw, 0.05);
    const still = calm();
    stones.hold(dt, stroll.held, still);
    let r = ready.get(held.kind);
    if (!r) ready.set(held.kind, (r = makeHeld(held.kind)));
    const { uniforms: u } = material;
    if (s.kind !== held.kind) {
      s.kind = held.kind;
      mesh.geometry = r.geometry;
      const { glow, elements } = CARDS[held.kind];
      u.uGlow!.value.set(glow?.color ?? '#000000').multiplyScalar(1.15);
      u.uFlash!.value.set(flashOf(elements));
      u.uTorch!.value = 0;
    }
    r.spots.setXYZW(0, 0, 0, 1, held.own);
    r.spots.needsUpdate = true;
    const planet = useUniverse.getState().planets.find((p) => p.id === stroll.planetId);
    const b = planet && runtime.bodies.get(planet.id);
    if (planet) u.uColor!.value.set(planet.color);

    // Straight ahead is the middle of whatever the interface leaves free.
    const eye = camera as THREE.PerspectiveCamera;
    const slope = Math.tan((eye.fov * Math.PI) / 360);
    const free = Math.min(size.width - insets.left - insets.right, size.height - insets.top - insets.bottom);
    const share = (Math.max(110, free) * FILLS) / size.height;
    const far = eye.near * 12;
    const large = (share * slope * far) / r.radius;
    const up = easeInOutCubic(stones.risen);
    s.ahead.set(0, 0, -1).applyQuaternion(eye.quaternion);
    mesh.position.copy(s.ahead).multiplyScalar(far).add(eye.position);
    let scale = large;
    if (up < 1 && b && stones.held) {
      // Along the way from where it lay, growing as it comes.
      const { at, size: own } = stones.held;
      outOfWorld(b, planet.flattening, at, 1 + (grounds.get(b.id)?.()?.(at).lift ?? 0) + own * 0.4, s.from);
      s.from.sub(eye.position);
      const away = s.from.length();
      s.from.multiplyScalar(far / away).add(eye.position);
      mesh.position.lerpVectors(s.from, mesh.position, up);
      scale = lerp((own * b.radius * far) / away, large, up);
    } else if (up < 1) scale = large * (0.6 + 0.4 * up);
    mesh.quaternion.copy(eye.quaternion).multiply(s.way.setFromEuler(s.turn.set(TIP * up + stones.tip, stones.round + held.own * 6, 0)));
    mesh.scale.setScalar(scale);
    // Turned about its own middle.
    mesh.position.sub(s.from.copy(r.middle).multiplyScalar(scale).applyQuaternion(mesh.quaternion));
    mesh.updateMatrixWorld();

    u.uTorch!.value = damp(u.uTorch!.value, stones.torch ? 1 : 0, still ? 40 : 6, dt);
    shade.uniforms.uDim!.value = up * lerp(0.58, 0.9, u.uTorch!.value);
    u.uEyeAt!.value.copy(mesh.worldToLocal(s.eye.copy(eye.position)));
    s.way.copy(mesh.quaternion).invert().multiply(eye.quaternion);
    u.uStar!.value.copy(LIGHT).applyQuaternion(s.way);
    u.uAbove!.value.set(0, 1, 0).applyQuaternion(s.way);
    light.cast(gl, r, u.uStar!.value, material);
    if (stones.sparked < s.sparked) facingSpot(r, u.uEyeAt!.value, s.spot);
    s.sparked = stones.sparked;
    const left = clamp(1 - stones.sparked / FADES, 0, 1);
    u.uSpark!.value.set(s.spot.x, s.spot.y, s.spot.z, left ** 2 * (still ? 0.6 : 1) * (0.82 + 0.18 * Math.sin(stones.sparked * 70)));
  });

  return (
    <group ref={group} visible={false}>
      <mesh material={shade} frustumCulled={false} renderOrder={999} raycast={() => null}><planeGeometry args={[2, 2]} /></mesh>
      <primitive object={mesh} />
    </group>
  );
}
