import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { comeHome, endHatching, expectedOn, hear, layAgain, layFirstEggs, meet, openEgg, placeEgg, sunFrom, viewer } from '../../app/wildlife';
import { FIRST_FOOTPRINTS } from '../../missions/firstFootprints';
import { KINDS, belongs, layingAgain } from '../../simulation/creatures';
import { ringing } from '../../simulation/crystal';
import { eggLook } from '../../creatures/looks';
import { firstLights } from '../../simulation/firstLights';
import { grounds } from '../../simulation/ground';
import { hatching, spinAt, viewAt } from '../../simulation/hatching';
import { rising } from '../../simulation/rising';
import { HATCH_SECONDS, herds, type Animal } from '../../simulation/herds';
import { moonMotion } from '../../simulation/moons';
import { upbringing } from '../../simulation/nature';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { useMissions } from '../../store/missionStore';
import { animalsOut } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { currentWarmth, useUniverse } from '../../store/universeStore';
import type { Planet } from '../../types/planet';
import { turned } from '../../utils/sphere';
import { pixelAt } from '../lens';
import { sea } from '../planets/billows';
import { ontoLand, placeUnder } from '../planets/touch';
import { sharedUniforms } from '../shared';
import { animalAt } from './finding';
import { splashes } from './water';

/** A world smaller than this on the screen, in pixels, is too far away for anybody on it to be seen. */
const WORTH_IT = 40;
/** Seconds a world that is ready has to be watched before its eggs appear. */
const LAYING = 3.5;
/** Seconds a world that has changed has to stay as it is before anybody lays another. */
const SETTLING = 7;
/** How far a finger can stray and still have only tapped, in pixels. */
const TAP = 8;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const sparkle = (p: Planet, a: Animal, size: number) => splashes.sparks(a.at, a.heading, KINDS[a.kind].size * size, eggLook(a.kind, p.type, p.color).glow);

