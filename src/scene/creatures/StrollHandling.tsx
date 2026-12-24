import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { callOf, goUp, hushed, meet, placeEgg, reunion, singBack } from '../../app/wildlife';
import { putBack, ringStone } from '../../app/stones';
import { sound } from '../../audio/engine';
import { hatching } from '../../simulation/hatching';
import { herds } from '../../simulation/herds';
import { isGiant } from '../../simulation/planetFactory';
import { falling } from '../../simulation/falling';
import { rising } from '../../simulation/rising';
import { runtime } from '../../simulation/runtime';
import { stones } from '../../simulation/stones';
import { stroll } from '../../simulation/stroll';
import { animalsOut } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { ontoLand, placeUnder } from '../planets/touch';
import { animalAt, stoneAt } from './finding';

/** How far a finger can stray and still have only tapped, in pixels. */
const TAP = 9;
const KEYS: Record<string, readonly [ahead: number, round: number]> = { ArrowUp: [1, 0], ArrowDown: [-1, 0], ArrowLeft: [0, 1], ArrowRight: [0, -1] };
/** Seconds between calls from somebody who only wanted to say so, at the least and the most. */
const CHATTER = [5, 12] as const;
/** The same for a song from so far down in the clouds that nobody could say where it is coming from. */
const FAR_OFF = [13, 20] as const;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Out for a walk, and nothing else has the player's attention. */
const walking = () => {
  const ui = useUi.getState();
  return ui.down && !ui.spectacle && !ui.dialog && !!stroll.planetId;
};

/** The part of the picture that the interface leaves free, with a little room round the edge. */
const freeFrame = (camera: THREE.PerspectiveCamera, width: number, height: number) => {
  const { top, right, bottom, left } = useUi.getState().insets;
  const slope = (Math.tan((camera.fov * Math.PI) / 360) * 0.92) / height;
  return { high: slope * Math.max(80, height - top - bottom), wide: slope * Math.max(80, width - left - right), tall: width < height };
};

