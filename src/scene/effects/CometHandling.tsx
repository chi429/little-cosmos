import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sound } from '../../audio/engine';
import { thrown } from '../../simulation/comets';
import type { Point } from '../../simulation/moons';
import { useUi } from '../../store/uiStore';
import { clamp } from '../../utils/math';

/** Below this the plane of the orbits is seen too nearly edge-on to aim along. */
const SHALLOW = 0.55;

/** While the player is sending comets, a drag on the sky lights one and letting go sends it. */
export function CometHandling() {
  const { gl, camera } = useThree();
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const placeAt = useRef<((x: number, y: number) => Point | null) | null>(null);
  const { at, ndc, ray, plane, normal, centre } = useMemo(
    () => ({ at: new THREE.Vector3(), ndc: new THREE.Vector2(), ray: new THREE.Raycaster(), plane: new THREE.Plane(), normal: new THREE.Vector3(), centre: new THREE.Vector3() }),
    [],
  );

  useEffect(() => {
    const canvas = gl.domElement;
    /** Where a point on the screen is among the orbits. */
    const place = (x: number, y: number) => {
      const box = canvas.getBoundingClientRect();
      ndc.set(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const toCamera = at.copy(camera.position).normalize();
      normal.set(0, Math.sign(toCamera.y) || 1, 0);
      const facing = normal.dot(toCamera);
      if (facing < SHALLOW) normal.addScaledVector(toCamera, -facing).normalize().multiplyScalar(Math.sqrt(1 - SHALLOW * SHALLOW)).addScaledVector(toCamera, SHALLOW);
      if (!ray.ray.intersectPlane(plane.setFromNormalAndCoplanarPoint(normal, centre), at)) return null;
      at.clampLength(0, camera.position.length() * 0.9);
      return { x: at.x, y: at.y, z: at.z };
    };
    const ready = () => { const ui = useUi.getState(); return ui.throwing && !ui.dialog && !ui.spectacle; };
    const down = (e: PointerEvent) => {
      if (!ready() || e.target !== canvas) return;
      e.stopPropagation(); // the camera holds still while a comet is aimed
      if (pointer.current || e.button !== 0) return;
      const spot = place(e.clientX, e.clientY);
      if (!spot) return;
      canvas.setPointerCapture(e.pointerId);
      pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      thrown.hold(spot, Math.max(0.55, camera.position.length() / 70));
      sound.kindle();
    };
    const move = (e: PointerEvent) => {
      const p = pointer.current;
      if (!p || p.id !== e.pointerId) return;
      e.stopPropagation();
      p.x = e.clientX;
      p.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (pointer.current?.id !== e.pointerId) return;
      e.stopPropagation();
      pointer.current = null;
      const c = thrown.release();
      if (c) sound.whoosh(clamp(Math.hypot(c.velocity.x, c.velocity.y, c.velocity.z) / c.scale / 17, 0, 1));
    };
    // The scene must not take the end of a flick for a tap on a world.
    const click = (e: MouseEvent) => { if (ready() && e.target === canvas) e.stopPropagation(); };
    const opts = { capture: true };
    window.addEventListener('pointerdown', down, opts);
    window.addEventListener('pointermove', move, opts);
    window.addEventListener('pointerup', up, opts);
    window.addEventListener('pointercancel', up, opts);
    window.addEventListener('click', click, opts);
    const off = useUi.subscribe((s, p) => {
      if (s.throwing !== p.throwing) canvas.style.cursor = s.throwing ? 'crosshair' : '';
      if (p.throwing && !s.throwing) { pointer.current = null; thrown.release(); }
    });
    placeAt.current = place;
    return () => {
      off();
      window.removeEventListener('pointerdown', down, opts);
      window.removeEventListener('pointermove', move, opts);
      window.removeEventListener('pointerup', up, opts);
      window.removeEventListener('pointercancel', up, opts);
      window.removeEventListener('click', click, opts);
    };
  }, [gl, camera, at, ndc, ray, plane, normal, centre]);

  useFrame(() => {
    const p = pointer.current;
    const spot = p && placeAt.current?.(p.x, p.y);
    if (spot) thrown.moveTo(spot);
  }, -2.6);
  return null;
}
