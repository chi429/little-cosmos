import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ringScale } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useUniverse } from '../../store/universeStore';
import { PORTRAIT_LAYER, sharedUniforms } from '../shared';
import { portraits, subjects, type Portrait } from './portraits';

const LIVE_INTERVAL = 0.09;
const THUMB_INTERVAL = 0.22;

/**
 * Photographs worlds in place: a small camera beside the real planet draws only
 * the portrait layer, and pixels are read back without stalling the frame.
 */
export function PortraitRenderer() {
  const { gl, scene } = useThree();
  const state = useRef({ busy: false, live: 0, thumb: 0, turn: 0 });
  const camera = useMemo(() => {
    const c = new THREE.PerspectiveCamera(24, 1, 0.1, 50);
    c.layers.set(PORTRAIT_LAYER);
    return c;
  }, []);
  const targets = useRef(new Map<number, THREE.WebGLRenderTarget>());

  useEffect(() => {
    const all = targets.current;
    return () => all.forEach((t) => t.dispose());
  }, []);

  const shoot = async (p: Portrait) => {
    const b = runtime.bodies.get(p.planetId);
    if (!b || b.radius < 0.001) return; // the smallest world at its real size is about 0.006
    let target = targets.current.get(p.size);
    if (!target) {
      target = new THREE.WebGLRenderTarget(p.size, p.size, { samples: 4 });
      targets.current.set(p.size, target);
    }
    // Stand on the sunlit side, a little round towards the terminator.
    const sun = Math.atan2(-b.z, -b.x) + 0.78;
    const world = useUniverse.getState().planets.find((x) => x.id === p.planetId);
    // The widest rings run off the edges, so the world itself stays easy to see.
    const wide = world ? Math.min(1.35, ringScale(world)) : 1;
    const reach = b.radius * (world?.rings ? 11.7 * wide : 5.9);
    camera.position.set(b.x + Math.cos(sun) * reach, b.y + reach * 0.24, b.z + Math.sin(sun) * reach);
    camera.near = reach - b.radius * 4.5;
    camera.far = reach + b.radius * 4.5;
    camera.lookAt(b.x, b.y, b.z);
    camera.updateProjectionMatrix();

    const previous = gl.getRenderTarget();
    const alpha = gl.getClearAlpha();
    gl.setRenderTarget(target);
    gl.setClearAlpha(0);
    gl.clear();
    sharedUniforms.uEncode.value = 1;
    subjects.forEach((o, id) => { o.visible = id === p.planetId; });
    gl.render(scene, camera);
    subjects.forEach((o) => { o.visible = true; });
    sharedUniforms.uEncode.value = 0;
    gl.setClearAlpha(alpha);
    gl.setRenderTarget(previous);

    const { size } = p;
    const pixels = new Uint8Array(size * size * 4);
    await gl.readRenderTargetPixelsAsync(target, 0, 0, size, size, pixels);
    const ctx = p.canvas.getContext('2d');
    if (!ctx) return;
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const from = (size - 1 - y) * size * 4;
      for (let i = 0; i < size * 4; i += 4) {
        const a = pixels[from + i + 3]!;
        const k = a ? 255 / a : 0; // undo premultiplied edges
        const to = y * size * 4 + i;
        image.data[to] = pixels[from + i]! * k;
        image.data[to + 1] = pixels[from + i + 1]! * k;
        image.data[to + 2] = pixels[from + i + 2]! * k;
        image.data[to + 3] = a;
      }
    }
    ctx.putImageData(image, 0, 0);
    p.drawn = true;
  };

  useFrame((_, dt) => {
    const s = state.current;
    s.live += dt;
    s.thumb += dt;
    if (s.busy || !portraits.size) return;
    const all = [...portraits];
    const live = all.filter((p) => p.live);
    const thumbs = all.filter((p) => !p.live);
    let next: Portrait | undefined;
    const blank = all.find((p) => !p.drawn && (runtime.bodies.get(p.planetId)?.radius ?? 0) > 0);
    if (blank && s.thumb > 0.03) {
      next = blank;
      s.thumb = 0;
    } else if (live.length && s.live > LIVE_INTERVAL) {
      next = live[0];
      s.live = 0;
    } else if (thumbs.length && s.thumb > THUMB_INTERVAL) {
      next = thumbs[s.turn++ % thumbs.length];
      s.thumb = 0;
    }
    if (!next) return;
    s.busy = true;
    shoot(next)
      .catch(() => undefined) // a lost context is reported elsewhere
      .finally(() => { s.busy = false; });
  });
  return null;
}
