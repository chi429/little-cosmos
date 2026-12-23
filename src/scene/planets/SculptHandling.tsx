import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { sound } from '../../audio/engine';
import { runtime } from '../../simulation/runtime';
import { BRUSHES, MAX_POINTS, begin, carryOn, isLong, pointsIn, sculpting } from '../../simulation/sculpt';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import type { Stroke } from '../../types/planet';
import { intoWorld, ontoLand, placeUnder } from './touch';

/** A second finger this soon after the first means to turn the view, not to draw. */
const PINCH_MS = 280;

/** The world being shaped, if one is. */
function shaped() {
  const { sculpting: on, view, tool, brush } = useUi.getState();
  const { selectedId, planets } = useUniverse.getState();
  if (!on || view !== 'planet' || !selectedId) return null;
  const planet = planets.find((p) => p.id === selectedId);
  const body = runtime.bodies.get(selectedId);
  return planet && body ? { planet, body, tool, size: BRUSHES[brush]!.size } : null;
}
type Shaped = NonNullable<ReturnType<typeof shaped>>;

const strokesOf = ({ planet }: Shaped) => planet.land.shaped ?? [];
const keep = ({ planet }: Shaped, strokes: readonly Stroke[]) =>
  useUniverse.getState().updatePlanet(planet.id, { land: { ...planet.land, shaped: strokes } });

