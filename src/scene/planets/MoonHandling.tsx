import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useMissionStep } from '../../hooks/useMissionStep';
import { ZONE_VERTEX } from '../../shaders/space';
import { BREAK_LINE_FRAGMENT } from '../../shaders/wreck';
import { eclipses } from '../../simulation/eclipse';
import { moonMotion } from '../../simulation/moons';
import { moonOrbit } from '../../simulation/planetFactory';
import { BREAK_REACH } from '../../simulation/rings';
import { runtime, type Body } from '../../simulation/runtime';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { sharedUniforms } from '../shared';

/** Below this the equator is seen too nearly edge-on to drag along. */
const SHALLOW = 0.5;
/** Outside the breaking line, with room for a moon that lags behind the finger. */
const SAFE_REACH = BREAK_REACH + 0.18;
/** Movement, in pixels, that turns a tap into a drag. */
const DRAG = 5;

/** The close-up world whose moons can be handled, if there is one. */
function handled() {
  const ui = useUi.getState();
  const { selectedId, planets } = useUniverse.getState();
  if (ui.view !== 'planet' || ui.spectacle || ui.sculpting || ui.down || ui.dialog || !selectedId) return null;
  const planet = planets.find((p) => p.id === selectedId);
  const body = runtime.bodies.get(selectedId);
  return planet && body ? { planet, body } : null;
}

