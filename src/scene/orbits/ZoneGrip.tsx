import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { auToScene, sceneToAu } from '../../simulation/orbitalPhysics';
import { runtime } from '../../simulation/runtime';
import { heatStar, starWarmth } from '../../simulation/stars';
import { useUi } from '../../store/uiStore';
import { useUniverse, zoneOf } from '../../store/universeStore';
import { damp } from '../../utils/math';

/** The handle on the warm zone. It lives in the page, like the labels; the scene moves it, and reads the finger holding it. */
export const zoneGrip = {
  el: null as HTMLElement | null,
  /** Where the middle of the handle is being held, in CSS pixels, while it is. */
  held: null as { x: number; y: number } | null,
  x: 0,
  y: 0,
};

/** Places round the ring for it, as bearings from the side nearest the camera. The first that is in the clear is used. */
const BEARINGS = [0.6, -0.6, 2.5, -2.5, 1.57, -1.57, 0, Math.PI];
const EDGE = 30;
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function ZoneGrip() {
  const at = useRef(BEARINGS[0]!);
  const goal = useRef(BEARINGS[0]!);
  const shown = useRef(false);
  const { ray, ndc, v } = useMemo(() => ({ ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), v: new THREE.Vector3() }), []);

  useFrame(({ camera, size }, dt) => {
    const { el, held } = zoneGrip;
    if (!el) { shown.current = false; return; }
    const { star } = useUniverse.getState();
    const { insets: i, view } = useUi.getState();
    const room = runtime.room(star);
    const heading = Math.atan2(camera.position.x, camera.position.z);
    /** The part of the zone that is held, in AU. */
    const middle = () => { const { inner, outer } = zoneOf(useUniverse.getState()); return Math.sqrt(inner * outer); };

    if (held) {
      ray.setFromCamera(ndc.set((held.x / size.width) * 2 - 1, 1 - (held.y / size.height) * 2), camera);
      const { origin, direction } = ray.ray;
      const reach = -origin.y / direction.y;
      if (reach > 0 && Number.isFinite(reach)) {
        v.copy(direction).multiplyScalar(reach).add(origin);
        goal.current = at.current = turn(Math.atan2(v.x, v.z) - heading);
        const next = heatStar(star, (starWarmth(star) * sceneToAu(Math.hypot(v.x, v.z), room)) / middle());
        if (next.warmth !== starWarmth(star)) useUniverse.getState().setStar(next);
      }
    }

    const r = auToScene(middle(), room);
    const place = (bearing: number, far = r) => {
      v.set(Math.sin(heading + bearing) * far, 0, Math.cos(heading + bearing) * far).project(camera);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height, ahead: v.z < 1 };
    };
    const clear = (bearing: number, spare: number) => {
      const p = place(bearing);
      return p.ahead && p.x > i.left + spare && p.x < size.width - i.right - spare && p.y > i.top + spare && p.y < size.height - i.bottom - spare;
    };
    let fits = true;
    if (!held && !clear(goal.current, EDGE * 0.6)) {
      const better = BEARINGS.find((b) => clear(b, EDGE));
      if (better !== undefined) goal.current = better;
      fits = better !== undefined;
    }
    at.current = shown.current ? at.current + turn(goal.current - at.current) * damp(0, 1, 7, dt) : goal.current;

    const p = place(at.current);
    const out = place(at.current, r * 1.04);
    shown.current = !!held || (fits && view === 'system' && !runtime.gathered);
    zoneGrip.x = p.x;
    zoneGrip.y = p.y;
    el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    el.style.setProperty('--out', `${((Math.atan2(out.y - p.y, out.x - p.x) * 180) / Math.PI).toFixed(1)}deg`);
    el.style.opacity = shown.current ? '1' : '0';
    el.style.visibility = shown.current ? 'visible' : 'hidden';
    el.dataset.x = p.x.toFixed(0);
    el.dataset.y = p.y.toFixed(0);
  });
  return null;
}
