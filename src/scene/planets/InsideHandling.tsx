import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { knockOn, pickLayer } from '../../app/insides';
import { insideOf, layerAt, meet } from '../../simulation/insides';
import { moonMotion } from '../../simulation/moons';
import { opening } from '../../simulation/opening';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { currentWarmth, useUniverse } from '../../store/universeStore';
import { intoWorld, ontoLand } from './touch';

/** Further than this in pixels, or longer than this in milliseconds, and it was not a tap. */
const TAP = { far: 8, long: 500 };

/** Tap a layer of an opened world to pick it out, or the outside of it to send a tremor through. */
export function InsideHandling() {
  const { gl, camera } = useThree();
  const tap = useRef<{ x: number; y: number } | null>(null);
  const s = useMemo(() => ({ ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), from: new THREE.Vector3(), way: new THREE.Vector3() }), []);

  // Only listens: the camera controls and the moons still get every event.
  useEffect(() => {
    let down: { id: number; x: number; y: number; at: number } | null = null;
    const press = (e: PointerEvent) => {
      // A second finger means that somebody is zooming.
      down = down || e.target !== gl.domElement || e.button !== 0 ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, at: performance.now() };
    };
    const lift = (e: PointerEvent) => {
      if (down?.id === e.pointerId && performance.now() - down.at < TAP.long && Math.hypot(e.clientX - down.x, e.clientY - down.y) < TAP.far) tap.current = { x: e.clientX, y: e.clientY };
      down = null;
    };
    const off = () => { down = null; };
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', press, opts);
    window.addEventListener('pointerup', lift, opts);
    window.addEventListener('pointercancel', off, opts);
    return () => {
      window.removeEventListener('pointerdown', press, opts);
      window.removeEventListener('pointerup', lift, opts);
      window.removeEventListener('pointercancel', off, opts);
    };
  }, [gl]);

  useFrame((_, raw) => {
    opening.advance(Math.min(raw, 0.1));
    const at = tap.current;
    tap.current = null;
    const { id } = opening;
    if (!id) return;
    const { view, spectacle, dialog, down, sculpting, photo } = useUi.getState();
    const { selectedId, planets } = useUniverse.getState();
    const planet = planets.find((p) => p.id === id);
    const b = runtime.bodies.get(id);
    // Nobody goes down to a world that is open, or shapes its land, or leaves it like that.
    if (!planet || !b || selectedId !== id || view !== 'planet' || down || sculpting) return opening.shut();
    if (!at || spectacle || dialog || photo || moonMotion.pulling || opening.open < 0.6) return;
    const { ray, ndc, from, way } = s;
    const box = gl.domElement.getBoundingClientRect();
    ndc.set(((at.x - box.left) / box.width) * 2 - 1, -((at.y - box.top) / box.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    from.copy(ray.ray.origin);
    intoWorld(b, from.set(from.x - b.x, from.y - b.y, from.z - b.z).divideScalar(b.radius));
    intoWorld(b, way.copy(ray.ray.direction));
    from.y /= 1 - planet.flattening;
    way.y /= 1 - planet.flattening;
    const inside = insideOf(planet, currentWarmth());
    const met = meet(inside, opening.open, opening.cut, ontoLand(b, from), ontoLand(b, way).normalize());
    if (!met) return;
    if (met.outside) knockOn({ x: met.x / met.r, y: met.y / met.r, z: met.z / met.r }, ndc.x * 0.6);
    else pickLayer(layerAt(inside, met.r - 0.001).id, ndc.x * 0.6);
  }, -1);

  return null;
}
