import * as THREE from 'three';
import { flyer, grazer, whale } from './bodies';
import { LOOKS, createCoat, type Species } from './coat';
import { furred } from './sculpt';
const q = new URLSearchParams(location.search);
const species = (q.get('s') ?? 'grazer') as Species;
const night = q.has('night');
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.setPixelRatio(2); gl.setSize(innerWidth, innerHeight); gl.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(gl.domElement);
const scene = new THREE.Scene();
const shared = { uTime: { value: Number(q.get('t') ?? 3) }, uSun: { value: new THREE.Color(1, 1, 1) }, uEncode: { value: 0 } };
const t0 = performance.now();
const cell = { grazer: 0.024, whale: 0.026, flyer: 0.018 }[species];
const base = { grazer, whale, flyer }[species](cell);
const built = performance.now() - t0;
const furry = species !== 'whale';
const geo = furred(base, furry ? (species === 'flyer' ? 10 : 24) : 0);
const mat = createCoat(species, LOOKS[species], shared, furry, base.userData.eyes[0]);
const poses = species === 'grazer'
  ? [[-1.35, 0.75, [0.3, 0, 0, 0]], [0, -0.35, [0.62, 0, 0, 0]], [1.45, -1.25, [0.13, 1, 0, 0]], [2.75, -0.9, [0.8, 0, 1, 0]], [-2.45, 0.35, [0.45, 0, 0, 1]]]
  : species === 'whale' ? [[-1.2, 1.15, [0.3, 0, 0, 0]], [1.2, 0.35, [0.7, 0, 0, 0]]] : [[-1.15, 0.55, [0.3, 0, 0, 0]], [1.15, -2.5, [0.75, 0, 0, 0]]];
const n = poses.length;
geo.setAttribute('aLife', new THREE.InstancedBufferAttribute(new Float32Array(poses.flatMap((p) => p[2] as number[])), 4));
geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(poses.flatMap((_, i) => [1 + 0.1 * Math.sin(i * 2), 1, 1 - 0.1 * Math.sin(i * 2)])), 3));
const mesh = new THREE.InstancedMesh(geo, mat, n);
mesh.frustumCulled = false;
poses.forEach(([x, a, life], i) => {
  const s = (life as number[])[3] ? 0.62 : 1;
  mesh.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x as number, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(species === 'whale' ? -0.35 : species === 'flyer' ? 0.5 : 0, a as number, 0)), new THREE.Vector3(s, s, s)));
});
scene.add(mesh);
mat.uniforms.uStar!.value.set(night ? -30 : 26, night ? -40 : 34, night ? -10 : 40);
mat.uniforms.uCenter!.value.set(0, -40, 0);
if (species === 'grazer') {
  const g = new THREE.Mesh(new THREE.CircleGeometry(40, 60).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;void main(){float s=1.;${poses.map(([x]) => `s*=1.-.6*smoothstep(.85,.1,length((p-vec3(${(x as number).toFixed(2)},0.,0.))/vec3(.8,1.,1.)));`).join('')}gl_FragColor=vec4(mix(vec3(.12,.24,.06),vec3(.10,.22,.5),smoothstep(3.,20.,length(p)))*s*${night ? '.05' : '1.'},1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }));
  scene.add(g);
}
scene.background = new THREE.Color(night ? '#02040c' : species === 'whale' ? '#2a6fae' : '#3f74c8');
const cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 100);
const [px, py, pz, tx, ty, tz] = (q.get('c') ?? (species === 'grazer' ? '0,1.5,7,0.1,0.8,0' : '0,.9,5,0,0,0')).split(',').map(Number) as [number, number, number, number, number, number];
cam.position.set(px, py, pz); cam.lookAt(tx, ty, tz);
gl.render(scene, cam);
(window as unknown as { done: unknown }).done = { built: Math.round(built), skin: base.getAttribute('position').count, drawn: geo.getIndex()!.count / 3 };
