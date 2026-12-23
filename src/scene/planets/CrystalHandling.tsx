import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sound } from '../../audio/engine';
import { faceAt, faceStep, facesOf, ringing } from '../../simulation/crystal';
import { moonMotion } from '../../simulation/moons';
import { runtime } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';

/** The crystal being looked at up close, if nothing else has the player's attention. */
function watched() {
  const { view, spectacle, dialog } = useUi.getState();
  const { selectedId, planets } = useUniverse.getState();
  if (view !== 'planet' || spectacle || dialog || !selectedId) return null;
  const planet = planets.find((p) => p.id === selectedId);
  const body = runtime.bodies.get(selectedId);
  return planet?.type === 'crystal' && body ? { planet, body } : null;
}

/** Touch a crystal world and the face under the finger rings. Drawing a finger across it plays a tune, and still turns the view. */
export function CrystalHandling() {
  const { gl, camera } = useThree();
  /** Fingers on the scene, and the face each one last touched. */
  const fingers = useRef(new Map<number, { x: number; y: number; face: number; lifted: boolean }>());
  const scratch = useMemo(
    () => ({ ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), from: new THREE.Vector3(), way: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler() }),
    [],
  );

  // Only listens: the camera controls and the moons still get every event.
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (e.target === gl.domElement && e.button === 0) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY, face: -1, lifted: false });
    };
    const move = (e: PointerEvent) => {
      const f = fingers.current.get(e.pointerId);
      if (f) { f.x = e.clientX; f.y = e.clientY; }
    };
    // A quick tap can be over before the next frame, so a finger is only let go of there.
    const up = (e: PointerEvent) => {
      const f = fingers.current.get(e.pointerId);
      if (f) f.lifted = true;
    };
    const opts = { capture: true, passive: true };
    window.addEventListener('pointerdown', down, opts);
    window.addEventListener('pointermove', move, opts);
    window.addEventListener('pointerup', up, opts);
    window.addEventListener('pointercancel', up, opts);
    return () => {
      window.removeEventListener('pointerdown', down, opts);
      window.removeEventListener('pointermove', move, opts);
      window.removeEventListener('pointerup', up, opts);
      window.removeEventListener('pointercancel', up, opts);
    };
  }, [gl]);

  useFrame((_, raw) => {
    ringing.advance(Math.min(raw, 0.1));
    if (!fingers.current.size) return;
    const now = watched();
    if (!now || moonMotion.pulling) return fingers.current.clear();
    const { planet, body: b } = now;
    const { ray, ndc, from, way, q, e } = scratch;
    const faces = facesOf(planet.seed);
    const box = gl.domElement.getBoundingClientRect();
    q.setFromEuler(e.set(b.lean, 0, b.roll)).invert();
    for (const [id, f] of fingers.current) {
      if (f.lifted) fingers.current.delete(id);
      ndc.set(((f.x - box.left) / box.width) * 2 - 1, -((f.y - box.top) / box.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      // Into the world's own space, where its faces never move.
      from.copy(ray.ray.origin);
      from.set(from.x - b.x, from.y - b.y, from.z - b.z).divideScalar(b.radius).applyQuaternion(q);
      way.copy(ray.ray.direction).applyQuaternion(q);
      from.y /= 1 - planet.flattening;
      way.y /= 1 - planet.flattening;
      from.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -b.spin);
      way.applyAxisAngle(THREE.Object3D.DEFAULT_UP, -b.spin);
      const face = faceAt(faces, from, way);
      if (face === f.face) continue;
      f.face = face;
      if (face < 0) continue;
      ringing.strike(planet.id, face, 1);
      sound.play('crystal', faceStep(faces[face]!), 0.2, ndc.x * 0.6, true);
      navigator.vibrate?.(8);
    }
  }, -1);

  return null;
}