/** One finger on a world shapes its land. On the sky, or with two fingers, it turns the view as usual. */
export function SculptHandling() {
  const { gl, camera } = useThree();
  const finger = useRef<{ id: number; x: number; y: number; type: string; since: number; before: readonly Stroke[]; stroke: Stroke | null; lifted: boolean } | null>(null);
  const hover = useRef<{ x: number; y: number } | null>(null);
  const scratch = useMemo(() => ({ v: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(), back: new THREE.Vector3() }), []);

  useEffect(() => {
    const canvas = gl.domElement;
    const { v } = scratch;
    const down = new Set<number>();
    const over = (now: Shaped, x: number, y: number) => placeUnder(now.body, now.planet.flattening, x, y, camera, canvas, v) !== null;
    const letGo = () => {
      finger.current = null;
      sculpting.drawing = false;
    };

    const onDown = (e: PointerEvent) => {
      const now = shaped();
      if (!now || !e.isTrusted || e.target !== canvas) return;
      const first = down.size === 0;
      down.add(e.pointerId);
      const f = finger.current;
      if (f && e.pointerType === 'touch') {
        // Two fingers turn and zoom, so whatever the first one had begun to draw is taken back.
        if (performance.now() - f.since < PINCH_MS) keep(now, f.before);
        letGo();
        // The camera controls never saw the first finger. Tell them about it, then let them have the second.
        canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: f.id, pointerType: f.type, clientX: f.x, clientY: f.y, bubbles: true, button: 0, buttons: 1 }));
        return;
      }
      if (!first || e.button !== 0 || !over(now, e.clientX, e.clientY)) return;
      e.stopPropagation(); // the camera must not turn too
      canvas.setPointerCapture(e.pointerId);
      finger.current = { id: e.pointerId, x: e.clientX, y: e.clientY, type: e.pointerType, since: performance.now(), before: strokesOf(now), stroke: null, lifted: false };
      sculpting.drawing = true;
    };
    const onMove = (e: PointerEvent) => {
      const f = finger.current;
      if (f?.id === e.pointerId) {
        e.stopPropagation();
        f.x = e.clientX;
        f.y = e.clientY;
      }
      const now = e.pointerType === 'mouse' && shaped();
      hover.current = now && e.target === canvas && !e.buttons ? { x: e.clientX, y: e.clientY } : null;
      if (now && e.target === canvas) canvas.style.cursor = f || over(now, e.clientX, e.clientY) ? 'crosshair' : 'grab';
    };
    const onUp = (e: PointerEvent) => {
      down.delete(e.pointerId);
      if (finger.current?.id !== e.pointerId) return;
      e.stopPropagation();
      // A quick tap can be over before a frame has been drawn, and must still leave its mark.
      if (e.type === 'pointerup' && !finger.current.stroke) finger.current.lifted = true;
      else letGo();
    };
    // Nothing else in the view can be picked while land is being shaped.
    const onClick = (e: MouseEvent) => { if (shaped() && e.target === canvas) e.stopPropagation(); };
    // Ahead of the camera controls and the scene's own events.
    const opts = { capture: true };
    window.addEventListener('pointerdown', onDown, opts);
    window.addEventListener('pointermove', onMove, opts);
    window.addEventListener('pointerup', onUp, opts);
    window.addEventListener('pointercancel', onUp, opts);
    window.addEventListener('click', onClick, opts);
    const off = useUi.subscribe((s, p) => {
      if (s.sculpting || !p.sculpting) return;
      letGo();
      down.clear();
      hover.current = null;
      canvas.style.cursor = '';
    });
    return () => {
      window.removeEventListener('pointerdown', onDown, opts);
      window.removeEventListener('pointermove', onMove, opts);
      window.removeEventListener('pointerup', onUp, opts);
      window.removeEventListener('pointercancel', onUp, opts);
      window.removeEventListener('click', onClick, opts);
      off();
    };
  }, [gl, camera, scratch]);

  // Every frame, not every move: the world may still be growing or turning under a still finger.
  useFrame(() => {
    const now = shaped();
    sculpting.over = null;
    if (!now) return;
    const { v, right, up, back } = scratch;
    // Shines over the player's left shoulder, wherever they stand, so there is no dark side to work on.
    camera.matrixWorld.extractBasis(right, up, back);
    sculpting.lamp = v.copy(back).addScaledVector(right, -0.6).addScaledVector(up, 0.5).normalize().clone();
    sculpting.reach = now.size;

    const place = (at: THREE.Vector3) => {
      const strokes = strokesOf(now);
      const room = MAX_POINTS - pointsIn(strokes);
      if (room < 1) return null;
      const stroke = begin(now.tool, now.size, at);
      keep(now, [...strokes, stroke]);
      sound.sculpt(now.tool);
      return stroke;
    };

    if (sculpting.wanted) {
      sculpting.wanted = false;
      place(ontoLand(now.body, intoWorld(now.body, v.copy(camera.position).sub(back.set(now.body.x, now.body.y, now.body.z)).normalize())));
    }

    const f = finger.current;
    const at = f ?? hover.current;
    const spot = at && placeUnder(now.body, now.planet.flattening, at.x, at.y, camera, gl.domElement, v);
    if (spot) sculpting.over = ontoLand(now.body, spot).clone();
    if (!f) return;
    if (f.lifted) {
      if (spot && !f.stroke) place(spot);
      finger.current = null;
      sculpting.drawing = false;
      return;
    }
    // Off the edge of the world, the stroke is over; coming back starts another.
    if (!spot) { f.stroke = null; return; }
    if (!f.stroke) {
      f.stroke = place(spot);
      if (f.stroke) navigator.vibrate?.(8);
      return;
    }
    const strokes = strokesOf(now);
    // Undone while it was still being drawn. The finger has to be lifted before it draws again.
    if (strokes.at(-1) !== f.stroke) {
      finger.current = null;
      sculpting.drawing = false;
      return;
    }
    const next = carryOn(f.stroke, spot, MAX_POINTS - pointsIn(strokes));
    if (next !== f.stroke) {
      keep(now, [...strokes.slice(0, -1), next]);
      f.stroke = next;
      sound.sculpt(now.tool);
    } else if (isLong(f.stroke) && carryOn({ ...f.stroke, path: f.stroke.path.slice(-3) }, spot).path.length > 3) f.stroke = place(spot);
  }, -1);

  return null;
}
