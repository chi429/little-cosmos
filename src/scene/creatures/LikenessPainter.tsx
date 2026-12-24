import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { createCoat, dress } from '../../creatures/coat';
import { lookFor } from '../../creatures/looks';
import { bodyFor } from '../../creatures/workshop';
import { likenessOf } from '../../simulation/fieldGuide';
import { useIsLowQuality } from '../../store/settingsStore';
import type { Creature } from '../../types/planet';
import { develop } from '../develop';
import { seaUniforms } from '../planets/billows';
import { prepare } from '../prepare';
import { STAR_LOOKS } from '../stars/looks';
import { likenesses, painted, sittingOf, type Likeness } from './likenesses';
import { ROWS } from './rows';

/** How far below them the middle of their world is, in their own units, so that up is up. */
const DEEP = 40;
/** Where the star is: high up to one side by day, and right on the horizon at dusk. */
const DAY = new THREE.Vector3(26, 34, 40);
const DUSK = new THREE.Vector3(48, 0.8, 26);
/** How wide the painter sees, in degrees. A long way off, so that nobody has a big nose. */
const LENS = 18;
/** Seconds between two pictures of somebody who is moving. */
const PACE = 1 / 30;

const one = (size: number) => new THREE.InstancedBufferAttribute(new Float32Array(size), size);

/** Paints whoever the field guide has asked for, from the very body they have in the world, on a clear ground. */
export function LikenessPainter() {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const studio = useMemo(() => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(LENS, 1, 1, 80);
    const target = new THREE.WebGLRenderTarget(8, 8, { samples: 4 });
    // Its own time and light: nobody in a book minds whether the game is paused, or which star is shining.
    const light = { uTime: { value: 0 }, uSun: { value: new THREE.Color(1, 1, 1) }, uEncode: { value: 1 } };
    type Sitter = { mesh: THREE.InstancedMesh; material: THREE.ShaderMaterial; own: Record<'aLife' | 'aForm' | 'aLight' | 'aTint', THREE.InstancedBufferAttribute> };
    const sitters = new Map<Creature, Sitter | null>();
    /** Fetches somebody of a kind. Their body may still have to be made. */
    const invite = (kind: Creature) => {
      if (sitters.has(kind)) return;
      sitters.set(kind, null);
      const { cell, shells } = ROWS[low ? 'low' : 'high'][kind][0]!;
      void bodyFor({ kind, cell, shells }).then(async (body) => {
        const own = { aLife: one(4), aForm: one(4), aLight: one(4), aTint: one(3) };
        const geometry = new THREE.BufferGeometry();
        for (const [name, a] of [...Object.entries(body.attributes), ...Object.entries(own)]) geometry.setAttribute(name, a);
        geometry.setIndex(body.index);
        const material = createCoat(kind, lookFor(kind, 'ocean'), kind === 'skywhale' ? { ...light, ...seaUniforms, uShow: { value: 0 } } : light, shells > 0);
        (material.uniforms.uEye!.value as THREE.Vector3).set(...(body.userData.eye as [number, number, number]));
        const mesh = new THREE.InstancedMesh(geometry, material, 1);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.position.y = -DEEP;
        scene.add(mesh);
        await prepare(gl, camera, 'portrait', [mesh]);
        sitters.set(kind, { mesh, material, own });
      });
    };
    return { scene, camera, target, light, sitters, invite, time: 0, due: 0, busy: false, at: new THREE.Matrix4(), turn: new THREE.Quaternion(), way: new THREE.Euler() };
  }, [gl, low]);
  useEffect(() => () => { studio.target.dispose(); for (const s of studio.sitters.values()) { s?.material.dispose(); s?.mesh.dispose(); } }, [studio]);

  const paint = async (l: Likeness) => {
    const { scene, camera, target, light, sitters, at, turn, way } = studio;
    const { mesh, material, own } = sitters.get(l.page.kind)!;
    const { page, canvas } = l;
    const pose = sittingOf(page);
    const { tall, wide, fur, ears, grand, dark, pale } = likenessOf(page);
    dress(material, lookFor(page.kind, page.type));
    light.uSun.value.setRGB(...STAR_LOOKS[page.raised.light < -0.5 ? 'red-dwarf' : page.raised.light > 0.5 ? 'blue-giant' : 'yellow'].light);
    light.uTime.value = pose.at + (l.live ? studio.time : 0);
    own.aLife.setXYZW(0, 0.3, pose.walk, pose.shine, 0);
    own.aForm.setXYZW(0, tall, wide, fur, ears);
    own.aLight.setXYZW(0, grand, dark, pale, 0);
    own.aTint.setXYZ(0, 1, 1, 1);
    for (const a of Object.values(own)) a.needsUpdate = true;
    turn.setFromEuler(way.set(-pose.tip, pose.turn, pose.lean, 'YXZ'));
    mesh.setMatrixAt(0, at.makeRotationFromQuaternion(turn).setPosition(0, DEEP, 0));
    mesh.instanceMatrix.needsUpdate = true;
    material.uniforms.uCenter!.value.set(0, -DEEP, 0).sub(pose.dusk ? DUSK : DAY);

    const away = pose.span / 2 / Math.tan((LENS * Math.PI) / 360);
    const [x, y] = pose.middle;
    camera.aspect = canvas.width / canvas.height;
    camera.position.set(x, y + Math.sin(pose.above) * away, Math.cos(pose.above) * away);
    camera.lookAt(x, y, 0);
    camera.updateProjectionMatrix();

    if (target.width !== canvas.width || target.height !== canvas.height) target.setSize(canvas.width, canvas.height);
    const before = gl.getRenderTarget();
    const alpha = gl.getClearAlpha();
    gl.setRenderTarget(target);
    gl.setClearAlpha(0);
    gl.clear();
    mesh.visible = true;
    gl.render(scene, camera);
    mesh.visible = false;
    gl.setClearAlpha(alpha);
    gl.setRenderTarget(before);

    if (!(await develop(gl, target, canvas))) return;
    if (!l.live) {
      const copy = document.createElement('canvas');
      copy.width = canvas.width;
      copy.height = canvas.height;
      copy.getContext('2d')?.drawImage(canvas, 0, 0);
      painted.set(page.id, copy);
    }
    if (!l.drawn) { l.drawn = true; l.onDrawn(); }
  };

  useFrame((_, raw) => {
    if (!likenesses.size) return;
    const dt = Math.min(raw, 0.1);
    studio.time += dt;
    studio.due -= dt;
    for (const l of likenesses) studio.invite(l.page.kind);
    if (studio.busy) return;
    const ready = [...likenesses].filter((l) => studio.sitters.get(l.page.kind));
    const next = ready.find((l) => !l.drawn) ?? (studio.due <= 0 ? ready.find((l) => l.live) : undefined);
    if (!next) return;
    studio.due = PACE;
    studio.busy = true;
    paint(next)
      .catch(() => { likenesses.delete(next); }) // a lost context is reported elsewhere
      .finally(() => { studio.busy = false; });
  });
  return null;
}
