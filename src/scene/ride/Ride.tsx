import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { PACE, RIDE_FRAGMENT, RIDE_SHEET, RIDE_VERTEX } from '../../shaders/ride';
import { LAYERS, NATURE, type LayerId } from '../../simulation/insides';
import { GLOW, legAt, ride } from '../../simulation/ride';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
import { drawBillows, fill, seaUniforms } from '../planets/billows';
import { Cabin } from './cabin';
import { sharedUniforms } from '../shared';

/** Points in the picture at the most, and how many steps a line of sight may take. */
const FINE = { high: { most: 620_000, steps: 48 }, low: { most: 300_000, steps: 28 } };
/** The ship is close by and has sharp edges, but is quick to draw. */
const SHIP = { high: 2_600_000, low: 1_100_000 };
/** Only the ride is on this one, so that nothing else need be drawn while there is nothing else to see. */
const RIDE_LAYER = 5;
/** Fluids that glow need no lamp, and neither does anything else that is bright enough. */
const lampFor = (id: LayerId) => (GLOW[id][0] > 0.4 ? 0.15 : 1);
/** How wide the window is, from top to bottom, in degrees. */
const WINDOW = { wide: 62, tall: 78 };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export function createRideMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: RIDE_VERTEX, fragmentShader: RIDE_FRAGMENT, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: {
      uTime: sharedUniforms.uTime, uSun: sharedUniforms.uSun, uBillows: seaUniforms.uBillows,
      uSeed: { value: 0 }, uAt: { value: 0 }, uEnd: { value: 0 }, uDay: { value: 1 }, uFurnace: { value: 0 }, uMethane: { value: 0 }, uLamp: { value: 1 }, uSteps: { value: 48 }, uFine: { value: 1 },
      uColor: { value: new THREE.Color() }, uDye: { value: new THREE.Vector4() }, uKind: { value: [0, 0, 0] }, uWet: { value: [0, 0, 0] }, uWarm: { value: [0, 0, 0, 0, 0, 0] }, uEdge: { value: [0, 0, 0, 0] },
      uUnproject: { value: new THREE.Matrix4() }, uTurn: { value: new THREE.Matrix3() },
    },
  });
}

