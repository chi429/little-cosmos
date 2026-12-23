import * as THREE from 'three';
import { outlines, type Face } from '../../simulation/crystal';

/** Builds a gem from its faces. `aRim` runs from 0 at a face's edge to 1 in the middle, for polishing the edges. */
export function gemGeometry(faces: readonly Face[]) {
  const position: number[] = [];
  const normal: number[] = [];
  const face: number[] = [];
  const rim: number[] = [];
  outlines(faces).forEach((corners, i) => {
    const f = faces[i]!;
    const n = corners.length;
    if (n < 3) return;
    const middle = corners.reduce((a, c) => ({ x: a.x + c.x / n, y: a.y + c.y / n, z: a.z + c.z / n }), { x: 0, y: 0, z: 0 });
    corners.forEach((a, k) => {
      const b = corners[(k + 1) % n]!;
      for (const [p, r] of [[middle, 1], [a, 0], [b, 0]] as const) {
        position.push(p.x, p.y, p.z);
        normal.push(f.x, f.y, f.z);
        face.push(i);
        rim.push(r);
      }
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 1));
  g.setAttribute('aRim', new THREE.Float32BufferAttribute(rim, 1));
  return g;
}
