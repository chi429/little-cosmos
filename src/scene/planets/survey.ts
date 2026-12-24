import * as THREE from 'three';
import { garden } from '../../shaders/reef';
import type { Point } from '../../simulation/moons';
import type { Ground } from '../../simulation/ground';
import { clamp, smoothstep } from '../../utils/math';
import type { SurfaceUniforms } from './appearance';

const WIDE = 256;
const HIGH = 128;

/** Copies a world's terrain onto a small flat map that can be read back. */
export const surveyMaterial = new THREE.ShaderMaterial({
  vertexShader: 'varying vec2 vAt;void main(){vAt=uv;gl_Position=vec4(position.xy*2.,0.,1.);}',
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vAt;uniform samplerCube uMap,uHand;uniform float uShaped,uOnlyHand;
    void main(){
      float lat=(vAt.y-.5)*3.14159265,a=vAt.x*6.2831853;
      vec3 d=vec3(cos(lat)*cos(a),sin(lat),cos(lat)*sin(a));
      vec4 hand=uShaped>.5?textureLod(uHand,d,0.):vec4(0.);
      vec4 m=clamp(textureLod(uMap,d,0.),0.,1.);
      m.r=mix(m.r,textureLod(uMap,d,4.5).r,hand.g);
      float h=(uOnlyHand>.5?clamp(.5+hand.r*.4,0.,1.):clamp(m.r,0.,1.))*255.;
      gl_FragColor=vec4(floor(h)/255.,fract(h),m.g,m.a);
    }`,
  uniforms: { uMap: { value: null }, uHand: { value: null }, uShaped: { value: 0 }, uOnlyHand: { value: 0 } },
  depthTest: false,
  depthWrite: false,
});
const sheet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), surveyMaterial);
sheet.frustumCulled = false;
const scene = new THREE.Scene().add(sheet);
const camera = new THREE.Camera();

/** Reads a world's terrain back from the graphics card. This takes a moment, so ask once per terrain. */
function survey(gl: THREE.WebGLRenderer, u: SurfaceUniforms, onlyHand = false): Uint8Array {
  const target = new THREE.WebGLRenderTarget(WIDE, HIGH, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const before = gl.getRenderTarget();
  surveyMaterial.uniforms.uMap!.value = u.uMap.value;
  surveyMaterial.uniforms.uHand!.value = u.uHand.value;
  surveyMaterial.uniforms.uShaped!.value = u.uShaped.value;
  surveyMaterial.uniforms.uOnlyHand!.value = onlyHand ? 1 : 0;
  gl.setRenderTarget(target);
  gl.render(scene, camera);
  const data = new Uint8Array(WIDE * HIGH * 4);
  gl.readRenderTargetPixels(target, 0, 0, WIDE, HIGH, data);
  gl.setRenderTarget(before);
  target.dispose();
  return data;
}

const turned = (p: Point, a: number): Point => ({
  x: Math.cos(a) * p.x + Math.sin(a) * p.z, y: p.y, z: -Math.sin(a) * p.x + Math.cos(a) * p.z,
});

/** The same rules for sea, ice and cloud as the surface shader, but only as exact as choosing a spot needs. */
export function createGround(gl: THREE.WebGLRenderer, u: SurfaceUniforms): Ground | null {
  if (!u.uMap.value) return null;
  const data = survey(gl, u);
  /** Height the player has added, which stays the same however tall the rest of the land is. */
  const added = u.uShaped.value > 0.5 ? survey(gl, u, true) : null;
  const texel = (p: Point) => {
    const y = clamp(Math.floor((Math.asin(clamp(p.y, -1, 1)) / Math.PI + 0.5) * HIGH), 0, HIGH - 1);
    const around = Math.atan2(p.z, p.x) / (Math.PI * 2);
    return (y * WIDE + Math.floor((around - Math.floor(around)) * WIDE) % WIDE) * 4;
  };
  /** Between readings, so that nobody walks up steps. */
  const smooth = (p: Point) => {
    const y = clamp((Math.asin(clamp(p.y, -1, 1)) / Math.PI + 0.5) * HIGH - 0.5, 0, HIGH - 1.001);
    const around = Math.atan2(p.z, p.x) / (Math.PI * 2);
    const x = (around - Math.floor(around)) * WIDE - 0.5;
    const [row, column] = [Math.floor(y), Math.floor(x)];
    const [fy, fx] = [y - row, x - column];
    const read = (from: Uint8Array) => {
      const one = (r: number, c: number) => { const i = ((row + r) * WIDE + ((column + c + WIDE) % WIDE)) * 4; return (from[i]! + from[i + 1]! / 255) / 255; };
      return (one(0, 0) * (1 - fx) + one(0, 1) * fx) * (1 - fy) + (one(1, 0) * (1 - fx) + one(1, 1) * fx) * fy;
    };
    return { formed: read(data), hand: added ? (read(added) - 0.5) / 0.4 : 0 };
  };
  /** The same sums as the surface shader does to raise the land. */
  const lift = (at: Point, sea: number) => {
    if (u.uLift.value < 0.0005 && !added) return 0;
    const { formed, hand } = smooth(at);
    const land = 0.5 + (formed - 0.5) * u.uHeight.value;
    const h = Math.max(land + hand, sea);
    return u.uLift.value * (h - 0.5) + Math.max(0.1 - u.uLift.value, 0) * (h - Math.max(land, sea));
  };
  return (at) => {
    const i = texel(at);
    const height = (data[i]! + data[i + 1]! / 255) / 255;
    const rough = data[i + 2]! / 255;
    const tall = u.uHeight.value;
    const dry = u.uSea.value < -0.5;
    const raw = 0.5 + (height - 0.5) * tall + (added ? ((added[i]! + added[i + 1]! / 255) / 255 - 0.5) / 0.4 : 0);
    const sea = dry ? -1 : 0.5 + (u.uSea.value - 0.5) * tall;
    const above = dry ? raw : raw - sea;
    const temp = u.uTemp.value;
    let line = 0.88 + (temp - 20) * 0.0165;
    line += (Math.min(line, -0.25 + 0.95 * smoothstep(-5, 4, temp)) - line) * u.uIce.value;
    const icy = Math.abs(at.y) + (rough - 0.5) * 0.34 + (above > 0 ? (raw - 0.5) * 0.3 : 0) > line - 0.04;
    const cover = smoothstep(0.08, 0.5, u.uAtmos.value) * smoothstep(0.02, 0.45, u.uWater.value);
    const drift = u.uTime.value * 0.008;
    const veil = (data[texel(turned(at, drift)) + 3]! * 0.86 + data[texel(turned(at, 2.1 - drift * 0.6)) + 2]! * 0.17) / 255;
    const thin = 0.98 - 0.48 * cover;
    // Right up to the shore, which is only roughly known here.
    const coral = u.uReef.value > 0.5 && above < 0.004 ? garden(at, rough, Math.max(0.011, -above), u.uLife.value, u.uSeed.value) : 0;
    return { above, icy, coral, lift: lift(at, sea), cloud: smoothstep(thin - 0.05, thin + 0.3, veil) * smoothstep(0, 0.1, cover) };
  };
}