/** What there is to see from the ship, once somebody has gone in. It is drawn in a picture of its own, laid over everything else. */
export function Ride() {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const { target, aboard, sheet, over, material, cabin } = useMemo(() => {
    const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
    const aboard = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4 });
    const over = new THREE.ShaderMaterial({
      vertexShader: RIDE_VERTEX, fragmentShader: RIDE_SHEET, transparent: true, depthTest: false, depthWrite: false,
      uniforms: { uSeen: { value: target.texture }, uAboard: { value: aboard.texture }, uEncode: sharedUniforms.uEncode, uShow: { value: 0 }, uDim: { value: 0 }, uSoft: { value: 0 }, uGrain: { value: new THREE.Vector2() } },
    });
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), over);
    sheet.frustumCulled = false;
    sheet.visible = false;
    sheet.raycast = () => {};
    sheet.renderOrder = 2000;
    sheet.layers.enable(RIDE_LAYER);
    return { target, aboard, sheet, over, material: createRideMaterial(), cabin: new Cabin() };
  }, []);
  useEffect(() => () => { target.dispose(); aboard.dispose(); over.dispose(); material.dispose(); cabin.dispose(); }, [target, aboard, over, material, cabin]);
  const s = useMemo(() => ({ size: new THREE.Vector2(), turn: new THREE.Matrix4(), angles: new THREE.Euler(0, 0, 0, 'YXZ'), clear: new THREE.Color() }), []);

  const alone = useRef(false);
  useFrame(({ camera, viewport }, raw) => {
    const only = ride.show >= 1 && !!ride.id;
    if (only !== alone.current) { alone.current = only; camera.layers.set(only ? RIDE_LAYER : 0); }
    const dt = Math.min(raw, 0.05);
    const p = useUniverse.getState().planets.find((x) => x.id === ride.id);
    if (!p) {
      sheet.visible = false;
      cabin.tidy();
      // Its pictures are large, and nobody is looking at them any more.
      if (target.width > 2) { target.setSize(2, 2); aboard.setSize(2, 2); }
      if (ride.id) ride.stop();
      return;
    }
    drawBillows(gl);
    ride.advance(dt);
    ride.show = calm() ? (ride.leaving ? 0 : 1) : ride.leaving ? Math.max(0, ride.show - dt / 0.7) : Math.min(1, ride.show + dt / 1.1);
    if (ride.leaving && ride.show <= 0) { ride.stop(); sheet.visible = false; return; }
    sheet.visible = true;
    over.uniforms.uShow!.value = ride.show;
    over.uniforms.uDim!.value = ride.dim;

    const u = material.uniforms;
    const { legs, long } = ride.way;
    const here = legAt(ride.way, ride.at);
    [here - 1, here, here + 1].forEach((n, i) => {
      const leg = legs[n];
      u.uKind!.value[i] = leg ? LAYERS.indexOf(leg.id) : n < 0 ? -1 : LAYERS.indexOf(legs.at(-1)!.id);
      u.uWet!.value[i] = leg && NATURE[leg.id].wet ? 1 : 0;
      const [from, to] = leg ? GLOW[leg.id] : [0, 0];
      u.uWarm!.value[i * 2] = from;
      u.uWarm!.value[i * 2 + 1] = to;
      u.uEdge!.value[i] = leg ? -leg.from * PACE : n < 0 ? 1e4 : -1e4;
    });
    const last = legs[here + 1];
    u.uEdge!.value[3] = last && legs[here + 2] ? -(last.from + last.long) * PACE : -1e4;
    if (!last) u.uWet!.value[2] = u.uWet!.value[1];
    u.uEnd!.value = -long * PACE;
    u.uAt!.value = -ride.at * PACE;
    u.uSeed!.value = p.seed % 97;
    u.uColor!.value.set(p.color);
    if (p.sea) { const { r, g, b } = s.clear.set(p.sea); u.uDye!.value.set(r, g, b, 1); } else u.uDye!.value.w = 0;
    u.uFurnace!.value = p.type === 'hot-jupiter' ? 1 : 0;
    u.uMethane!.value = p.type === 'ice-giant' ? 1 : 0;
    u.uLamp!.value = damp(u.uLamp!.value, lampFor(legs[here]!.id), 1.6, dt);
    const flows = (n: number) => legs[n]?.id === 'metal' || legs[n]?.id === 'blur';
    const flowing = flows(here);
    // It can be seen from above before the ship is in it.
    const near = flowing || (flows(here + 1) && ride.at > legs[here]!.from + legs[here]!.long * 0.55);
    over.uniforms.uSoft!.value = damp(over.uniforms.uSoft!.value, near ? 1 : 0, 3, dt);
    const { most, steps } = low ? FINE.low : FINE.high;
    u.uSteps!.value = steps;
    u.uFine!.value = low ? 0 : 1;
    gl.getDrawingBufferSize(s.size);
    // Where the whole view has had to become less sharp to keep up, so does this.
    const sharp = Math.min(1, viewport.dpr / Math.min(devicePixelRatio || 1, low ? 1.5 : 2));
    const size = (to: THREE.WebGLRenderTarget, points: number) => { const part = Math.min(1, Math.sqrt((points * sharp * sharp) / (s.size.x * s.size.y))); to.setSize(Math.ceil(s.size.x * part), Math.ceil(s.size.y * part)); };
    // Metal is soft all over, and takes the most looking for. It can do with fewer points.
    size(target, flowing ? most * 0.72 : most);
    size(aboard, low ? SHIP.low : SHIP.high);
    over.uniforms.uGrain!.value.set(1 / target.width, 1 / target.height);
    // Its window is wider than the usual view, and never pushed aside by the panels.
    const eye = cabin.camera;
    eye.fov = s.size.x < s.size.y ? WINDOW.tall : WINDOW.wide;
    eye.aspect = s.size.x / s.size.y;
    eye.updateProjectionMatrix();
    eye.quaternion.setFromEuler(s.angles.set(ride.up, ride.round, 0));
    u.uUnproject!.value = eye.projectionMatrixInverse;
    (u.uTurn!.value as THREE.Matrix3).setFromMatrix4(s.turn.makeRotationFromQuaternion(eye.quaternion));
    fill(gl, material, target);

    cabin.advance(dt, ride.pull, target.texture, u.uLamp!.value, calm());
    cabin.size(aboard.height);
    const to = gl.getRenderTarget();
    const clear = gl.getClearAlpha();
    gl.getClearColor(s.clear);
    gl.setClearColor(0x000000, 0);
    gl.setRenderTarget(aboard);
    gl.clear();
    gl.render(cabin.scene, eye);
    gl.setRenderTarget(to);
    gl.setClearColor(s.clear, clear);
  });
  return <primitive object={sheet} />;
}
