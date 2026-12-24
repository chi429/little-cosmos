import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { endHearts, patternClosed, showHearts } from '../../app/actions';
import { sound } from '../../audio/engine';
import { readyForHearts } from '../../missions/stableSystem';
import { THREAD_FRAGMENT, THREAD_VERTEX } from '../../shaders/threads';
import { FACES, ringing } from '../../simulation/crystal';
import { FITS, MAX_WEAVES, loom } from '../../simulation/harmony';
import { hearts } from '../../simulation/hearts';
import { orbitMusic } from '../../simulation/music';
import { runtime } from '../../simulation/runtime';
import { useMissions } from '../../store/missionStore';
import { useSettings } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { clamp, damp } from '../../utils/math';
import { drawnSize } from '../lens';
import { sharedUniforms } from '../shared';

const TAU = Math.PI * 2;
const MOST_THREADS = Math.max(...FITS.map((f) => f.threads));

/** Every thread a pattern could need, plus the one tied to both worlds. Each is a strip that the shader puts in place. */
const strands = (() => {
  const thread: number[] = [];
  const corner: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= MOST_THREADS; i++) {
    thread.push(i, i, i, i);
    corner.push(0, -1, 0, 1, 1, -1, 1, 1);
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(thread.length * 3), 3));
  g.setAttribute('aThread', new THREE.Float32BufferAttribute(thread, 1));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  g.setIndex(index);
  return g;
})();

const hue = { h: 0, s: 0, l: 0 };
/** A world's own colour, as clear and bright as light. */
const asLight = (color: string, out: THREE.Color) => {
  out.set(color).getHSL(hue);
  return out.setHSL(hue.h, hue.s < 0.06 ? 0.25 : Math.max(0.78, hue.s), 0.64);
};

