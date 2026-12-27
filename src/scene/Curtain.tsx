import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Object3D } from 'three';
import { sound } from '../audio/engine';
import { useIsLowQuality } from '../store/settingsStore';
import { useUniverse } from '../store/universeStore';
import { bakeMaterial, type BakeKind } from './bakeCubemap';
import { glowMaterials } from './effects/PostEffects';
import { sculptMaterial } from './planets/handmade';
import { billowsMaterial, seaMaterial } from './planets/billows';
import { surveyMaterial } from './planets/survey';
import { cast, drawOnce, holding, oneOfEach, prepare, type CanvasKind } from './prepare';
import { createUnderstudies } from './understudies';

/** Shaders ready within this many milliseconds were kept from an earlier visit, and hold nothing up. */
const REMEMBERED = 120;

/** Frames between one thing drawn behind the scenes and the next, so that none of them is felt. */
const APART = 3;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Also moves on if the page is hidden, where frames never come. */
const nextFrame = () => Promise.race([new Promise((resolve) => requestAnimationFrame(resolve)), wait(100)]);

/** Draws nothing the player sees. Mounted after everything else, once there is a scene to look through. */
function Stagehand({ open, onOpen }: { open: boolean; onOpen: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const low = useIsLowQuality();
  const kind = low ? 'screen' : 'glow';
  const queue = useRef<[CanvasKind, Object3D][]>([]);
  const frames = useRef(0);

  // What the first view needs. Nothing is on screen yet but the title.
  useEffect(() => {
    if (open) return;
    let gone = false;
    void (async () => {
      const began = performance.now();
      const first: [CanvasKind, Object3D[]][] = [[kind, cast(scene).showing]];
      if (!low) {
        for (let tries = 0; !glowMaterials() && tries < 20; tries++) await wait(8);
        const glow = glowMaterials();
        if (glow) first.push(['map', glow.within.map(holding)], ['screen', glow.last.map(holding)]);
      }
      await Promise.all(first.map(([where, things]) => prepare(gl, camera, where, things)));
      const fresh = performance.now() - began > REMEMBERED;
      for (const [where, things] of fresh ? first : []) {
        for (const o of oneOfEach(things)) {
          await nextFrame();
          if (gone) return;
          drawOnce(gl, camera, where, o);
        }
      }
      if (!gone) onOpen();
    })();
    return () => { gone = true; };
  }, [open, onOpen, gl, scene, camera, kind, low]);

  // Then whatever may be wanted later, while the title is still up.
  useEffect(() => {
    if (!open) return;
    let gone = false;
    void (async () => {
      await wait(250);
      const { worlds, others, ride } = createUnderstudies();
      const later: [CanvasKind, Object3D[]][] = [
        ['portrait', worlds], [kind, worlds], [kind, [...others, ...cast(scene).waiting]], ['map', [sculptMaterial, surveyMaterial, bakeMaterial('cloud'), bakeMaterial('real'), billowsMaterial, seaMaterial].map(holding)],
        ['map', ride],
      ];
      for (const [where, things] of later) {
        if (gone) return;
        await prepare(gl, camera, where, things);
        queue.current.push(...oneOfEach(things).map((o): [CanvasKind, Object3D] => [where, o]));
      }
    })();
    return () => {
      gone = true;
      queue.current = [];
    };
  }, [open, gl, scene, camera, kind]);
  useFrame(() => {
    if (++frames.current % APART) return;
    const next = queue.current.shift();
    if (next) drawOnce(gl, camera, ...next);
  });
  return null;
}

/** Keeps the scene back until its first view can be drawn without a pause, then readies the rest behind it. */
export function Curtain({ open, onOpen, children }: { open: boolean; onOpen: () => void; children: ReactNode }) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const [set, setSet] = useState(false);
  // Worlds, moons and sky draw their maps as soon as they are here, so the shaders for that come first of all.
  useEffect(() => {
    let gone = false;
    // Only a sky that already has an old star's cloud in it needs that one so soon.
    const maps = ['nebula', 'solid', 'gas', ...(useUniverse.getState().sky.cloud ? ['cloud'] : [])] as BakeKind[];
    void prepare(gl, camera, 'map', maps.map((k) => holding(bakeMaterial(k)))).then(() => { if (!gone) setSet(true); });
    sound.prepare();
    return () => { gone = true; };
  }, [gl, camera]);
  return set && <>{children}<Stagehand open={open} onOpen={onOpen} /></>;
}
