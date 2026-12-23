import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { ringScale } from '../simulation/planetFactory';
import { STAR_ID, standAt, type Lineup } from '../simulation/sizes';
import { useUniverse } from '../store/universeStore';
import { runtime } from '../simulation/runtime';
import { lerp } from '../utils/math';

/** Label elements live in the page; the scene only moves them. */
export const labelElements = new Map<string, HTMLElement>();

export function LabelProjector() {
  const v = useMemo(() => new THREE.Vector3(), []);
  const star = useMemo(() => new THREE.Vector3(), []);
  /** Beside the star's edge if it towers over the line-up, otherwise underneath like any other. */
  const placeStar = (el: HTMLElement, line: Lineup, camera: THREE.Camera, size: { width: number; height: number }, tan: number) => {
    const { plan } = line;
    const spot = plan?.spots.get(STAR_ID);
    const edge = plan?.towering;
    if (!plan || (!spot && !edge)) return;
    const high = plan.reach.y;
    const at = spot ?? { x: edge!.x + Math.sqrt(Math.max(0, edge!.radius ** 2 - high ** 2)), y: high };
    v.copy(standAt(line, at) as THREE.Vector3);
    const px = spot ? (spot.tall / camera.position.distanceTo(v) / tan) * size.height * 0.5 + 16 : 0;
    v.project(camera);
    // The edge may curve off the screen up here, but its name stays on.
    const x = Math.max((v.x * 0.5 + 0.5) * size.width, 0) + (edge ? 14 : 0);
    const y = (-v.y * 0.5 + 0.5) * size.height + px;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translateX(${edge ? '0' : '-50%'})`;
    el.style.textAlign = edge ? 'left' : 'center';
    el.style.opacity = runtime.lined > 0.82 ? '1' : '0';
  };
  useFrame(({ camera, size }) => {
    const { planets } = useUniverse.getState();
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
    const starPx = (runtime.starRadius / camera.position.length() / tan) * size.height * 0.5;
    star.set(0, 0, 0).project(camera);
    const sx = (star.x * 0.5 + 0.5) * size.width;
    const sy = (-star.y * 0.5 + 0.5) * size.height;
    const line = runtime.gathered > 0 ? runtime.lineup : null;
    for (const [id, el] of labelElements) {
      if (id === STAR_ID) {
        if (line) placeStar(el, line, camera, size, tan);
        continue;
      }
      const b = runtime.bodies.get(id);
      if (!b) continue;
      v.set(b.x, b.y, b.z);
      const dist = camera.position.distanceTo(v);
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const p = planets.find((x) => x.id === id);
      const reach = p?.rings ? 1.7 * ringScale(p) : 1;
      const tall = line?.plan?.spots.get(id)?.tall;
      const px = ((tall ?? b.radius * reach) / dist / tan) * size.height * 0.5;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + px + (line ? 16 : 10)).toFixed(1)}px, 0) translateX(-50%)`;
      // Names are unreadable against the star, so they step aside.
      const clear = star.z > 1 || Math.hypot(x - sx, y + px + 18 - sy) > starPx * lerp(1.7, 1.08, runtime.real);
      el.style.opacity = line ? (runtime.lined > 0.82 ? '1' : '0') : v.z < 1 && px < Math.min(size.width, size.height) * 0.11 && clear ? '1' : '0';
      // Lets tests and assistive tools find the world itself.
      el.dataset.x = x.toFixed(0);
      el.dataset.y = y.toFixed(0);
    }
  });
  return null;
}