/** Lets a player pick up a moon in the scene. A tap opens its settings instead. */
export function MoonHandling() {
  const { gl, camera } = useThree();
  const pointer = useRef<{ id: number; x: number; y: number; fromX: number; fromY: number; moon: number; dragging: boolean } | null>(null);
  const scratch = useMemo(
    () => ({ v: new THREE.Vector3(), e: new THREE.Euler(), q: new THREE.Quaternion(), pole: new THREE.Vector3(), view: new THREE.Vector3(), ndc: new THREE.Vector2(), ray: new THREE.Raycaster(), plane: new THREE.Plane(), centre: new THREE.Vector3() }),
    [],
  );

  useEffect(() => {
    const canvas = gl.domElement;
    const { v, e, centre, view } = scratch;
    let swallow = false;
    let hovering = false;

    const place = (b: Body, i: number) => {
      const m = moonMotion.of(b.id)[i]!;
      return v.set(m.x, m.y, m.z).applyEuler(e.set(b.lean, 0, b.roll)).multiplyScalar(b.radius).add(centre.set(b.x, 0, b.z));
    };
    /** The moon under a point on the screen, allowing for the size of a finger. */
    const moonAt = (x: number, y: number, slack: number) => {
      const now = handled();
      if (!now) return -1;
      const { planet, body } = now;
      const box = canvas.getBoundingClientRect();
      const tan = Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360);
      let best = -1;
      let nearest = Infinity;
      for (let i = 0; i < planet.moons; i++) {
        const m = moonMotion.of(planet.id)[i];
        if (!m) continue;
        const at = place(body, i);
        const away = at.distanceTo(camera.position);
        // Skip a moon the world is standing in front of.
        view.copy(at).sub(camera.position).divideScalar(away);
        const along = centre.sub(camera.position).dot(view);
        const miss = Math.sqrt(Math.max(0, centre.lengthSq() - along * along));
        if (miss < body.radius && along < away) continue;
        const px = ((m.size * body.radius) / away / tan) * box.height * 0.5;
        at.project(camera);
        const d = Math.hypot((at.x * 0.5 + 0.5) * box.width + box.left - x, (-at.y * 0.5 + 0.5) * box.height + box.top - y);
        if (d < Math.max(px * 1.2, slack) && d < nearest) {
          nearest = d;
          best = i;
        }
      }
      return best;
    };

    const down = (ev: PointerEvent) => {
      swallow = false;
      if (ev.target !== canvas || ev.button !== 0 || pointer.current) return;
      const moon = moonAt(ev.clientX, ev.clientY, ev.pointerType === 'mouse' ? 14 : 26);
      if (moon < 0) return;
      ev.stopPropagation(); // the camera must not turn with the moon
      canvas.setPointerCapture(ev.pointerId);
      pointer.current = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, fromX: ev.clientX, fromY: ev.clientY, moon, dragging: false };
    };
    const move = (ev: PointerEvent) => {
      const g = pointer.current;
      if (!g) {
        if (ev.pointerType !== 'mouse' || ev.buttons || ev.target !== canvas) return;
        const over = moonAt(ev.clientX, ev.clientY, 14) >= 0;
        if (over !== hovering) canvas.style.cursor = over ? 'grab' : '';
        hovering = over;
        return;
      }
      if (g.id !== ev.pointerId) return;
      ev.stopPropagation();
      g.x = ev.clientX;
      g.y = ev.clientY;
      if (!g.dragging && Math.hypot(g.x - g.fromX, g.y - g.fromY) > DRAG) {
        const now = handled();
        g.dragging = !!now && moonMotion.hold(now.planet.id, g.moon);
        canvas.style.cursor = 'grabbing';
      }
    };
    const up = (ev: PointerEvent) => {
      const g = pointer.current;
      if (!g || g.id !== ev.pointerId) return;
      ev.stopPropagation();
      pointer.current = null;
      swallow = true;
      hovering = false;
      canvas.style.cursor = '';
      if (g.dragging) moonMotion.release();
      else if (ev.type === 'pointerup' && handled() && !useUi.getState().photo && !eclipses.lining) useUi.getState().setMoon(g.moon);
    };
    const click = (ev: MouseEvent) => {
      if (swallow && ev.target === canvas) ev.stopPropagation();
      swallow = false;
    };
    // Ahead of the camera controls and the scene's own events.
    const opts = { capture: true };
    window.addEventListener('pointerdown', down, opts);
    window.addEventListener('pointermove', move, opts);
    window.addEventListener('pointerup', up, opts);
    window.addEventListener('pointercancel', up, opts);
    window.addEventListener('click', click, opts);
    return () => {
      window.removeEventListener('pointerdown', down, opts);
      window.removeEventListener('pointermove', move, opts);
      window.removeEventListener('pointerup', up, opts);
      window.removeEventListener('pointercancel', up, opts);
      window.removeEventListener('click', click, opts);
    };
  }, [gl, camera, scratch]);

  // Every frame, not every move: the world keeps travelling under a still finger.
  useFrame(() => {
    // Nothing should break while nobody is looking.
    const { pulling } = moonMotion;
    if (pulling && handled()?.planet.id !== pulling.planetId) moonMotion.release();
    const falling = moonMotion.pulling?.held === false ? moonMotion.pulling.index : null;
    if (falling !== useUi.getState().falling) useUi.getState().setFalling(falling);

    const g = pointer.current;
    const b = g?.dragging && moonMotion.pulling?.held ? runtime.bodies.get(moonMotion.pulling.planetId) : undefined;
    const planet = handled()?.planet;
    if (!g || !b || !planet) return;
    const { v, e, q, pole, view, ndc, ray, plane, centre } = scratch;
    const box = gl.domElement.getBoundingClientRect();
    centre.set(b.x, 0, b.z);
    q.setFromEuler(e.set(b.lean, 0, b.roll));
    pole.set(0, 1, 0).applyQuaternion(q);
    view.copy(camera.position).sub(centre).normalize();
    if (pole.dot(view) < 0) pole.negate();
    // Drag along the equator, turned towards the camera when it is too shallow to follow.
    const facing = pole.dot(view);
    if (facing < SHALLOW) {
      pole.addScaledVector(view, -facing).normalize().multiplyScalar(Math.sqrt(1 - SHALLOW * SHALLOW)).addScaledVector(view, SHALLOW);
    }
    ndc.set(((g.x - box.left) / box.width) * 2 - 1, -((g.y - box.top) / box.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (!ray.ray.intersectPlane(plane.setFromNormalAndCoplanarPoint(pole, centre), v)) return;
    // Nobody lining moons up for their shadows means to break one.
    v.sub(centre).divideScalar(b.radius).clampLength(eclipses.lining === b.id ? Math.max(SAFE_REACH, moonOrbit(planet, g.moon) * 0.86) : 0, 5);
    moonMotion.moveTo(v.applyQuaternion(q.invert()));
  }, -1);

  return <BreakLine />;
}

const lineGeometry = new THREE.RingGeometry(1.0, BREAK_REACH + 0.25, 160, 1);

/** Shows where a moon will break, while one is picked, held or falling. */
function BreakLine() {
  const mesh = useRef<THREE.Mesh>(null);
  const { highlight } = useMissionStep();
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: ZONE_VERTEX, fragmentShader: BREAK_LINE_FRAGMENT,
        uniforms: { uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect, uLine: { value: BREAK_REACH }, uOpacity: { value: 0 }, uStrain: { value: 0 } },
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => {
    if (!mesh.current) return;
    const now = handled();
    const u = material.uniforms;
    const { moon } = useUi.getState();
    const { pulling } = moonMotion;
    const picked = !!now && moon !== null && moon < now.planet.moons;
    const { photo } = useUi.getState();
    const goal = photo || eclipses.lining ? 0 : now && pulling ? 1 : picked ? (highlight === 'moons' ? 0.7 : 0.4) : 0;
    u.uOpacity!.value = damp(u.uOpacity!.value, goal, goal ? 5 : 9, dt);
    u.uStrain!.value = damp(u.uStrain!.value, pulling ? Math.min(1, moonMotion.of(pulling.planetId)[pulling.index]?.strain ?? 0) : 0, 10, dt);
    mesh.current.visible = u.uOpacity!.value > 0.01;
    if (!now) return;
    const { body: b } = now;
    mesh.current.position.set(b.x, 0, b.z);
    mesh.current.rotation.set(b.lean, 0, b.roll);
    mesh.current.rotateX(-Math.PI / 2);
    mesh.current.scale.setScalar(b.radius);
  });
  return <mesh ref={mesh} geometry={lineGeometry} material={material} renderOrder={2} raycast={() => null} />;
}
