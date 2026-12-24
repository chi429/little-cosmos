/** Finding animals and eggs under a finger. */
import * as THREE from 'three';
import { KINDS } from '../../simulation/creatures';
import { grounds } from '../../simulation/ground';
import type { Stone } from '../../simulation/finds';
import { herds, showing, type Animal } from '../../simulation/herds';
import { runtime, type Body } from '../../simulation/runtime';
import { stones } from '../../simulation/stones';
import { animalsOut } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { Creature } from '../../types/planet';
import type { Point } from '../../utils/sphere';
import { eggSize } from './eggs';

/** How much there is of each to aim for, in its own units. */
const REACH: Record<Creature, number> = { grazer: 1.7, whale: 1.4, flyer: 1.4, ray: 1.6, petal: 1.4, firefly: 1.2, beetle: 1, skywhale: 2 };

const UP = new THREE.Vector3(0, 1, 0);
const angles = new THREE.Euler();
const v = new THREE.Vector3();
const eye = new THREE.Vector3();
const middle = new THREE.Vector3();

/** From a world's own turning space, in its radii, to the scene. */
export const outOfWorld = (b: Body, flattening: number, p: Point, high: number, out: THREE.Vector3) => {
  out.set(p.x, p.y, p.z).multiplyScalar(high).applyAxisAngle(UP, b.spin);
  out.y *= 1 - flattening;
  return out.multiplyScalar(b.radius).applyEuler(angles.set(b.lean, 0, b.roll)).add(middle.set(b.x, b.y, b.z));
};

/** The world whose people are out, if it is there to be touched. */
export function lived() {
  const b = herds.planetId ? runtime.bodies.get(herds.planetId) : undefined;
  const planet = b && useUniverse.getState().planets.find((p) => p.id === b.id);
  const ground = b && grounds.get(b.id)?.();
  return b && planet && ground && animalsOut(planet) ? { b, planet, ground } : null;
}

/** The stone under this point on the screen, allowing for the size of a finger. */
export function stoneAt(x: number, y: number, slack: number, camera: THREE.PerspectiveCamera, canvas: HTMLElement): Stone | null {
  const b = stones.planetId ? runtime.bodies.get(stones.planetId) : undefined;
  const planet = b && useUniverse.getState().planets.find((p) => p.id === b.id);
  const ground = b && grounds.get(b.id)?.();
  if (!b || !planet || !ground) return null;
  const box = canvas.getBoundingClientRect();
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  let best: Stone | null = null;
  let least = Infinity;
  for (const s of stones.list) {
    const base = 1 + ground(s.at).lift;
    outOfWorld(b, planet.flattening, s.at, base, v);
    eye.copy(camera.position).sub(v);
    const away = eye.length();
    middle.set(b.x, b.y, b.z);
    if (eye.dot(v.clone().sub(middle)) < 0) continue; // over the horizon
    outOfWorld(b, planet.flattening, s.at, base + s.size * 0.45, v).project(camera);
    if (v.z > 1) continue;
    const px = ((s.size * 0.6 * b.radius) / away / tan) * box.height * 0.5;
    if (px < 3) continue; // nobody was aiming at that
    const gap = Math.hypot((v.x * 0.5 + 0.5) * box.width + box.left - x, (-v.y * 0.5 + 0.5) * box.height + box.top - y);
    if (gap > px + slack * 0.6) continue;
    const score = Math.max(0, gap - px * 0.8) / slack + (away / b.radius) * 0.8;
    if (score < least) { least = score; best = s; }
  }
  return best;
}

/** Whoever is under this point on the screen, allowing for the size of a finger. The one in front wins. */
export function animalAt(x: number, y: number, slack: number, camera: THREE.PerspectiveCamera, canvas: HTMLElement): Animal | null {
  const here = lived();
  if (!here) return null;
  const { b, planet, ground } = here;
  const box = canvas.getBoundingClientRect();
  const tan = Math.tan((camera.fov * Math.PI) / 360);
  let best: Animal | null = null;
  let least = Infinity;
  for (const a of herds.animals) {
    const { egg, body } = showing(a);
    if (egg + body < 0.4) continue;
    const tall = Math.max(egg * eggSize(a), body * a.size * KINDS[a.kind].size * REACH[a.kind]);
    const base = 1 + ground(a.at).lift + Math.max(0, a.up);
    // Round the back, or over the horizon.
    outOfWorld(b, planet.flattening, a.at, base, v);
    eye.copy(camera.position).sub(v);
    const away = eye.length();
    middle.set(b.x, b.y, b.z);
    if (eye.dot(v.clone().sub(middle)) < -0.05 * away * b.radius) continue;
    outOfWorld(b, planet.flattening, a.at, base + tall * 0.5, v).project(camera);
    if (v.z > 1) continue;
    const px = ((tall * 0.5 * b.radius) / away / tan) * box.height * 0.5;
    const gap = Math.hypot((v.x * 0.5 + 0.5) * box.width + box.left - x, (-v.y * 0.5 + 0.5) * box.height + box.top - y);
    // Nobody only a few pixels tall is what a finger was aiming at, unless they are an egg with its light on.
    if (gap > Math.max(px * 1.25, egg > 0.5 || px > 5 ? slack : 0)) continue;
    const score = gap / Math.max(px, slack) + away / b.radius * 0.2 - (a.young ? 0.25 : 0);
    if (score < least) { least = score; best = a; }
  }
  return best;
}