/** One pattern of light, wherever the loom has got to with it. */
function Pattern({ slot }: { slot: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const { geometry, material } = useMemo(() => {
    // The same strips for every pattern, but each draws only as many as it needs.
    const geometry = new THREE.BufferGeometry();
    for (const name of ['position', 'aThread', 'aCorner']) geometry.setAttribute(name, strands.getAttribute(name));
    geometry.setIndex(strands.getIndex());
    const material = new THREE.ShaderMaterial({
      vertexShader: THREAD_VERTEX, fragmentShader: THREAD_FRAGMENT,
      uniforms: {
        uDirect: sharedUniforms.uDirect,
        uInner: { value: new THREE.Vector4() }, uOuter: { value: new THREE.Vector4() },
        uLaps: { value: new THREE.Vector2(2, 1) }, uScreen: { value: new THREE.Vector2(1, 1) },
        uThreads: { value: 1 }, uStrung: { value: 0 }, uWidth: { value: 1 }, uClosed: { value: 99 }, uShown: { value: 0 },
        uFrom: { value: new THREE.Color() }, uTo: { value: new THREE.Color() },
      },
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    });
    return { geometry, material };
  }, []);
  useEffect(() => () => { material.dispose(); }, [material]);

  const back = useRef(1);
  useFrame(({ size }, dt) => {
    const w = loom.slots[slot];
    const a = w && runtime.bodies.get(w.inner);
    const b = w && runtime.bodies.get(w.outer);
    if (!mesh.current) return;
    const { view, photo } = useUi.getState();
    // Close to a world the threads pass right by, or in front of it, so they step back.
    back.current = damp(back.current, view === 'planet' ? 0.13 : view === 'star' ? 0.3 : 1, 2.4, Math.min(dt, 0.1));
    const shown = w ? w.shown * back.current * (1 - runtime.gathered) : 0;
    mesh.current.visible = !!w && !!a && !!b && shown > 0.004;
    if (!w || !a || !b) return;
    const u = material.uniforms;
    const { quick, slow, threads } = w.fit;
    const now = w.strung % 1;
    u.uInner!.value.set(a.semiMajor, a.eccentricity, a.omega, a.phase - quick * TAU * now);
    u.uOuter!.value.set(b.semiMajor, b.eccentricity, b.omega, b.phase - slow * TAU * now);
    u.uLaps!.value.set(quick, slow);
    const screen = drawnSize(size);
    u.uScreen!.value.set(screen.width, screen.height);
    u.uThreads!.value = threads;
    u.uStrung!.value = Math.min(w.strung, w.strung >= 1 ? 1 + now : 1);
    u.uClosed!.value = Math.min(w.closed, 99);
    u.uWidth!.value = photo ? 1.3 : 1.15;
    // Where many threads cross they add up, so a pattern with more of them needs less from each.
    u.uShown!.value = shown * 0.2 * Math.sqrt(132 / threads);
    const { planets } = useUniverse.getState();
    for (const [key, id] of [['uFrom', w.inner], ['uTo', w.outer]] as const) {
      const p = planets.find((q) => q.id === id);
      if (p) asLight(p.color, u[key]!.value);
    }
    geometry.setDrawRange(0, (threads + 1) * 6);
  });
  return <mesh ref={mesh} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={2} raycast={() => null} />;
}

/** Plays every world as it goes round, strings light between those that keep time, and watches for all three of a mission's to fall into step. */
function Conductor() {
  const { camera } = useThree();
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, raw) => {
    const real = Math.min(raw, 0.1);
    const universe = useUniverse.getState();
    const { planets, paused, selectedId } = universe;
    const { music } = useSettings.getState();
    const ui = useUi.getState();
    const { progress } = useMissions.getState();
    const { bodies } = runtime;
    const playing = music && ui.dialog !== 'intro';

    const notes = orbitMusic.advance(planets, bodies, playing, !paused || !!hearts.current, real);
    const crowd = 1 / Math.sqrt(Math.max(3, planets.length) / 3);
    for (const n of notes) {
      const b = bodies.get(n.planetId);
      if (!b) continue;
      at.set(b.x, b.y, b.z);
      const away = at.distanceTo(camera.position);
      at.project(camera);
      // Up close, the world being visited leads and the rest accompany it. In the big moment, only the three play.
      const lead = hearts.current ? (hearts.current.ids.includes(n.planetId) ? 1.25 : 0)
        : ui.view === 'planet' && selectedId ? (n.planetId === selectedId ? 1.3 : 0.42) : 1;
      const level = 0.21 * crowd * lead * (0.35 + 0.65 * n.force) * (n.voice === 'chime' ? 0.4 : 1);
      // A crystal world lights up with its own music.
      if (planets.find((p) => p.id === n.planetId)?.type === 'crystal' && n.voice !== 'chime' && n.voice !== 'hum') ringing.strike(n.planetId, (n.beat * 23 + n.step * 7) % FACES, 0.5 * n.force);
      sound.play(n.voice, n.step, level, clamp(at.z > 1 ? 0 : at.x, -1, 1) * (away > 0 ? 0.7 : 0));
    }

    // Three worlds in step have their own moment, music or not, and its hearts start from the first thread.
    const drawing = hearts.current ? hearts.weaving : playing;
    for (const w of loom.advance(planets, bodies, drawing, real)) {
      const grand = !!hearts.current && w.outer === hearts.current.ids[2];
      sound.heart(grand);
      if (!hearts.current) patternClosed(w);
    }
    if (hearts.current) { if (!ui.spectacle) endHearts(); }
    else if (!ui.spectacle && !ui.photo && !ui.sculpting && !ui.down && !ui.dialog && !ui.tuningOrbit && readyForHearts(universe, progress)) showHearts();
  }, -1);
  return null;
}

export function Music() {
  return (
    <>
      <Conductor />
      {Array.from({ length: MAX_WEAVES }, (_, i) => <Pattern key={i} slot={i} />)}
    </>
  );
}
