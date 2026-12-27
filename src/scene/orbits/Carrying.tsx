import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { finishHomecoming } from '../../app/actions';
import { carryingStep } from '../../missions/redGiant';
import { carrier, living, stranded } from '../../simulation/carrying';
import { habitableZone } from '../../simulation/habitability';
import { sceneToAu } from '../../simulation/orbitalPhysics';
import { nearestHome } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useMissions } from '../../store/missionStore';
import { useUi } from '../../store/uiStore';
import { currentWarmth, useUniverse } from '../../store/universeStore';
import { clamp } from '../../utils/math';

/** The rings round worlds waiting to be carried. They live in the page, like the labels; the scene moves them, and reads the finger holding one. */
export const carryGrips = {
  els: new Map<string, HTMLElement>(),
  /** Where each of them is, in CSS pixels. */
  at: new Map<string, { x: number; y: number }>(),
  /** Where the middle of one is being held, while it is. */
  held: null as { id: string; x: number; y: number } | null,
  /** How far apart things are in the scene for each pixel between them, over by the star. */
  perPixel: 0.1,
};

/** No ring is smaller than a fingertip. */
const LEAST = 23;

export function Carrying() {
  /** How far out the one being held may go: not much past the warm zone, or past where it was. */
  const furthest = useRef(0);
  const { ray, ndc, v } = useMemo(() => ({ ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), v: new THREE.Vector3() }), []);

  useFrame(({ camera, size }) => {
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
    carryGrips.perPixel = (camera.position.length() * tan * 2) / size.height;
    const { held } = carryGrips;
    if (!held) furthest.current = 0;
    carrier.held = null;
    if (held) {
      ray.setFromCamera(ndc.set((held.x / size.width) * 2 - 1, 1 - (held.y / size.height) * 2), camera);
      const { origin, direction } = ray.ray;
      const reach = -origin.y / direction.y;
      if (reach > 0 && Number.isFinite(reach)) {
        v.copy(direction).multiplyScalar(reach).add(origin);
        carrier.held = { id: held.id, x: v.x, z: v.z };
        const u = useUniverse.getState();
        const p = u.planets.find((o) => o.id === held.id);
        if (p && !furthest.current) furthest.current = Math.max(p.distance, habitableZone(p.atmosphere, currentWarmth()).outer * 1.35);
        const distance = Number(clamp(sceneToAu(Math.hypot(v.x, v.z), runtime.room(u.star)), nearestHome(currentWarmth()), furthest.current).toPrecision(4));
        if (p && p.distance !== distance) u.updatePlanet(held.id, { distance });
      }
    }

    v.set(0, 0, 0).project(camera);
    const star = { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height };
    for (const [id, el] of carryGrips.els) {
      const b = runtime.bodies.get(id);
      if (!b) continue;
      v.set(b.x, b.y, b.z);
      const px = (b.radius / camera.position.distanceTo(v) / tan) * size.height * 0.5;
      v.project(camera);
      const at = { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height };
      carryGrips.at.set(id, at);
      el.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      el.style.setProperty('--reach', `${(Math.max(LEAST, px + 9) * 2).toFixed(0)}px`);
      el.style.setProperty('--starward', `${((Math.atan2(star.y - at.y, star.x - at.x) * 180) / Math.PI).toFixed(1)}deg`);
      el.style.opacity = v.z < 1 ? '1' : '0';
      el.dataset.x = at.x.toFixed(0);
      el.dataset.y = at.y.toFixed(0);
      el.dataset.star = `${star.x.toFixed(0)},${star.y.toFixed(0)}`;
    }

    // Where two are close together, the upper one has its name above it.
    for (const [id, el] of carryGrips.els) {
      const at = carryGrips.at.get(id);
      let above = false;
      if (at) for (const [other, o] of carryGrips.at) if (other !== id && Math.abs(o.x - at.x) < 76 && Math.abs(o.y - at.y) < 48 && (o.y > at.y || (o.y === at.y && other > id))) above = true;
      el.toggleAttribute('data-above', above);
    }

    // Once the last of them has settled in by the little star, it is time to look at them all together.
    const { planets, mode } = useUniverse.getState();
    if (carrier.still && !useUi.getState().spectacle && carryingStep({ mode }, useMissions.getState().progress) === 'home'
      && living(planets).length && !stranded(planets, currentWarmth()).length) finishHomecoming();
  });
  return null;
}
