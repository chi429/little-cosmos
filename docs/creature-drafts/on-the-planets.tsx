// THROWAWAY: the redesigned creatures on the game's own worlds.
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { flyer, grazer, whale } from '../creatures/bodies';
import { LOOKS, createCoat, type Look, type Species } from '../creatures/coat';
import { furred } from '../creatures/sculpt';
import { grounds, type Spot } from '../simulation/ground';
import { runtime } from '../simulation/runtime';
import { useUniverse } from '../store/universeStore';
import { useIsLowQuality } from '../store/settingsStore';
import { OUTPUT } from '../shaders/noise';
import { sharedUniforms } from './shared';

interface One { p: THREE.Vector3; h: THREE.Vector3; s: number; seed: number; young: number; walk: number; graze: number; until: number; tint: [number, number, number]; pod: number }
interface Kind { species: Species; n: number; pod: number; size: number; pace: number; near: number; ok: (g: Spot) => boolean }
const KINDS: Kind[] = [
  { species: 'grazer', n: 56, pod: 8, size: 0.03, pace: 0.013, near: 12, ok: (g) => g.above > 0.012 && g.above < 0.17 && !g.icy },
  { species: 'whale', n: 18, pod: 3, size: 0.045, pace: 0.03, near: 18, ok: (g) => g.above < -0.02 && !g.icy },
  { species: 'flyer', n: 42, pod: 7, size: 0.013, pace: 0.03, near: 10, ok: () => true },
];
const PETAL: Partial<Record<Species, Partial<Look>>> = {
  grazer: { back: '#a8668f', belly: '#fff0ea', accent: '#ff86a4', foot: '#5b3357', lantern: '#ffc6ec', ground: '#d79aa8', sky: '#c6a6ff' },
  whale: { back: '#4a3f86', accent: '#ff9ab8', lantern: '#e0b0ff', ground: '#3f8fa8', sky: '#c6a6ff' },
  flyer: { back: '#fff1f4', accent: '#c79bf2', foot: '#7a4fc4', ground: '#d0a0b4', sky: '#c6a6ff' },
};
const SPLASHES = 36, DROPS = 70;
const disc = new THREE.PlaneGeometry(1.25, 1.9).rotateX(-Math.PI / 2);
const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const shadeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
  vertexShader: 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 vU;void main(){float a=max(0.,1.-length(vU*vec2(1.05,1.)));a=a*a*(3.-2.*a);vec2 f=vec2(abs(vU.x)-.24,min(abs(vU.y+.23),abs(vU.y-.32)));float foot=exp(-dot(f,f)/.011);gl_FragColor=vec4(.004,.012,.02,min(.93,a*.88+foot*.5));}' });
const foamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, uniforms: { ...sharedUniforms },
  vertexShader: 'attribute vec2 aSplash;varying vec2 vU,vS;void main(){vU=uv*2.-1.;vS=aSplash;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 vU,vS;uniform float uEncode;float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
