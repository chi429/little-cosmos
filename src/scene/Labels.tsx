import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { ringScale } from '../simulation/planetFactory';
import { useUniverse } from '../store/universeStore';
import { STAR_RADIUS } from './shared';
import { runtime } from '../simulation/runtime';

/** Label elements live in the page; the scene only moves them. */
export const labelElements = new Map<string, HTMLElement>();

export function LabelProjector() {
  const v = useMemo(() => new THREE.Vector3(), []);
  const star = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const { planets } = useUniverse.getState();
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
    const starPx = (STAR_RADIUS / camera.position.length() / tan) * size.height * 0.5;
    star.set(0, 0, 0).project(camera);
    const sx = (star.x * 0.5 + 0.5) * size.width;
    const sy = (-star.y * 0.5 + 0.5) * size.height;
    for (const [id, el] of labelElements) {
      const b = runtime.bodies.get(id);
      if (!b) continue;
      v.set(b.x, 0, b.z);
      const dist = camera.position.distanceTo(v);
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width;
      const y = (-v.y * 0.5 + 0.5) * size.height;
      const p = planets.find((x) => x.id === id);
      const reach = p?.rings ? 1.7 * ringScale(p) : 1;
      const px = ((b.radius * reach) / dist / tan) * size.height * 0.5;
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + px + 10).toFixed(1)}px, 0) translateX(-50%)`;
      // Names are unreadable against the star, so they step aside.
      const clear = star.z > 1 || Math.hypot(x - sx, y + px + 18 - sy) > starPx * 1.7;
      el.style.opacity = v.z < 1 && px < Math.min(size.width, size.height) * 0.11 && clear ? '1' : '0';
      // Lets tests and assistive tools find the world itself.
      el.dataset.x = x.toFixed(0);
      el.dataset.y = y.toFixed(0);
    }
  });
  return null;
}
