import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { ringScale } from '../simulation/planetFactory';
import { STAR_ID, standAt, type Lineup } from '../simulation/sizes';
import { useUniverse } from '../store/universeStore';
import { moonMotion } from '../simulation/moons';
import { runtime, type Body } from '../simulation/runtime';
import { useUi } from '../store/uiStore';
import { lerp } from '../utils/math';

/** Label elements live in the page; the scene only moves them. */
export const labelElements = new Map<string, HTMLElement>();
/** The same for the moons of the world being visited, by their place in line. */
export const moonLabels = new Map<number, HTMLElement>();

/** Whether a world is in the way of something, seen from the camera. */
const hidden = (camera: THREE.Vector3, at: THREE.Vector3, b: Pick<Body, 'x' | 'y' | 'z' | 'radius'>) => {
  const d = [at.x - camera.x, at.y - camera.y, at.z - camera.z] as const;
  const c = [b.x - camera.x, b.y - camera.y, b.z - camera.z] as const;
  const t = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2);
  return t > 0 && t < 1 && Math.hypot(d[0] * t - c[0], d[1] * t - c[1], d[2] * t - c[2]) < b.radius * 1.02;
};

export function LabelProjector() {
  const v = useMemo(() => new THREE.Vector3(), []);
  /** Where each star is on screen, and how large. */
  const glare = useMemo(() => runtime.suns.map(() => ({ at: new THREE.Vector3(), x: 0, y: 0, px: 0 })), []);
  const tilt = useMemo(() => new THREE.Euler(), []);
  /** Just under each named moon of the world being visited, unless that world is in front of it. */
  const placeMoons = (camera: THREE.Camera, size: { width: number; height: number }, tan: number) => {
    const { selectedId } = useUniverse.getState();
    const b = selectedId && useUi.getState().view === 'planet' && !runtime.gathered ? runtime.bodies.get(selectedId) : undefined;
    const moons = selectedId ? moonMotion.of(selectedId) : [];
    for (const [i, el] of moonLabels) {
      const m = moons[i];
      if (!b || !m) { el.style.opacity = '0'; continue; }
      v.set(m.x, m.y, m.z).multiplyScalar(b.radius).applyEuler(tilt.set(b.lean, 0, b.roll));
      v.set(v.x + b.x, v.y + b.y, v.z + b.z);
      const px = ((b.radius * m.size) / camera.position.distanceTo(v) / tan) * size.height * 0.5;
      const behind = hidden(camera.position, v, b);
      v.project(camera);
      el.style.transform = `translate3d(${((v.x * 0.5 + 0.5) * size.width).toFixed(1)}px, ${((-v.y * 0.5 + 0.5) * size.height + px + 6).toFixed(1)}px, 0) translateX(-50%)`;
      el.style.opacity = !behind && v.z < 1 ? '1' : '0';
    }
  };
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
  /** Names on show, from the last frame, so that two that meet don't take turns. */
  const showing = useMemo(() => new Set<string>(), []);
  /** Where many worlds are close together, only the names there is room for. The chosen world comes first, and then those already up. */
  const makeRoom = (names: { id: string; el: HTMLElement; x: number; y: number; wide: number; radius: number }[], selectedId: string | null) => {
    const rank = (n: (typeof names)[number]) => (n.id === selectedId ? 1e6 : 0) + (showing.has(n.id) ? 1e3 : 0) + n.radius;
    names.sort((a, b) => rank(b) - rank(a));
    const kept: typeof names = [];
    for (const n of names) {
      const fits = !kept.some((k) => Math.abs(k.x - n.x) < (k.wide + n.wide) / 2 && Math.abs(k.y - n.y) < 17);
      if (fits) { kept.push(n); showing.add(n.id); } else showing.delete(n.id);
      n.el.style.opacity = fits ? '1' : '0';
    }
  };
  useFrame(({ camera, size }) => {
    const { planets, selectedId } = useUniverse.getState();
    const names: Parameters<typeof makeRoom>[0] = [];
    const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
    glare.forEach((g, i) => {
      const s = runtime.suns[i]!;
      g.at.set(s.x, 0, s.z);
      g.px = (s.radius / camera.position.distanceTo(g.at) / tan) * size.height * 0.5;
      g.at.project(camera);
      g.x = (g.at.x * 0.5 + 0.5) * size.width;
      g.y = (-g.at.y * 0.5 + 0.5) * size.height;
    });
    // Worlds can be anywhere, so their names keep out of the bar along the top.
    const bar = Math.min(useUi.getState().insets.top, 70) - 14;
    const line = runtime.gathered > 0 ? runtime.lineup : null;
    placeMoons(camera, size, tan);
    // From down on a world, others rise and set.
    const ground = useUi.getState().down && selectedId ? runtime.bodies.get(selectedId) : undefined;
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
      // Names are unreadable against the star, so they step aside, and worlds lost in its light go without.
      const clear = y + px + 10 > bar && y + px + 28 < size.height && glare.every((g, i) => !runtime.suns[i]!.radius || g.at.z > 1
        || (Math.hypot(x - g.x, y + px + 18 - g.y) > g.px * lerp(1.7, 1.08, runtime.real) && (id === selectedId || Math.hypot(x - g.x, y - g.y) > 9)));
      if (line) el.style.opacity = runtime.lined > 0.82 ? '1' : '0';
      else if (v.z < 1 && px < Math.min(size.width, size.height) * 0.11 && clear) names.push({ id, el, x, y: y + px, wide: (p?.name.length ?? 0) * 7 + 6, radius: b.size });
      else { el.style.opacity = '0'; showing.delete(id); }
      // Lets tests and assistive tools find the world itself.
      el.dataset.x = x.toFixed(0);
      el.dataset.y = y.toFixed(0);
    }
    makeRoom(ground ? names.filter(({ id, el }) => {
      const b = runtime.bodies.get(id)!;
      const set = hidden(camera.position, v.set(b.x, b.y, b.z), ground);
      if (set) { el.style.opacity = '0'; showing.delete(id); }
      return !set;
    }) : names, selectedId);
  });
  return null;
}
