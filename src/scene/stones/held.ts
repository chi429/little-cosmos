/** A stone in somebody's hand, or in a picture: its shape, where its middle is, and the light on it. */
import * as THREE from 'three';
import type { Find } from '../../simulation/finds';
import type { Element } from '../../simulation/materials';
import { PURE, isElement } from './elements';
import { finishGrit } from './grit';
import { PART, shapeOf } from './shapes';

/** Seconds the flash of a spark takes to fade. */
export const FADES = 1.1;

export interface HeldShape { geometry: THREE.InstancedBufferGeometry; middle: THREE.Vector3; radius: number; spots: THREE.InstancedBufferAttribute }

export function makeHeld(what: Find | Element, detail: 'held' | 'shelf' = 'held'): HeldShape {
  finishGrit();
  const geometry = isElement(what) ? PURE[what].shape(detail).build() : shapeOf(what, detail);
  const at = geometry.getAttribute('position');
  const bit = geometry.getAttribute('aBit');
  const box = new THREE.Box3();
  const p = new THREE.Vector3();
  const each = (work: () => void) => { for (let i = 0; i < at.count; i++) if (bit.getY(i) < PART.shadow - 0.5) { p.fromBufferAttribute(at as THREE.BufferAttribute, i); work(); } };
  each(() => box.expandByPoint(p));
  const middle = box.getCenter(new THREE.Vector3());
  let radius = 0;
  each(() => { radius = Math.max(radius, p.distanceTo(middle)); });
  const spots = new THREE.InstancedBufferAttribute(new Float32Array(4), 4);
  geometry.setAttribute('aSpot', spots);
  geometry.setAttribute('aLie', new THREE.InstancedBufferAttribute(new Float32Array(2), 2));
  geometry.instanceCount = 1;
  return { geometry, middle, radius, spots };
}

/** The place on a stone that is nearest to whoever is looking, in its own space. */
export function facingSpot({ geometry, middle }: HeldShape, eye: THREE.Vector3, out: THREE.Vector3) {
  const at = geometry.getAttribute('position') as THREE.BufferAttribute;
  const bit = geometry.getAttribute('aBit');
  const way = eye.clone().sub(middle).normalize();
  const p = new THREE.Vector3();
  let best = -Infinity;
  for (let i = 0; i < at.count; i++) {
    if (bit.getY(i) > PART.shadow - 0.5) continue;
    p.fromBufferAttribute(at, i).sub(middle);
    const along = p.dot(way);
    const score = along - 2.2 * Math.sqrt(Math.max(0, p.lengthSq() - along * along));
    if (score > best) { best = score; out.fromBufferAttribute(at, i); }
  }
  return out;
}

/** How many dots across the light sees a stone. */
const SHARP = 1024;
/** Lets one part of a stone throw its shadow on another. It looks at it from where the light is, just before it is drawn. */
export class HeldLight {
  private readonly target = new THREE.WebGLRenderTarget(SHARP, SHARP, { depthTexture: new THREE.DepthTexture(SHARP, SHARP, THREE.UnsignedIntType), generateMipmaps: false });
  private readonly material = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uLit: { value: new THREE.Matrix4() } },
    vertexShader: 'attribute vec3 aBit;uniform mat4 uLit;void main(){vec3 p=(uLit*vec4(position,1.)).xyz*2.-1.;gl_Position=aBit.y>15.5?vec4(2.,2.,2.,1.):vec4(p,1.);}',
    fragmentShader: 'void main(){gl_FragColor=vec4(1.);}',
  });
  private readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.material);
  private readonly scene = new THREE.Scene().add(this.mesh);
  private readonly eye = new THREE.Camera();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();

  constructor() { this.mesh.frustumCulled = false; }

  /** `star` is the way to the light, in the stone's own space. */
  cast(gl: THREE.WebGLRenderer, { geometry, middle, radius }: HeldShape, star: THREE.Vector3, stone: THREE.ShaderMaterial) {
    const { side, up } = this;
    side.set(star.y, -star.x, 0.001).normalize();
    up.crossVectors(star, side).normalize();
    const k = 0.5 / (radius * 1.04);
    const row = (v: THREE.Vector3, sign: number) => [v.x * k * sign, v.y * k * sign, v.z * k * sign, 0.5 - v.dot(middle) * k * sign] as const;
    const lit = this.material.uniforms.uLit!.value as THREE.Matrix4;
    lit.set(...row(side, 1), ...row(up, 1), ...row(star, -1), 0, 0, 0, 1);
    this.mesh.geometry = geometry;
    const before = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    gl.clear();
    gl.render(this.scene, this.eye);
    gl.setRenderTarget(before);
    const { uniforms: u } = stone;
    u.tShade!.value = this.target.depthTexture;
    u.uLit!.value.copy(lit);
    u.uCast!.value = 1;
  }
  dispose() { this.target.depthTexture?.dispose(); this.target.dispose(); this.material.dispose(); }
}