/** Brings the world being visited to life, and lets a player meet whoever lives on it. */
export function CreatureHandling() {
  const { gl, camera } = useThree();
  const waited = useRef({ id: '', seconds: 0 });
  /** What the chosen world was like when it was last looked at, and how long it has been like that. */
  const settled = useRef({ like: '', seconds: 0 });
  /** Where there was nowhere to lay an egg, so as not to look again until something changes. */
  const nowhere = useRef('');
  /** Sights that follow a little after what caused them. */
  const soon = useRef<{ after: number; show: () => void }[]>([]);

  // From above. Down on the ground, taps and drags are both up to StrollHandling.
  useEffect(() => {
    const canvas = gl.domElement;
    const lens = camera as THREE.PerspectiveCamera;
    let from: { x: number; y: number; slack: number } | null = null;
    const here = () => {
      const ui = useUi.getState();
      const { selectedId } = useUniverse.getState();
      return ui.view === 'planet' && !ui.down && !ui.spectacle && !ui.sculpting && !ui.photo && !ui.dialog && !moonMotion.pulling ? selectedId : null;
    };
    const down = (e: PointerEvent) => { from = e.target === canvas && e.button === 0 ? { x: e.clientX, y: e.clientY, slack: e.pointerType === 'mouse' ? 14 : 24 } : null; };
    const click = (e: MouseEvent) => {
      const f = from;
      from = null;
      const id = here();
      if (!f || !id || e.cancelBubble || e.target !== canvas || Math.hypot(e.clientX - f.x, e.clientY - f.y) > TAP) return;
      const kind = useUi.getState().basket;
      const planet = useUniverse.getState().planets.find((p) => p.id === id);
      const b = runtime.bodies.get(id);
      if (kind && planet && b) {
        const at = placeUnder(b, planet.flattening, e.clientX, e.clientY, camera, canvas, new THREE.Vector3());
        if (at) { e.stopPropagation(); placeEgg(planet, kind, ontoLand(b, at)); }
        return;
      }
      const a = herds.planetId === id ? animalAt(e.clientX, e.clientY, f.slack, lens, canvas) : null;
      if (!a) return;
      e.stopPropagation(); // the world itself was not what they meant
      meet(a);
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || e.buttons || e.target !== canvas || !here() || herds.planetId !== here()) return;
      if (useUi.getState().basket || animalAt(e.clientX, e.clientY, 14, lens, canvas)) canvas.style.cursor = 'pointer';
    };
    const opts = { capture: true };
    window.addEventListener('pointerdown', down, opts);
    window.addEventListener('click', click, opts);
    window.addEventListener('pointermove', over);
    return () => {
      window.removeEventListener('pointerdown', down, opts);
      window.removeEventListener('click', click, opts);
      window.removeEventListener('pointermove', over);
    };
  }, [gl, camera]);

  useFrame(({ size }, raw) => {
    const real = Math.min(raw, 0.25);
    const dt = Math.min(raw, 0.05);
    Object.assign(viewer, { x: camera.position.x, y: camera.position.y, z: camera.position.z });
    const { planets, selectedId, paused, mode } = useUniverse.getState();
    const ui = useUi.getState();
    const shown = (p: Planet) => !ui.hiding && animalsOut(p);
    const warmth = currentWarmth();

    // Whichever world can be seen well enough, and the chosen one first.
    const pixel = pixelAt(camera, size);
    const tall = (p: Planet) => {
      const b = runtime.bodies.get(p.id);
      if (!b || !shown(p) || !p.nests?.some((n) => belongs(n.kind, p.type))) return 0;
      // Down on one world, nobody on another is close enough to matter.
      if (ui.down && p.id !== stroll.planetId) return 0;
      const far = Math.hypot(camera.position.x - b.x, camera.position.y - b.y, camera.position.z - b.z);
      return (b.radius / far / pixel) * (p.id === selectedId ? 100 : 1);
    };
    const best = !runtime.gathered ? planets.reduce<Planet | undefined>((a, p) => (tall(p) > (a ? tall(a) : WORTH_IT) ? p : a), undefined) : undefined;
    const ground = best && grounds.get(best.id)?.();
    if (best && ground) {
      herds.visit(best, ground, warmth);
      const c = hatching.advance(real);
      if (c.cracks && hatching.current) openEgg(best.id, hatching.current.nest);
      if (c.over) endHatching();
      const there = stroll.planetId === best.id ? runtime.bodies.get(best.id) : undefined;
      const body = runtime.bodies.get(best.id);
      herds.advance(dt * (paused && !hatching.current && !rising.current ? 0.15 : 1), sharedUniforms.uTime.value, best, warmth, there ? stroll.at : null,
        there ? turned(viewer.from(there), there, 'own') : null, body ? turned(sunFrom(body), body, 'own') : null);
      for (const h of herds.happenings.splice(0)) {
        const { animal: a } = h;
        if (h.kind === 'home') { comeHome(a); continue; }
        hear(h);
        if (h.kind === 'splash' && a.kind === 'skywhale') sea.burst(a.at, KINDS.skywhale.size * a.size * (h.leaving ? 1 : 0.8));
        else if (h.kind === 'splash') splashes.water(a.at, a.heading, KINDS[a.kind].size * a.size);
        else if (h.kind === 'ring') ringing.strike(best.id, h.tile, 0.45);
        else if (h.kind === 'hatched') soon.current.push({ after: HATCH_SECONDS * 0.38, show: () => sparkle(best, a, 1) });
        else if (h.kind === 'woke' && a.young) sparkle(best, a, 1.4);
      }
    } else if (herds.planetId) {
      if (hatching.current) endHatching();
      herds.leave();
    }
    soon.current = soon.current.filter((s) => (s.after -= dt) > 0 || (s.show(), false));

    const c = hatching.current;
    const b = c && runtime.bodies.get(c.planetId);
    if (c && b) {
      b.spin = spinAt(c, calm());
      b.swing = 0;
      const { facing, reach } = viewAt(c, calm());
      stroll.arrive(c.planetId, c.place, facing, reach);
    }

    // A world that is ready for them lays its first eggs while somebody is looking.
    const chosen = planets.find((p) => p.id === selectedId);
    const { progress } = useMissions.getState();
    const busy = mode === 'discovery' && progress.status === 'active' && progress.planetId === selectedId;
    const free = !!chosen && shown(chosen) && ui.view === 'planet' && !ui.spectacle && !ui.photo && !ui.sculpting && !ui.dialog && ui.moon === null
      && !firstLights.waiting.has(chosen.id) && grounds.has(chosen.id);
    if (!free) { waited.current.seconds = settled.current.seconds = 0; return; }
    const like = JSON.stringify([chosen.id, chosen.type, chosen.land, upbringing(chosen, useUniverse.getState().star)]);
    if (settled.current.like !== like) settled.current = { like, seconds: 0 };
    settled.current.seconds += dt;
    if ((busy && progress.missionId !== FIRST_FOOTPRINTS) || nowhere.current === like || !expectedOn(chosen).length) waited.current.seconds = 0;
    else if (waited.current.id !== chosen.id) waited.current = { id: chosen.id, seconds: 0 };
    else if ((waited.current.seconds += dt) > LAYING) { waited.current.seconds = 0; if (!layFirstEggs(chosen)) nowhere.current = like; }
    // One that has changed, and then stayed as it is for a while, gets somebody new.
    if (!busy && settled.current.seconds > SETTLING && herds.planetId === chosen.id) {
      settled.current.seconds = 0;
      if (layingAgain(chosen, warmth, upbringing(chosen, useUniverse.getState().star))) layAgain(chosen);
    }
  }, -2.8);

  return null;
}
