import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CARDS, flashOf } from '../../simulation/materials';
import { develop } from '../develop';
import { prepare } from '../prepare';
import { FADES, HeldLight, facingSpot, makeHeld, type HeldShape } from './held';
import { createStoneMaterial } from './look';
import { PURE, isElement } from './elements';
import { ITS_NUMBER, paintedAs, paintedStones, stonePortraits, type StonePortrait } from './portraits';

const LENS = 18;
/** Where the light is, from the stone: high up to the left, as it is in the hand. */
const LIGHT = new THREE.Vector3(-0.62, 0.62, 0.55).normalize();
const PACE = 1 / 30;

/** Paints whichever stones the shelf has asked for, on a clear ground. */
export function StonePainter() {
  const gl = useThree((s) => s.gl);
  const studio = useMemo(() => {
    const material = createStoneMaterial();
    material.uniforms.uSun = { value: new THREE.Color(1, 1, 1) };
    material.uniforms.uEncode = { value: 1 };
    material.uniforms.uHeld!.value = 1;
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    mesh.frustumCulled = false;
    const scene = new THREE.Scene();
    scene.add(mesh);
    const camera = new THREE.PerspectiveCamera(LENS, 1, 0.5, 60);
    return { material, mesh, scene, camera, target: new THREE.WebGLRenderTarget(8, 8, { samples: 4 }), shapes: new Map<string, HeldShape>(), light: new HeldLight(), time: 0, due: 0, ready: false, busy: false, way: new THREE.Quaternion(), spot: new THREE.Vector3(), turn: new THREE.Euler() };
  }, []);
  useEffect(() => () => { studio.target.dispose(); studio.material.dispose(); studio.light.dispose(); for (const s of studio.shapes.values()) s.geometry.dispose(); }, [studio]);

  const paint = async (p: StonePortrait) => {
    const { material, mesh, scene, camera, target, shapes, way, spot, turn } = studio;
    const detail = p.canvas.width > 300 ? 'held' : 'shelf';
    let shape = shapes.get(`${p.what} ${detail}`);
    if (!shape) shapes.set(`${p.what} ${detail}`, (shape = makeHeld(p.what, detail)));
    const { uniforms: u } = material;
    const pure = isElement(p.what) ? PURE[p.what] : null;
    const { glow, elements } = isElement(p.what) ? { glow: undefined, elements: [p.what] } : CARDS[p.what];
    if (pure) { u.uPure!.value.set(...pure.color, pure.dull); u.uSkin!.value.set(...(pure.skin ?? [0, 0, 0, 0])); }
    mesh.geometry = shape.geometry;
    shape.spots.setXYZW(0, 0, 0, 1, ITS_NUMBER);
    shape.spots.needsUpdate = true;
    mesh.quaternion.setFromEuler(turn.set(0.3, ITS_NUMBER * 6 + (p.live ? studio.time * 0.32 : 0), pure && pure.dull >= 2 ? -0.62 : 0));
    mesh.position.copy(shape.middle).negate().applyQuaternion(mesh.quaternion);
    mesh.updateMatrixWorld();
    const { canvas } = p;
    camera.aspect = canvas.width / canvas.height;
    camera.position.set(0, 0, (shape.radius * 1.08) / Math.tan((LENS * Math.PI) / 360) / Math.min(1, camera.aspect));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    u.uEyeAt!.value.copy(mesh.worldToLocal(camera.position.clone()));
    way.copy(mesh.quaternion).invert();
    u.uStar!.value.copy(LIGHT).applyQuaternion(way);
    u.uAbove!.value.set(0, 1, 0).applyQuaternion(way);
    studio.light.cast(gl, shape, u.uStar!.value, material);
    u.uTorch!.value = p.torch ? 1 : 0;
    u.uGlow!.value.set(glow?.color ?? '#000000').multiplyScalar(1.15);
    u.uFlash!.value.set(flashOf(elements));
    const left = Math.max(0, 1 - p.sparked / FADES);
    if (left) facingSpot(shape, u.uEyeAt!.value, spot);
    u.uSpark!.value.set(spot.x, spot.y, spot.z, left ** 2);

    if (target.width !== canvas.width || target.height !== canvas.height) target.setSize(canvas.width, canvas.height);
    const before = gl.getRenderTarget();
    const alpha = gl.getClearAlpha();
    gl.setRenderTarget(target);
    gl.setClearAlpha(0);
    gl.clear();
    gl.render(scene, camera);
    gl.setClearAlpha(alpha);
    gl.setRenderTarget(before);
    if (!(await develop(gl, target, canvas))) return;
    if (!p.live && !p.torch && p.sparked === Infinity) {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')?.drawImage(canvas, 0, 0);
      paintedStones.set(paintedAs(p.what, canvas.width), copy);
    }
    if (!p.drawn) { p.drawn = true; p.onDrawn(); }
  };

  useFrame((_, raw) => {
    if (!stonePortraits.size) return;
    const dt = Math.min(raw, 0.1);
    studio.time += dt;
    studio.due -= dt;
    for (const p of stonePortraits) p.sparked += dt;
    if (studio.busy) return;
    if (!studio.ready) {
      studio.busy = true;
      studio.mesh.geometry = makeHeld('pebble', 'shelf').geometry;
      void prepare(gl, studio.camera, 'portrait', [studio.mesh]).finally(() => { studio.busy = false; studio.ready = true; });
      return;
    }
    const all = [...stonePortraits];
    const next = all.find((p) => !p.drawn) ?? (studio.due <= 0 ? all.find((p) => p.live) : undefined);
    if (!next) return;
    studio.due = PACE;
    studio.busy = true;
    paint(next)
      .catch(() => { stonePortraits.delete(next); }) // a lost context is reported elsewhere
      .finally(() => { studio.busy = false; });
  });
  return null;
}
