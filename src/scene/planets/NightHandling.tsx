import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { drewOnSea, placeLanterns, showFirstLights } from '../../app/actions';
import { sound } from '../../audio/engine';
import { firstLights } from '../../simulation/firstLights';
import { grounds } from '../../simulation/ground';
import { moonMotion } from '../../simulation/moons';
import { runtime } from '../../simulation/runtime';
import { seaGlow } from '../../simulation/seaGlow';
import { FIRST_LIGHT } from '../../simulation/terraforming';
import { wrecks } from '../../simulation/wreck';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { intoWorld, ontoLand, placeUnder } from './touch';

/** Seconds a world has to be watched, with nothing else going on, before a moment it saved up plays. */
const SETTLE = 0.9;

/** The living world being looked at up close, if nothing else has the player's attention. */
function watched() {
  const ui = useUi.getState();
  const { selectedId, planets } = useUniverse.getState();
  if (ui.view !== 'planet' || ui.spectacle || ui.photo || ui.sculpting || ui.dialog || !selectedId) return null;
  const planet = planets.find((p) => p.id === selectedId);
  const body = runtime.bodies.get(selectedId);
  return planet && body && planet.life > 0 ? { planet, body } : null;
}

/** Plays the first lights, and lets a player draw on the glowing night sea. Dragging still turns the view. */
export function NightHandling() {
  const { gl, camera } = useThree();
  const pointer = useRef<{ id: number; x: number; y: number; down: boolean } | null>(null);
  const settled = useRef(0);
  const coast = useRef({ checked: 0, tried: '' });
  const scratch = useMemo(
    () => ({ o: new THREE.Vector3(), sun: new THREE.Vector3() }),
    [],
  );

  // Only listens: the camera controls and the moons still get every event.
  useEffect(() => {
    const canvas = gl.domElement;
    const at = (e: PointerEvent, down: boolean) => { pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, down }; };
    const down = (e: PointerEvent) => {
      if (e.target !== canvas || pointer.current?.down) return;
      seaGlow.lift();
      at(e, true);
    };
    const move = (e: PointerEvent) => {
      const p = pointer.current;
      if (p?.down) { if (p.id === e.pointerId) at(e, true); return; }
      // A mouse stirs the water just by passing over it.
      if (e.pointerType === 'mouse' && e.target === canvas) at(e, false);
      else pointer.current = null;
    };
    const up = (e: PointerEvent) => {
      if (pointer.current?.id !== e.pointerId) return;
      if (e.pointerType === 'mouse') pointer.current.down = false;
      else { pointer.current = null; seaGlow.lift(); }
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
    const dt = Math.min(raw, 0.05);
    // In real time even where drawing is slow, but a long stall skips nothing.
    const { lit, over } = firstLights.advance(Math.min(raw, 0.25));
    for (const i of lit) sound.lantern(i);
    if (over && useUi.getState().spectacle) useUi.getState().setSpectacle(false);
    seaGlow.advance(dt);

    const now = watched();
    const ui = useUi.getState();
    const free = !!now && !ui.down && !pointer.current?.down && !ui.tuningOrbit && !ui.tuningTilt && ui.moon === null && !moonMotion.pulling && !wrecks.current;
    settled.current = free && firstLights.waiting.has(now.planet.id) ? settled.current + dt : 0;
    if (now && settled.current > SETTLE) return showFirstLights(now.planet.id);

    // A world from a saved game was lit long ago, and needs its lanterns back.
    if (now && now.planet.lights >= FIRST_LIGHT && !firstLights.places.has(now.planet.id) && !firstLights.waiting.has(now.planet.id)) placeLanterns(now.planet.id);
    // Lanterns that end up under a rising sea move to the new shore, if there is one.
    coast.current.checked += dt;
    if (now && coast.current.checked > 0.6) {
      coast.current.checked = 0;
      const { id, water } = now.planet;
      const ground = grounds.get(id)?.();
      const tried = `${id} ${water}`;
      if (ground && tried !== coast.current.tried && firstLights.places.get(id)?.some((at) => ground(at).above < -0.004)) {
        coast.current.tried = tried;
        placeLanterns(id);
      }
    }

    const p = pointer.current;
    if (!now || !p || moonMotion.pulling) return seaGlow.lift();
    const { o, sun } = scratch;
    const { planet, body: b } = now;
    if (!placeUnder(b, planet.flattening, p.x, p.y, camera, gl.domElement, o)) return seaGlow.lift();
    // By day the glow is far too faint to see.
    intoWorld(b, sun.set(-b.x, 0, -b.z).normalize());
    const dark = o.dot(sun) < -0.04;
    ontoLand(b, o);
    const spot = dark ? grounds.get(planet.id)?.()?.(o) : null;
    if (!spot || spot.above > 0.004 || spot.icy) return seaGlow.lift();
    const drawn = seaGlow.stir(planet.id, o);
    if (drawn) {
      sound.ripple(o.y);
      drewOnSea(planet.id, drawn);
    }
  }, -1);

  return null;
}