void main(){float r=length(vU);float t=vS.x;float a=atan(vU.y,vU.x);
  float web=n(vU*7.+vS.y*9.)*.6+n(vU*17.+vS.y*5.)*.4;
  float ring=smoothstep(.16,.0,abs(r-(.18+.70*sqrt(t))))*(.6+.4*sin(a*7.+vS.y*30.));
  float churn=smoothstep(.62*sqrt(t)+.22,.0,r);
  float foam=(ring*.8+churn*1.25)*smoothstep(.30+.45*t,.78,web+.22)*(1.-t)*smoothstep(1.,.85,r);
  gl_FragColor=vec4(vec3(.92,.98,1.)*1.1,clamp(foam*1.5,0.,.95));${OUTPUT}}` });
const dropGeo = new THREE.IcosahedronGeometry(1, 1);
const dropMat = new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: 0.75 });

export function Spike() {
  const { camera } = useThree();
  const low_ = useIsLowQuality();
  const outer = useRef<THREE.Group>(null), spin = useRef<THREE.Group>(null);
  const shade = useRef<THREE.InstancedMesh>(null), foam = useRef<THREE.InstancedMesh>(null), drops = useRef<THREE.InstancedMesh>(null);
  const herd = useRef<{ id: string; all: One[][] } | null>(null);
  const splashes = useRef<{ p: THREE.Vector3; h: THREE.Vector3; t: number; seed: number; size: number }[]>([]);
  const s = useMemo(() => ({ m: new THREE.Matrix4(), x: new THREE.Vector3(), z: new THREE.Vector3(), q: new THREE.Vector3(), u: new THREE.Vector3(), f: new THREE.Vector3(), c: new THREE.Vector3(), i: new THREE.Matrix4() }), []);
  const sets = useMemo(() => KINDS.map((k) => {
    const body = { grazer, whale, flyer }[k.species];
    // How finely each is made, how many layers of fur it wears, and how many of the closest get it. The last row is for all the rest.
    const rows: [cell: number, shells: number, count: number][] = {
      grazer: low_ ? [[0.031, 9, 3], [0.036, 5, 5], [0.036, 0, k.n]] : [[0.028, 16, 3], [0.031, 8, 8], [0.034, 0, k.n]],
      whale: low_ ? [[0.036, 0, k.n]] : [[0.026, 0, 3], [0.036, 0, k.n]],
      flyer: low_ ? [[0.022, 0, k.n]] : [[0.016, 4, 3], [0.022, 0, k.n]],
    }[k.species] as [number, number, number][];
    let eye: [number, number, number] | null = null;
    const make = (base: THREE.BufferGeometry, shells: number, count: number) => {
      const geo = furred(base, shells);
      const life = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      geo.setAttribute('aLife', life); geo.setAttribute('aTint', tint);
      const mat = createCoat(k.species, LOOKS[k.species], sharedUniforms, shells > 0, eye!);
      const mesh = new THREE.InstancedMesh(geo, mat, count); mesh.frustumCulled = false; mesh.raycast = () => null;
      return { mesh, life, tint, mat, n: 0 };
    };
    return rows.map(([cell, shells, count]) => { const base = body(cell); eye ??= base.userData.eyes[0]; return make(base, shells, count); });
  }), [low_]);
  (window as unknown as { __triangles: unknown }).__triangles = sets.map((x) => x.map((t) => [t.mesh.geometry.getIndex()!.count / 3, t.life.count]));

  useFrame((_, raw) => {
    const w = window as unknown as { __low?: { kind: number; back: number; up: number; side: number; aim: number; night?: boolean; leap?: boolean; young?: boolean }; __hide?: boolean; __held?: THREE.Vector3; __pick?: One };
    const dt = Math.min(raw, 0.05), time = sharedUniforms.uTime.value;
    const { selectedId, planets } = useUniverse.getState();
    const b = selectedId ? runtime.bodies.get(selectedId) : null;
    const planet = planets.find((p) => p.id === selectedId);
    const ground = selectedId ? grounds.get(selectedId)?.() : null;
    if (!outer.current || !spin.current) return;
    const on = !!b && !!ground && !!planet && planet.life > 0.5 && !(w.__hide && !w.__low);
    outer.current.visible = on && !w.__hide;
    if (!on) return;
    outer.current.position.set(b.x, b.y, b.z); outer.current.rotation.set(b.lean, 0, b.roll); outer.current.scale.setScalar(b.radius); spin.current.rotation.y = b.spin;
    outer.current.updateMatrixWorld(true);
    if (herd.current?.id !== b.id) {
      const spots = Array.from({ length: 9000 }, () => new THREE.Vector3().randomDirection()).filter((v) => Math.abs(v.y) < 0.75);
      herd.current = { id: b.id, all: KINDS.map((k, q) => {
        const look = { ...LOOKS[k.species], ...(planet.type === 'bloom' ? PETAL[k.species] : {}) };
        for (const set of sets[q]!) for (const key of ['back', 'belly', 'accent', 'foot', 'lantern', 'ground', 'sky'] as const) set.mat.uniforms[`u${key[0]!.toUpperCase()}${key.slice(1)}`]!.value.set(look[key]);
        const good = spots.filter((v) => k.ok(ground(v)));
        const out: One[] = [];
        for (let i = 0; i < k.n && good.length; i++) {
          const lead = i % k.pod ? out[out.length - (i % k.pod)]! : null;
          const pod = out.filter((o) => o.pod === Math.floor(i / k.pod));
          const young = k.species === 'grazer' && i % k.pod > 5 ? 1 : 0;
          let p = good[Math.floor(Math.random() * good.length)]!.clone();
          if (lead) for (let tries = 0; tries < 60; tries++) {
            const c = lead.p.clone().addScaledVector(new THREE.Vector3().randomDirection(), k.size * (2.4 + (i % k.pod) * 0.45 + tries * 0.10)).normalize();
            if (k.ok(ground(c)) && pod.every((o) => o.p.distanceTo(c) > k.size * (k.species === 'whale' ? 2.6 : 2.0))) { p = c; break; }
          }
          const h = (lead ? lead.h.clone().addScaledVector(new THREE.Vector3().randomDirection(), 0.7) : new THREE.Vector3().randomDirection());
          h.addScaledVector(p, -h.dot(p)).normalize();
          const warm = (Math.random() - 0.5) * 0.24, light = 1 + (Math.random() - 0.5) * 0.26;
          out.push({ p, h, s: k.size * (young ? 0.58 : 0.9 + Math.random() * 0.25), seed: Math.random(), young, walk: Math.random() < 0.5 ? 1 : 0, graze: 0, until: Math.random() * 5, tint: [light * (1 + warm), light, light * (1 - warm)], pod: Math.floor(i / k.pod) });
        }
        return out;
      }) };
    }
    const eye = w.__pick && w.__low ? s.c.copy(w.__held ?? camera.position) : s.c.copy(camera.position); spin.current.worldToLocal(eye);
    KINDS.forEach((k, q) => {
      const list = herd.current!.all[q]!, set = sets[q]!;
      for (const x of set) { x.n = 0; x.mat.uniforms.uCenter!.value.set(b.x, b.y, b.z); }
      const rank = new Map([...list].sort((a, c) => a.p.distanceToSquared(eye) - c.p.distanceToSquared(eye)).map((o, i) => [o, i]));
      list.forEach((o, n) => {
        o.until -= dt;
        if (k.species === 'grazer') {
          if (o.until < 0) { const r = Math.random(); o.until = 2.5 + Math.random() * 5; o.walk = r < 0.45 ? 1 : 0; o.graze = r > 0.72 && !o.young ? 1 : 0; }
        } else o.walk = 1;
        const life = (o as One & { w?: number; g?: number }); life.w = THREE.MathUtils.damp(life.w ?? o.walk, o.walk, 3, dt); life.g = THREE.MathUtils.damp(life.g ?? o.graze, o.graze, 2.2, dt);
        s.q.copy(o.p).addScaledVector(o.h, k.pace * (o.young ? 0.75 : 1) * life.w * dt);
        s.q.normalize();
        if (k.ok(ground(s.u.copy(s.q).addScaledVector(o.h, k.size * 0.7).normalize()))) o.p.copy(s.q); else o.h.applyAxisAngle(o.p, (o.seed > 0.5 ? 1 : -1) * 1.5 * dt);
        if (k.species !== 'whale') for (const c of list) if (c !== o && c.pod === o.pod) {
          const gap = o.p.distanceTo(c.p), room = (o.s + c.s) * 0.95;
          if (gap < room && gap > 1e-6) { s.u.copy(o.p).addScaledVector(s.f.copy(o.p).sub(c.p).multiplyScalar(1 / gap), (room - gap) * 1.6 * dt).normalize(); if (k.ok(ground(s.u))) o.p.copy(s.u); }
        }
        o.h.applyAxisAngle(o.p, Math.sin(time * 0.3 + o.seed * 40) * 0.12 * dt);
        o.h.addScaledVector(o.p, -o.h.dot(o.p)).normalize();
        s.x.crossVectors(o.p, o.h);
        let up = 0, pitch = 0;
        if (k.species === 'whale') {
          const rate = 0.16, beat = (time * rate + o.seed) % 1, t = beat / 0.42;
          if (t < 1) { up = Math.sin(t * Math.PI) * 0.062 - 0.012; pitch = Math.cos(t * Math.PI) * 0.95; } else { up = -0.0045 - 0.006 * (0.5 - 0.5 * Math.cos((t - 1) * 9)); }
          const was = (o as One & { t?: number }).t ?? t; (o as One & { t?: number }).t = t;
          const crossed = (was > 1 && t < 0.2) || (was < 0.93 && t >= 0.93 && t < 1.2);
          if (crossed) splashes.current = [...splashes.current.slice(-(SPLASHES - 1)), { p: o.p.clone().addScaledVector(o.h, t < 0.5 ? 0.02 : 0.03).normalize(), h: o.h.clone(), t: 0, seed: Math.random(), size: o.s * 1.15 }];
        }
        if (k.species === 'flyer') up = 0.05 + 0.012 * Math.sin(time * 0.5 + o.seed * 20) + 0.02 * o.seed;
        s.f.copy(o.h).multiplyScalar(Math.cos(pitch)).addScaledVector(o.p, Math.sin(pitch)); s.u.crossVectors(s.f, s.x);
        let r = rank.get(o)!, tier = 0; while (tier < set.length - 1 && r >= set[tier]!.life.count) r -= set[tier++]!.life.count;
        const set1 = set[tier]!, i = set1.n++;
        s.m.makeBasis(s.x, s.u, s.f).scale(s.z.setScalar(o.s)).setPosition(s.q.copy(o.p).multiplyScalar(1 + up));
        set1.mesh.setMatrixAt(i, s.m); set1.life.setXYZW(i, o.seed, life.w, life.g, o.young); set1.tint.setXYZ(i, ...o.tint);
        if (q === 0 && shade.current) { s.i.makeBasis(s.x, o.p, o.h).scale(s.z.setScalar(o.s)).setPosition(s.q.copy(o.p).multiplyScalar(1.0009)); shade.current.setMatrixAt(n, s.i); }
      });
      for (const x of set) { x.mesh.count = x.n; x.mesh.instanceMatrix.needsUpdate = true; x.life.needsUpdate = true; x.tint.needsUpdate = true; }
      if (q === 0 && shade.current) { shade.current.count = list.length; shade.current.instanceMatrix.needsUpdate = true; }
    });
    // splashes
    splashes.current = splashes.current.filter((x) => (x.t += dt / 2.6) < 1);
    let d = 0;
    splashes.current.forEach((x, i) => {
      s.x.crossVectors(x.p, x.h);
      s.m.makeBasis(s.x, x.p, x.h).scale(s.z.setScalar(x.size * 1.15)).setPosition(s.q.copy(x.p).multiplyScalar(1.0008));
      foam.current!.setMatrixAt(i, s.m); (foam.current!.geometry.getAttribute('aSplash') as THREE.InstancedBufferAttribute).setXY(i, x.t, x.seed);
      const age = x.t * 2.6;
      for (let j = 0; j < DROPS; j++) {
        const r = (n: number) => { const v = Math.sin((x.seed * 91 + j) * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
        const speed = 0.030 + 0.045 * r(1), high = speed * age - 0.045 * age * age; if (high < 0) continue;
        const a = r(2) * 6.283, out = x.size * (0.18 + 0.12 * r(3)) + (0.010 + 0.020 * r(4)) * age;
        s.q.copy(x.p).multiplyScalar(1 + high).addScaledVector(s.x, Math.cos(a) * out).addScaledVector(x.h, Math.sin(a) * out);
        s.m.makeScale(1, 1, 1).scale(s.z.setScalar((0.0003 + 0.0011 * r(5) * r(5) * r(5)) * (1 - age * 0.25))).setPosition(s.q); drops.current!.setMatrixAt(d++, s.m);
      }
    });
    foam.current!.count = splashes.current.length; foam.current!.instanceMatrix.needsUpdate = true; foam.current!.geometry.getAttribute('aSplash').needsUpdate = true;
    drops.current!.count = d; drops.current!.instanceMatrix.needsUpdate = true;

    // A low camera, held on one creature: the one that makes the best picture.
    if (!w.__low) { w.__pick = undefined; return; }
    const low = w.__low, list = herd.current.all[low.kind]!, mat = spin.current.matrixWorld, mid = outer.current.position;
    const day = (o: One) => { const at = o.p.clone().applyMatrix4(mat); return at.clone().sub(mid).normalize().dot(at.clone().negate().normalize()); };
    const place = (o: One) => {
      const at = o.p.clone().applyMatrix4(mat), up = at.clone().sub(mid).normalize(), sun = at.clone().negate().normalize();
      return { at, up, back: sun.addScaledVector(up, -sun.dot(up)).normalize().applyAxisAngle(up, low.side) };
    };
    if (!w.__pick) {
      const score = (o: One) => {
        const { up, back } = place(o); const h = o.h.clone().transformDirection(mat); void up;
        const t = (o as One & { t?: number }).t ?? 2;
        const light = day(o);
        return (low.night ? (light < -0.12 && light > -0.6 ? 2 : -9) : light > 0.3 && light < 0.85 ? 2 : -9) + (low.kind === 1 ? -Math.abs(h.dot(back) - 0.3) : h.dot(back) * 1.2) - ground(o.p).cloud * 2.5 + (low.leap ? (t > 0.15 && t < 0.45 ? 3 : -3) : 0) + (low.young ? o.young * 1.5 : -o.young) - ((o as One & { g?: number }).g ?? 0);
      };
      const best = [...list].sort((x, y) => score(y) - score(x))[0]!;
      w.__pick = best;
      if (low.kind < 2) { // stage it: bring this family to a good spot, facing the camera
        const pod = list.filter((o) => o.pod === best.pod), size = KINDS[low.kind]!.size, ok = KINDS[low.kind]!.ok;
        const probe = { ...best, p: new THREE.Vector3() } as One; let top = -1e9; const spot = new THREE.Vector3();
        for (let i = 0; i < 5000; i++) {
          probe.p.randomDirection(); if (Math.abs(probe.p.y) > 0.7 || !ok(ground(probe.p))) continue;
          const light = day(probe); const want = low.night ? -0.3 : 0.6; if (Math.abs(light - want) > 0.16) continue;
          let room = 0, cloud = 0; for (let j = 0; j < 10; j++) { const c = probe.p.clone().addScaledVector(new THREE.Vector3().randomDirection(), size * 5).normalize(); const g = ground(c); room += ok(g) ? 1 : 0; cloud += g.cloud; }
          const v = room - cloud * 1.6 - Math.abs(light - want) * 4; if (v > top) { top = v; spot.copy(probe.p); }
        }
        best.p.copy(spot);
        const face = place(best).back.transformDirection(new THREE.Matrix4().copy(mat).invert()), right = new THREE.Vector3().crossVectors(spot, face).normalize();
        const seats = low.kind === 1 ? [[0, 0], [-2.8, -2.6], [3.0, -3.8]] : [[0, 0], [-1.75, -0.9], [1.9, -1.3], [-3.4, -2.4], [0.2, -2.7], [3.7, -2.9], [-1.0, 0.85], [1.35, 0.75]];
        const order = low.kind === 1 ? pod : [...pod.filter((o) => !o.young), ...pod.filter((o) => o.young)];
        if (low.kind === 0 && best.young) { const i = order.indexOf(best); [order[0], order[i]] = [order[i]!, order[0]!]; } else order.sort((x, y) => (y === best ? 1 : 0) - (x === best ? 1 : 0));
        order.forEach((o, i) => {
          const [r, f] = seats[i % seats.length]!; o.p.copy(spot).addScaledVector(right, r! * size).addScaledVector(face, f! * size).normalize();
          o.h.copy(face).applyAxisAngle(o.p, low.kind === 1 ? 1.15 + i * 0.1 : (o.seed - 0.5) * 1.9 + (i === 3 || i === 5 ? (r! > 0 ? -1 : 1) * 1.1 : 0)); o.h.addScaledVector(o.p, -o.h.dot(o.p)).normalize();
          o.graze = i === 3 || i === 5 ? 1 : 0; o.walk = i === 2 || i === 4 ? 1 : 0; o.until = 4; (o as One & { g?: number }).g = o.graze;
          if (low.kind === 1) o.seed = (((i === 0 ? 0.42 * 0.30 : 0.42 * (0.12 + 0.6 * i)) - time * 0.16) % 1 + 1) % 1;
        });
      }
    }
    const { at, up, back } = place(w.__pick!);
    camera.up.copy(up);
    camera.position.copy(at).addScaledVector(back, low.back * b.radius).addScaledVector(up, low.up * b.radius);
    w.__held = camera.position.clone();
    camera.lookAt(at.clone().addScaledVector(up, low.aim * b.radius));
    (camera as THREE.PerspectiveCamera).near = 0.004; (camera as THREE.PerspectiveCamera).clearViewOffset(); camera.updateProjectionMatrix(); camera.updateMatrixWorld(); (window as unknown as { __ready: number }).__ready++;
  }, -0.5);
  const foamGeo = useMemo(() => { const g = flat.clone(); g.setAttribute('aSplash', new THREE.InstancedBufferAttribute(new Float32Array(SPLASHES * 2), 2)); return g; }, []);
  return <group ref={outer}><group ref={spin}>
    {sets.flatMap((x, i) => x.map((t, j) => <primitive key={`${i}-${j}`} object={t.mesh} />))}
    <instancedMesh ref={shade} args={[disc, shadeMat, 56]} frustumCulled={false} raycast={() => null} />
    <instancedMesh ref={foam} args={[foamGeo, foamMat, SPLASHES]} frustumCulled={false} raycast={() => null} />
    <instancedMesh ref={drops} args={[dropGeo, dropMat, SPLASHES * DROPS]} frustumCulled={false} raycast={() => null} />
  </group></group>;
}
