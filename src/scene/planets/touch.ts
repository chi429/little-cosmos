import * as THREE from 'three';
import type { Body } from '../../simulation/runtime';

const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const from = new THREE.Vector3();
const along = new THREE.Vector3();
const lean = new THREE.Quaternion();
const angles = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);

/** Takes a direction in the scene into a world's own space, leaning as it leans but not turning with it. */
export function intoWorld(b: Body, v: THREE.Vector3) {
  return v.applyQuaternion(lean.setFromEuler(angles.set(b.lean, 0, b.roll)).invert());
}
/** From there into the space of the land itself, which goes round. */
export const ontoLand = (b: Body, v: THREE.Vector3) => v.applyAxisAngle(UP, -b.spin);

/**
 * Finds the place on a world under a point on the screen, as a direction from its
 * centre before its spin. Returns null when the point misses the world.
 */
export function placeUnder(b: Body, flattening: number, x: number, y: number, camera: THREE.Camera, canvas: HTMLElement, out: THREE.Vector3) {
  const box = canvas.getBoundingClientRect();
  ndc.set(((x - box.left) / box.width) * 2 - 1, -((y - box.top) / box.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  // In the world's own space, even a flattened one is a ball of size 1.
  const flat = 1 - flattening;
  intoWorld(b, from.copy(ray.ray.origin).sub(out.set(b.x, b.y, b.z)).divideScalar(b.radius));
  intoWorld(b, along.copy(ray.ray.direction));
  from.y /= flat;
  along.y /= flat;
  const a = along.dot(along);
  const half = from.dot(along);
  const inside = half * half - a * (from.dot(from) - 1);
  if (inside < 0) return null;
  return out.copy(from).addScaledVector(along, (-half - Math.sqrt(inside)) / a).normalize();
}