/** Down on a world: a drag walks and looks round, a pinch goes higher, and a tap says hello. */
export function StrollHandling() {
  const { gl, camera } = useThree();
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  /** How far fingers have moved since the last frame, as shares of the screen's height. */
  const moved = useRef({ x: 0, y: 0 });
  const keys = useRef(new Set<string>());
  const chatter = useRef(3);

  useEffect(() => {
    const canvas = gl.domElement;
    const held = fingers.current;
    let tap: { x: number; y: number; slack: number } | null = null;
    let swallow = false;
    const gap = () => { const [a, b] = [...held.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
    const down = (e: PointerEvent) => {
      swallow = false;
      if (!useUi.getState().down || e.target !== canvas || e.button !== 0) return;
      e.stopPropagation();
      if (!walking()) return;
      held.set(e.pointerId, { x: e.clientX, y: e.clientY });
      tap = held.size === 1 ? { x: e.clientX, y: e.clientY, slack: e.pointerType === 'mouse' ? 16 : 28 } : null;
      canvas.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      const f = held.get(e.pointerId);
      if (!f) {
        if (e.pointerType === 'mouse' && !e.buttons && e.target === canvas && walking()) {
          const { basket, held: inHand } = useUi.getState();
          const eye = camera as THREE.PerspectiveCamera;
          canvas.style.cursor = !inHand && (basket || hushed(stroll.planetId) || animalAt(e.clientX, e.clientY, 16, eye, canvas) || stoneAt(e.clientX, e.clientY, 16, eye, canvas)) ? 'pointer' : 'grab';
        }
        return;
      }
      e.stopPropagation();
      const before = gap();
      if (held.size === 1 && !(tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < TAP)) {
        if (tap) { f.x = e.clientX; f.y = e.clientY; } // no jump as it stops being a tap
        tap = null;
        moved.current.x += (e.clientX - f.x) / canvas.clientHeight;
        moved.current.y += (e.clientY - f.y) / canvas.clientHeight;
        canvas.style.cursor = 'grabbing';
      }
      if (!tap || held.size > 1) held.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (held.size > 1 && before && !useUi.getState().held) stroll.zoom(Math.log(before / Math.max(1, gap())) * 0.6);
    };
    const up = (e: PointerEvent) => {
      if (!held.delete(e.pointerId)) return;
      e.stopPropagation();
      swallow = true;
      canvas.style.cursor = '';
      const t = tap;
      tap = null;
      if (!t || e.type !== 'pointerup' || !walking()) return;
      touch(e.clientX, e.clientY, t.slack);
    };
    /** Whoever is there says hello. Bare ground is somewhere to go, or somewhere to put an egg. */
    const touch = (x: number, y: number, slack: number) => {
      const { photo, basket, held: inHand } = useUi.getState();
      // With something in the hand, that is all there is.
      if (inHand) return ringStone();
      const b = runtime.bodies.get(stroll.planetId!);
      const planet = useUniverse.getState().planets.find((p) => p.id === stroll.planetId);
      if (!b || !planet) return;
      const under = placeUnder(b, planet.flattening, x, y, camera, canvas, new THREE.Vector3());
      const at = under && ontoLand(b, under);
      // Down here an egg goes where it was tapped, or it would end up somewhere out of sight.
      if (basket) return void (at && placeEgg(planet, basket, at, 0.03));
      // Nobody can be seen down there yet, but they can be sung to.
      if (hushed(planet.id)) { if (!photo && !singBack(planet.id) && at) stroll.go(at); return; }
      const a = animalAt(x, y, slack, camera as THREE.PerspectiveCamera, canvas);
      if (a) return meet(a);
      const s = photo ? null : stoneAt(x, y, slack, camera as THREE.PerspectiveCamera, canvas);
      if (s) return ringStone(s);
      if (at && !photo) stroll.go(at);
    };
    const click = (e: MouseEvent) => {
      if ((swallow || useUi.getState().down) && e.target === canvas) e.stopPropagation();
      swallow = false;
    };
    const wheel = (e: WheelEvent) => {
      if (!walking() || e.target !== canvas) return;
      e.preventDefault();
      e.stopPropagation();
      if (!useUi.getState().held) stroll.zoom(THREE.MathUtils.clamp(e.deltaY * (e.ctrlKey ? 0.006 : 0.0011), -0.2, 0.2));
    };
    const press = (e: KeyboardEvent) => {
      if (!useUi.getState().down || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const { photo, spectacle, dialog, basket, held: inHand } = useUi.getState();
      // The first button has the focus on arriving, which other shortcuts leave alone.
      if ((e.key === 'Escape' || (e.key === 'g' && (e.target as HTMLElement).closest('button'))) && !photo && !spectacle && !dialog) { if (inHand) putBack(); else if (basket) useUi.getState().setBasket(null); else goUp(); return; }
      if (!walking() || (e.target as HTMLElement).closest('input, select, textarea, [role="slider"], [role="radio"]')) return;
      if (KEYS[e.key]) { e.preventDefault(); keys.current.add(e.key); }
      else if (e.key === '+' || e.key === '=') stroll.zoom(-0.12);
      else if (e.key === '-') stroll.zoom(0.12);
    };
    const release = (e: KeyboardEvent) => { keys.current.delete(e.key); };
    const forget = () => { keys.current.clear(); };
    const opts = { capture: true };
    window.addEventListener('pointerdown', down, opts);
    window.addEventListener('pointermove', move, opts);
    window.addEventListener('pointerup', up, opts);
    window.addEventListener('pointercancel', up, opts);
    window.addEventListener('click', click, opts);
    window.addEventListener('wheel', wheel, { capture: true, passive: false });
    window.addEventListener('keydown', press);
    window.addEventListener('keyup', release);
    window.addEventListener('blur', forget);
    return () => {
      window.removeEventListener('pointerdown', down, opts);
      window.removeEventListener('pointermove', move, opts);
      window.removeEventListener('pointerup', up, opts);
      window.removeEventListener('pointercancel', up, opts);
      window.removeEventListener('click', click, opts);
      window.removeEventListener('wheel', wheel, opts);
      window.removeEventListener('keydown', press);
      window.removeEventListener('keyup', release);
      window.removeEventListener('blur', forget);
    };
  }, [gl, camera]);

  useFrame(({ size }, raw) => {
    const dt = Math.min(raw, 0.05);
    const b = stroll.planetId ? runtime.bodies.get(stroll.planetId) : undefined;
    if (!b || !useUi.getState().down) { fingers.current.clear(); keys.current.clear(); return; }
    if (hatching.current || rising.current || falling.current) { stroll.wheel = null; moved.current.x = moved.current.y = 0; return; }
    const spin = stroll.turnSky(dt);
    if (spin !== null) { b.spin = spin; b.swing = 0; }
    stroll.held = fingers.current.size > 0;
    const { x, y } = moved.current;
    const inHand = !!useUi.getState().held;
    if (stroll.held) { if (inHand) stones.spin(x, y, dt); else stroll.drag(x, y, dt); }
    moved.current.x = moved.current.y = 0;
    let ahead = 0;
    let round = 0;
    for (const k of keys.current) { ahead += KEYS[k]![0]; round += KEYS[k]![1]; }
    if (inHand) { if (ahead || round) stones.spin(-round * dt * 0.4, -ahead * dt * 0.4, dt); }
    else if (walking()) stroll.steer(ahead, round);
    const company = reunion();
    if (company) herds.keepStill(company);
    stroll.behold(company, freeFrame(camera as THREE.PerspectiveCamera, size.width, size.height));
    stroll.advance(dt, calm());

    // Every so often somebody nearby has something to say, to nobody in particular.
    chatter.current -= dt;
    if (chatter.current > 0 || !walking() || inHand) return;
    chatter.current = THREE.MathUtils.randFloat(...CHATTER);
    const planet = useUniverse.getState().planets.find((p) => p.id === b.id);
    if (!animalsOut(planet)) return;
    if (!herds.families.length && isGiant(planet!.type)) {
      chatter.current = THREE.MathUtils.randFloat(...FAR_OFF);
      sound.song(0, 0.03, THREE.MathUtils.randFloatSpread(1.2));
    }
    const awake = herds.animals.filter((a) => a.asleep === 0 && a.kind !== 'skywhale'); // who sing when they want to
    const a = awake[Math.floor(Math.random() * awake.length)];
    if (a) callOf(a, 0.5);
  }, -2.7);

  return null;
}
