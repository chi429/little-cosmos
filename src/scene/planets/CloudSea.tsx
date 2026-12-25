import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { lookFor } from '../../creatures/looks';
import { SEA_SHEET, SEA_VERTEX } from '../../shaders/cloudSea';
import { KINDS } from '../../simulation/creatures';
import { herds } from '../../simulation/herds';
import { runtime } from '../../simulation/runtime';
import { ringOf, songs } from '../../simulation/songs';
import { useIsLowQuality } from '../../store/settingsStore';
import { currentWarmth, useUniverse } from '../../store/universeStore';
import { clamp, smoothstep } from '../../utils/math';
import { level, turn, unit, walk } from '../../utils/sphere';
import { lens } from '../lens';
import { sharedUniforms } from '../shared';
import { airColor, giants } from './appearance';
import { BURST_SECONDS, OWN, drawBillows, fill, sea, seaMaterial as material, seaUniforms } from './billows';

/** How high above a giant the painted clouds start to turn into real ones, and where they are all real, in its radii. */
const REAL = [0.95, 0.42] as const;
/** The tops of the hills, when nobody has thrown them any higher. */
const CEILING = 0.062;
/** How far the painted ball sinks to make room. */
const SINK = 0.1;
/** Pixels of the picture to each one of the clouds, how many steps a line of sight takes through them, and how long the first is. */
const FINE = { high: { share: 0.5, steps: 60, step: 0.0028, shades: 3 }, low: { share: 0.44, steps: 34, step: 0.0055, shades: 2 } };
/** A wallpaper is only drawn once, so it can take its time. */
const FINEST = { share: 0.7, steps: 110, step: 0.0016, shades: 3 };
/** However large the screen, there are no more points of cloud than this: they are too soft for anybody to miss the rest. */
const MOST = { seen: 520_000, printed: 1_300_000 };
/** Slices of the block of cloud drawn in each frame, while a giant is only being looked at from above. */
const AHEAD = 3;
/** Seconds between flickers of lightning far away in the dark, and how long each takes to die down. */
const LIGHTNING = [5, 14] as const;
const FLICKER = 1.1;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The clouds of a giant, once somebody has come down into them. They are drawn in a picture of their own, which is then laid over the rest. */
export function CloudSea() {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const { target, sheet, paint } = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
    seaUniforms.uSkin.value = target.textures[1]!;
    const grain = new THREE.Vector2();
    const over = new THREE.ShaderMaterial({
      vertexShader: SEA_VERTEX, fragmentShader: SEA_SHEET, uniforms: { uSea: { value: target.texture }, uEncode: sharedUniforms.uEncode, uGrain: { value: grain } },
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), over);
    sheet.frustumCulled = false;
    sheet.visible = false;
    sheet.raycast = () => {};
    // After the rings and the air, and before anybody who lives in it.
    sheet.renderOrder = 0.5;
    const size = new THREE.Vector2();
    const paint = (camera: THREE.Camera, { share, steps, step, shades }: typeof FINEST, most: number) => {
      const to = gl.getRenderTarget();
      if (to) size.set(to.width, to.height); else gl.getDrawingBufferSize(size);
      const part = Math.min(share, Math.sqrt(most / (size.x * size.y)));
      target.setSize(Math.ceil(size.x * part), Math.ceil(size.y * part));
      grain.set(0.5 / target.width, 0.5 / target.height);
      const u = material.uniforms;
      u.uSteps!.value = steps;
      u.uShades!.value = shades;
      u.uStep!.value = step;
      (u.uUnproject!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
      fill(gl, material, target);
    };
    return { target, sheet, paint };
  }, [gl]);
  useEffect(() => () => { target.dispose(); (sheet.material as THREE.Material).dispose(); }, [target, sheet]);
  // A wallpaper sees something else than the screen does, so it needs clouds of its own.
  useEffect(() => { sheet.onBeforeRender = (_, __, camera) => { if (lens.paper) paint(camera, FINEST, MOST.printed); }; }, [sheet, paint]);
  const s = useMemo(() => ({ own: new THREE.Quaternion(), spun: new THREE.Quaternion(), back: new THREE.Quaternion(), m: new THREE.Matrix4(), angles: new THREE.Euler(), up: new THREE.Vector3(0, 1, 0) }), []);

  const storm = useRef({ t: 0, next: 4 });

  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.05);
    const { planets, selectedId } = useUniverse.getState();
    const p = planets.find((x) => x.id === selectedId);
    const b = p && runtime.bodies.get(p.id);
    const surface = p && giants.get(p.id);
    const { uFrom, uShow, uCeiling, uSinger, uHeading, uPlume, uPlumeSize } = seaUniforms;
    if (sea.id && (sea.id !== p?.id || !surface)) { const old = giants.get(sea.id); if (old) old.uSink.value = 0; sea.id = null; sea.bursts = []; songs.reset(); }
    const high = b ? camera.position.distanceTo(s.up.set(b.x, b.y, b.z)) / b.radius - 1 : Infinity;
    uShow.value = surface && !runtime.gathered ? smoothstep(...REAL, high) : 0;
    sheet.visible = uShow.value > 0.004;
    if (surface) surface.uSink.value = SINK * uShow.value;
    if (!p || !b || !surface || !surface.uMap.value) { sheet.visible = false; return; }
    drawBillows(gl, sheet.visible ? undefined : AHEAD);
    if (!sheet.visible) return;
    sea.id = p.id;

    // Everything is measured in the giant's own turning space, in its radii.
    const flat = 1 - p.flattening;
    s.own.setFromEuler(s.angles.set(b.lean, 0, b.roll)).multiply(s.spun.setFromAxisAngle(s.up.set(0, 1, 0), b.spin));
    s.back.copy(s.own).invert();
    camera.updateMatrixWorld();
    uFrom.value.copy(camera.position).sub(s.up.set(b.x, b.y, b.z)).divideScalar(b.radius).applyQuaternion(s.back);
    uFrom.value.y /= flat;
    const u = material.uniforms;
    (u.uTurn!.value as THREE.Matrix3).setFromMatrix4(s.m.makeRotationFromQuaternion(s.spun.copy(s.back).multiply(camera.quaternion)).premultiply(new THREE.Matrix4().makeScale(1, 1 / flat, 1)));
    (u.uScene!.value as THREE.Matrix3).setFromMatrix4(s.m.makeRotationFromQuaternion(s.own).scale(s.up.set(1, flat, 1)));
    (u.uLight!.value as THREE.Vector3).set(-b.x, -b.y, -b.z).normalize().applyQuaternion(s.back);
    for (const k of OWN) u[k]!.value = surface[k].value;
    airColor(p, u.uAir!.value as THREE.Color, currentWarmth());
    u.uDensity!.value = Math.min(1.25, surface.uAtmos.value * (1.15 + surface.uLife.value * 0.7));
    (u.uGlow!.value as THREE.Color).set(lookFor('skywhale', p.type, p.color).lantern);

    // Now and then, by night, something flickers a long way down.
    const flash = u.uFlash!.value as THREE.Vector4;
    // but not while there is another light down there to be followed.
    const dark = (u.uLight!.value as THREE.Vector3).dot(uFrom.value) < -0.05 && !calm() && !herds.hush;
    storm.current.t += dt;
    if (dark && storm.current.t > storm.current.next) {
      storm.current = { t: 0, next: THREE.MathUtils.randFloat(...LIGHTNING) };
      const { at } = walk(unit(uFrom.value), turn(level(camera.getWorldDirection(s.up).applyQuaternion(s.back), unit(uFrom.value)), unit(uFrom.value), THREE.MathUtils.randFloatSpread(1.1)), THREE.MathUtils.randFloat(0.3, 0.62));
      flash.set(at.x * 0.95, at.y * 0.95, at.z * 0.95, 0);
    }
    const since = storm.current.t / FLICKER;
    // It swells and fades, and never blinks.
    flash.w = dark && since < 1 ? Math.sin(Math.min(1, since * 7) * (Math.PI / 2)) * (1 - since) ** 2 * (0.75 + 0.25 * Math.sin(since * 14)) : 0;

    // Those who are nearest are the ones that show.
    const singers = herds.planetId === p.id ? herds.animals.filter((a) => a.kind === 'skywhale' && a.asleep < 0.5) : [];
    const off = (a: (typeof singers)[number]) => Math.hypot(a.at.x - uFrom.value.x, a.at.y - uFrom.value.y, a.at.z - uFrom.value.z);
    if (singers.length > uSinger.value.length) singers.sort((x, y) => off(x) - off(y));
    uSinger.value.forEach((v, i) => {
      const a = singers[i];
      if (!a) { v.w = 0; uHeading.value[i]!.w = 0; return; }
      const out = 1 + a.up;
      v.set(a.at.x * out, a.at.y * out, a.at.z * out, KINDS.skywhale.size * a.size * clamp(a.grown, 0, 1));
      uHeading.value[i]!.set(a.heading.x, a.heading.y, a.heading.z, a.shine);
    });
    songs.advance(dt);
    (u.uSong!.value as THREE.Vector4[]).forEach((v, i) => {
      const x = songs.ripples[i];
      if (!x) { v.w = 0; return; }
      const { far, wide, bright } = ringOf(x, calm());
      v.set(x.at.x, x.at.y, x.at.z, bright);
      (u.uRipple!.value as THREE.Vector4[])[i]!.set(far, wide, x.own ? 1 : 0, 0);
    });
    sea.bursts = sea.bursts.filter((x) => (x.t += dt) < BURST_SECONDS);
    let ceiling = CEILING;
    uPlume.value.forEach((v, i) => {
      const x = sea.bursts[i];
      if (!x) { v.w = -1; return; }
      v.set(x.at.x, x.at.y, x.at.z, x.t);
      uPlumeSize.value[i] = x.size;
      ceiling = Math.max(ceiling, x.size * (1.5 * Math.sin(Math.min(x.t * 0.62, Math.PI / 2)) - 0.3 * Math.max(x.t - 1, 0) + (0.34 + 0.2 * x.t) * 1.3));
    });
    uCeiling.value = ceiling;
    paint(camera, low ? FINE.low : FINE.high, MOST.seen);
  });

  return <primitive object={sheet} />;
}
