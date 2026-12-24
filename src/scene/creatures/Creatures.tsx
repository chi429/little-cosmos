import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { createCoat, dress } from '../../creatures/coat';
import { eggLook, lookFor } from '../../creatures/looks';
import { bodyFor } from '../../creatures/workshop';
import { CREATURES, KINDS, MAX_FAMILIES, belongs, dwellers } from '../../simulation/creatures';
import { grounds } from '../../simulation/ground';
import { hatching, stirring } from '../../simulation/hatching';
import { AWAKE_SECONDS, ROCK_SECONDS, herds, showing, type Animal } from '../../simulation/herds';
import { isSpringy, kick } from '../../simulation/moves';
import { hasGround } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import type { Creature, Planet } from '../../types/planet';
import { clamp, smoothstep } from '../../utils/math';
import { drawnRatio, pixelAt } from '../lens';
import { drawOnce } from '../prepare';
import { sharedUniforms } from '../shared';
import { seaUniforms } from '../planets/billows';
import { intoWorld, ontoLand } from '../planets/touch';
import { PART, createEggMaterial, createHaloMaterial, eggGeometry, eggSize } from './eggs';
import { ROWS } from './rows';
import { DROPS, SPLASHES, SPLASH_SECONDS, createFoamMaterial, createShadeMaterial, splashes } from './water';

/** How large each is, in its own units. */
const TALL: Record<Creature, number> = { grazer: 1.7, whale: 2.4, flyer: 2, ray: 2.2, petal: 1.9, firefly: 1, beetle: 1.4, skywhale: 3.8 };
/** Those whose eggs float, and who cast no shadow on the water or the clouds they are in. */
const AFLOAT: ReadonlySet<Creature> = new Set(['whale', 'ray', 'skywhale']);
/** Those whose shadows fall some way below them. */
const ALOFT: ReadonlySet<Creature> = new Set(['flyer', 'petal']);

/** Everybody who may be needed before long, those on the world being visited first. */
function wantedKinds({ planets, selectedId }: { planets: readonly Planet[]; selectedId: string | null }) {
  const kinds = new Set<Creature>();
  for (const p of [...planets].sort((a, b) => Number(b.id === selectedId) - Number(a.id === selectedId))) {
    p.nests?.forEach((n) => belongs(n.kind, p.type) && kinds.add(n.kind));
    if (p.life > 0 || p.id === selectedId && !hasGround(p.type)) dwellers(p.type).forEach((k) => kinds.add(k));
  }
  return [...kinds].join();
}
const CROWD = CREATURES.reduce((n, k) => n + KINDS[k].many * MAX_FAMILIES, 0);
/** An egg looks for somebody to find it from this small, and no longer needs to at this size, in pixels. */
const HALO_FADES = [26, 70] as const;

const patch = new THREE.PlaneGeometry(1.25, 1.9).rotateX(-Math.PI / 2);
const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
const drop = new THREE.IcosahedronGeometry(1, 1);
const dropMaterial = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8 });
const WATER = new THREE.Color('#cfeaff');
const instanced = (count: number, size: number) => new THREE.InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
const still = (mesh: THREE.InstancedMesh | THREE.Points) => { mesh.frustumCulled = false; mesh.raycast = () => {}; mesh.visible = false; return mesh; };
const crowd = <T extends Record<string, number>>(base: THREE.BufferGeometry, material: THREE.Material, count: number, parts: T) => {
  const geometry = base.clone();
  const own = Object.fromEntries(Object.entries(parts).map(([name, size]) => [name, instanced(count, size)])) as Record<keyof T, THREE.InstancedBufferAttribute>;
  for (const [name, a] of Object.entries(own)) geometry.setAttribute(name, a);
  const mesh = still(new THREE.InstancedMesh(geometry, material, count)) as THREE.InstancedMesh;
  mesh.count = 0;
  return { mesh, own, n: 0 };
};
const send = ({ mesh, own, n }: ReturnType<typeof crowd>) => {
  mesh.count = n;
  mesh.visible = n > 0;
  if (!n) return;
  mesh.instanceMatrix.needsUpdate = true;
  for (const a of Object.values(own)) a.needsUpdate = true;
};

/** Stands in for a body until it has been sculpted. It is described the same way, so that its shaders can be got ready. */
const blank = (() => {
  const g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['aOpen', 1], ['aEye', 1], ['aMats', 4], ['aBones', 4], ['aShell', 1]] as const)
    g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(size * 3), size));
  g.setIndex([0, 1, 2]);
  return g;
})();

/** Everyone who lives on the world being visited, and their eggs. */
export function Creatures() {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const outer = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Group>(null);
  // Nobody needs sculpting until there is somewhere for them to live.
  const wanted = useUniverse(wantedKinds);
  const dressed = useRef('');

  const sets = useMemo(() => CREATURES.map((kind) => ROWS[low ? 'low' : 'high'][kind].map((row) => {
    const material = createCoat(kind, lookFor(kind, 'ocean'), kind === 'skywhale' ? { ...sharedUniforms, ...seaUniforms } : sharedUniforms, row.shells > 0);
    return { ...crowd(blank, material, row.most, { aLife: 4, aTint: 3, aForm: 4, aLight: 4 }), kind, row, material, ready: false };
  })), [low]);
  const rest = useMemo(() => {
    const eggs = createEggMaterial();
    const halos = new THREE.BufferGeometry();
    const lights = { position: new THREE.BufferAttribute(new Float32Array(CROWD * 3), 3), aLight: new THREE.BufferAttribute(new Float32Array(CROWD * 4), 4), aWide: new THREE.BufferAttribute(new Float32Array(CROWD), 1) };
    for (const [name, a] of Object.entries(lights)) halos.setAttribute(name, a);
    const drops = crowd(drop, dropMaterial, SPLASHES * DROPS, {});
    drops.mesh.setColorAt(0, WATER);
    return {
      eggs, shell: crowd(eggGeometry, eggs, CROWD * 2, { aEgg: 4, aShell: 3, aFreckle: 3, aGlow: 4 }),
      shade: crowd(patch, createShadeMaterial(), CROWD, { aShade: 2 }),
      foam: crowd(flat, createFoamMaterial(), SPLASHES, { aSplash: 2 }), drops,
      halo: still(new THREE.Points(halos, createHaloMaterial())) as THREE.Points, lights,
    };
  }, []);
  const s = useMemo(() => ({
    m: new THREE.Matrix4(), x: new THREE.Vector3(), p: new THREE.Vector3(), h: new THREE.Vector3(), f: new THREE.Vector3(), u: new THREE.Vector3(), q: new THREE.Vector3(), z: new THREE.Vector3(),
    eye: new THREE.Vector3(), ahead: new THREE.Vector3(), c: new THREE.Color(), looks: null as null | Record<Creature, { shell: THREE.Color; freckle: THREE.Color; glow: THREE.Color }>,
  }), []);

  const fresh = useRef<THREE.InstancedMesh[]>([]);
  useEffect(() => {
    let gone = false;
    const kinds = wanted ? wanted.split(',') as Creature[] : [];
    // From furthest to closest: the plainest are quickest to make, and will do for the rest until those are ready.
    for (const set of kinds.flatMap((kind) => [...sets[CREATURES.indexOf(kind)]!].reverse())) if (!set.ready) void bodyFor({ kind: set.kind, cell: set.row.cell, shells: set.row.shells }).then((body) => {
      if (gone || set.ready) return;
      const geometry = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(body.attributes)) geometry.setAttribute(name, a);
      for (const [name, a] of Object.entries(set.own)) geometry.setAttribute(name, a);
      geometry.setIndex(body.index);
      set.mesh.geometry.dispose();
      set.mesh.geometry = geometry;
      (set.material.uniforms.uEye!.value as THREE.Vector3).set(...(body.userData.eye as [number, number, number]));
      set.ready = true;
      fresh.current.push(set.mesh);
    });
    return () => { gone = true; };
  }, [wanted, sets]);
  useEffect(() => () => { for (const set of sets.flat()) { set.mesh.geometry.dispose(); set.material.dispose(); set.mesh.dispose(); } }, [sets]);

  useFrame(({ camera, size, viewport }, raw) => {
    // Handing a body to the graphics card takes a moment, so it is done one at a time and before anybody needs it.
    const made = fresh.current.shift();
    if (made) drawOnce(gl, camera, low ? 'screen' : 'glow', made);

    const all = sets.flat();
    const { shell, shade, foam, drops, halo, lights, eggs } = rest;
    for (const x of [...all, shell, shade, foam, drops]) x.n = 0;
    const b = herds.planetId ? runtime.bodies.get(herds.planetId) : undefined;
    const planet = b && useUniverse.getState().planets.find((p) => p.id === b.id);
    const ground = b && grounds.get(b.id)?.();
    if (!outer.current || !spin.current) return;
    outer.current.visible = !!planet && !!ground;
    if (!b || !planet || !ground) return;

    outer.current.position.set(b.x, b.y, b.z);
    outer.current.rotation.set(b.lean, 0, b.roll);
    outer.current.scale.set(b.radius, b.radius * (1 - planet.flattening), b.radius);
    spin.current.rotation.y = b.spin;
    const world = `${planet.type} ${planet.color}`;
    if (dressed.current !== world || !s.looks) {
      dressed.current = world;
      for (const set of all) dress(set.material, lookFor(set.kind, planet.type, planet.color));
      s.looks = Object.fromEntries(CREATURES.map((k) => [k, Object.fromEntries(Object.entries(eggLook(k, planet.type, planet.color)).map(([n, hex]) => [n, new THREE.Color(hex)]))])) as typeof s.looks;
      const { ground: under, sky } = lookFor(dwellers(planet.type)[0]!, planet.type, planet.color);
      eggs.uniforms.uGround!.value.set(under);
      eggs.uniforms.uSky!.value.set(sky);
    }
    for (const { material } of all) {
      material.uniforms.uCenter!.value.set(b.x, b.y, b.z);
      material.uniforms.uNear!.value = stroll.planetId ? b.radius * 0.05 : 0;
    }
    eggs.uniforms.uCenter!.value.set(b.x, b.y, b.z);
    eggs.uniforms.uNear!.value = stroll.planetId ? b.radius * 0.075 : 0;

    // Where the camera is and which way it looks, in the world's own turning space and radii.
    const eye = ontoLand(b, intoWorld(b, s.eye.copy(camera.position).sub(outer.current.position))).divideScalar(b.radius);
    const ahead = ontoLand(b, intoWorld(b, camera.getWorldDirection(s.ahead)));
    const away = eye.length();
    const horizon = Math.acos(Math.min(1, 1 / away));
    const perPixel = pixelAt(camera, size) / Math.max(1, drawnRatio(viewport.dpr) / viewport.dpr);
    const time = sharedUniforms.uTime.value;
    const looks = s.looks!;
    const moment = hatching.current?.planetId === b.id ? hatching.current : null;

    const seen: { a: Animal; body: number; at: THREE.Vector3; up: THREE.Vector3; px: number; base: number }[] = [];
    let glows = 0;
    for (const a of herds.animals) {
      const show = showing(a);
      s.p.copy(a.at as THREE.Vector3);
      // Nothing beyond the horizon can be seen, nor anything behind the camera.
      if (Math.acos(clamp(s.p.dot(eye) / away, -1, 1)) > horizon + 0.42) continue;
      const { lift, faces } = ground(a.at);
      const base = 1 + lift;
      const long = KINDS[a.kind].size * a.size * TALL[a.kind];
      s.q.copy(s.p).multiplyScalar(base + Math.max(0, a.up)).sub(eye);
      const distance = s.q.length();
      if (s.q.dot(ahead) < -0.09 - long * 0.6) continue;
      const px = long / (distance * perPixel);
      const { h, x } = s;
      // Straight up, unless they are on a slope as flat as the face of a crystal.
      const up = faces ? new THREE.Vector3().copy(faces as THREE.Vector3) : s.p;
      h.copy(a.heading as THREE.Vector3);
      if (faces) h.addScaledVector(up, -h.dot(up)).normalize();
      x.crossVectors(up, h);

      if (show.egg > 0) {
        const tall = eggSize(a) * show.egg;
        const look = looks[a.kind];
        const rock = a.rocked < ROCK_SECONDS ? Math.sin(a.rocked * 15) * 0.3 * Math.pow(1 - a.rocked / ROCK_SECONDS, 1.4) : 0;
        const stir = moment && a.nest === moment.nest && a.young ? stirring(moment.age) : 0;
        // Now and then something moves inside, all by itself.
        const idle = Math.pow(Math.max(0, Math.sin(time * 0.55 + a.seed * 40)), 26) * Math.sin(time * 21) * 0.055;
        const tip = rock + stir * Math.sin(time * 19) * 0.16 + idle + (show.crack && show.crack < 1 ? Math.sin(time * 27) * 0.05 : 0);
        const sway = Math.sin(time * 0.8 + a.seed * 20) * 0.07;
        const floats = AFLOAT.has(a.kind);
        // It rocks on its base, so it leans over the place where it stands.
        s.u.copy(up).addScaledVector(x, Math.sin(tip + (floats ? sway : 0))).addScaledVector(h, floats ? sway * 0.8 : 0.06).normalize();
        s.f.crossVectors(x, s.u).normalize();
        s.x.crossVectors(s.u, s.f);
        const sinks = floats ? -0.24 + Math.sin(time * 1.1 + a.seed * 30) * 0.03 : -0.035;
        s.m.makeBasis(s.x, s.u, s.f).scale(s.z.setScalar(tall)).setPosition(s.q.copy(s.p).multiplyScalar(base).addScaledVector(up, sinks * tall));
        const awake = clamp(stir + (a.rocked < AWAKE_SECONDS ? 0.75 * (1 - a.rocked / AWAKE_SECONDS) : 0) + show.crack * 0.6 + 0.16, 0, 1.4);
        for (const part of show.open > 0 ? [PART.cup, PART.cap] : [PART.whole]) {
          const i = shell.n++;
          shell.mesh.setMatrixAt(i, s.m);
          shell.own.aEgg.setXYZW(i, a.seed, show.crack, show.open, part);
          shell.own.aShell.setXYZ(i, look.shell.r, look.shell.g, look.shell.b);
          shell.own.aFreckle.setXYZ(i, look.freckle.r, look.freckle.g, look.freckle.b);
          shell.own.aGlow.setXYZW(i, look.glow.r, look.glow.g, look.glow.b, awake);
        }
        if (!floats) {
          const i = shade.n++;
          s.m.makeBasis(s.x.crossVectors(up, h), up, h).scale(s.z.set(tall * 0.95, 1, tall * 0.63)).setPosition(s.q.copy(s.p).multiplyScalar(base).addScaledVector(up, 0.0006));
          shade.mesh.setMatrixAt(i, s.m);
          shade.own.aShade.setXY(i, 0.85, 1);
        }
        const large = tall / (distance * perPixel);
        const light = (1 - smoothstep(...HALO_FADES, large)) * show.egg * (a.young ? 1 : 0.35) * (1 - show.open);
        if (light > 0.01 && !stroll.planetId) {
          s.q.copy(s.p).multiplyScalar(base + tall * 0.6);
          s.u.copy(eye).sub(s.q).setLength(tall * 1.5);
          lights.position.setXYZ(glows, s.q.x + s.u.x, s.q.y + s.u.y, s.q.z + s.u.z);
          lights.aLight.setXYZW(glows, look.glow.r, look.glow.g, look.glow.b, light * (0.62 + 0.2 * Math.sin(time * 1.7 + a.seed * 20)));
          lights.aWide.setX(glows++, Math.max(26, large * 3.2));
        }
      }
      if (show.body > 0 && !(a.kind === 'skywhale' && a.under > 0.99)) seen.push({ a, body: show.body, at: s.p.clone(), up: up.clone(), px, base });
      if (a.kind === 'firefly' && show.body > 0 && a.shine > 0.03) {
        // From any distance there is nothing to see of a firefly but its light.
        s.q.copy(s.p).multiplyScalar(base + a.up).addScaledVector(h, -long * 0.25);
        const { glow } = looks[a.kind];
        lights.position.setXYZ(glows, s.q.x, s.q.y, s.q.z);
        lights.aLight.setXYZW(glows, glow.r, glow.g, glow.b, a.shine * Math.min(1, show.body) * 0.95);
        lights.aWide.setX(glows++, -Math.max(5, px * 2.6));
      }
    }

    seen.sort((m, n) => n.px - m.px);
    for (const { a, body, at, up, px, base } of seen) {
      const rows = sets[CREATURES.indexOf(a.kind)]!;
      const set = rows.find((r) => r.ready && px >= r.row.from && r.n < r.row.most) ?? rows.find((r) => r.ready && r.n < r.row.most);
      const big = KINDS[a.kind].size * a.size * body;
      const { h, x, u, f } = s;
      h.copy(a.heading as THREE.Vector3);
      if (up !== at) h.addScaledVector(up, -h.dot(up)).normalize();
      x.crossVectors(up, h);
      f.copy(h).multiplyScalar(Math.cos(a.pitch)).addScaledVector(up, Math.sin(a.pitch));
      u.crossVectors(f, x);
      if (a.bank) { u.applyAxisAngle(f, a.bank); s.q.copy(x).applyAxisAngle(f, a.bank); } else s.q.copy(x);
      if (set) {
        const i = set.n++;
        const [grand, dark, pale] = a.light;
        s.m.makeBasis(s.q, u, f).scale(s.z.setScalar(big)).setPosition(s.p.copy(at).multiplyScalar(base).addScaledVector(up, a.up));
        set.mesh.setMatrixAt(i, s.m);
        set.own.aLife.setXYZW(i, a.seed, isSpringy(a) && a.stride < 1 ? 1 : a.walk, a.kind === 'grazer' ? a.graze : a.shine, a.young ? 1 : 0);
        set.own.aTint.setXYZ(i, ...a.tint);
        set.own.aForm.setXYZW(i, ...a.form);
        set.own.aLight.setXYZW(i, grand, dark, pale, a.kind === 'ray' || a.kind === 'skywhale' ? a.under : kick(a));
      }
      if (AFLOAT.has(a.kind) || a.kind === 'firefly') continue;
      const i = shade.n++;
      const air = ALOFT.has(a.kind) ? clamp(a.up / big, 0, 1) : 0;
      const wide = (air ? big * 1.5 : big * (1 - 0.35 * clamp(a.up * 60, 0, 1))) * (1 + 0.45 * a.form[1]);
      s.m.makeBasis(x, up, h).scale(s.z.set(wide, 1, wide * (air ? 0.7 : 1))).setPosition(s.p.copy(at).multiplyScalar(base).addScaledVector(up, 0.0008));
      shade.mesh.setMatrixAt(i, s.m);
      shade.own.aShade.setXY(i, (air ? 0.4 : 1) * Math.min(1, body) * (1 - 0.6 * clamp(a.up * 12, 0, 1) * (air ? 0 : 1)), air);
    }

    splashes.advance(Math.min(raw, 0.05));
    for (const w of splashes.all) {
      const { x, p, h, q } = s;
      p.copy(w.at as THREE.Vector3);
      h.copy(w.heading as THREE.Vector3);
      x.crossVectors(p, h);
      const base = 1 + ground(w.at).lift;
      if (!w.sparks) {
        const i = foam.n++;
        s.m.makeBasis(x, p, h).scale(s.z.setScalar(w.size * 1.15)).setPosition(q.copy(p).multiplyScalar(base + 0.0008));
        foam.mesh.setMatrixAt(i, s.m);
        foam.own.aSplash.setXY(i, w.t, w.seed);
      }
      const age = w.t * SPLASH_SECONDS;
      // Somebody small throws up less water, and it falls back sooner.
      const heavy = clamp(w.size / 0.045, 0.3, 1);
      const any = (j: number, n: number) => { const v = Math.sin((w.seed * 91 + j) * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
      for (let j = 0; j < (w.sparks ? 22 : DROPS); j++) {
        // Water falls back; sparks drift up and go out.
        const high = w.sparks ? w.size * (0.5 + any(j, 1) * 0.5) + (0.006 + 0.012 * any(j, 1)) * age : (0.03 + 0.045 * any(j, 1)) * heavy * age - 0.045 * age * age;
        if (high < 0) continue;
        const round = any(j, 2) * Math.PI * 2 + (w.sparks ? age * 0.8 : 0);
        const out = w.sparks ? w.size * (0.2 + 0.5 * any(j, 3)) + 0.008 * any(j, 4) * age : w.size * (0.18 + 0.12 * any(j, 3)) + (0.01 + 0.02 * any(j, 4)) * heavy * age;
        const large = w.sparks ? (0.0005 + 0.0007 * any(j, 5)) * Math.sin(Math.PI * Math.min(1, w.t * 1.05)) : (0.0003 + 0.0011 * any(j, 5) ** 3) * heavy * (1 - age * 0.25);
        const i = drops.n++;
        q.copy(p).multiplyScalar(base + high).addScaledVector(x, Math.cos(round) * out).addScaledVector(h, Math.sin(round) * out);
        drops.mesh.setMatrixAt(i, s.m.makeScale(large, large, large).setPosition(q));
        drops.mesh.setColorAt(i, w.sparks ?? WATER);
      }
    }
    if (drops.n) drops.mesh.instanceColor!.needsUpdate = true;
    for (const x of [...all, shell, shade, foam, drops]) send(x);
    halo.visible = glows > 0;
    halo.geometry.setDrawRange(0, glows);
    if (glows) for (const a of Object.values(lights)) a.needsUpdate = true;
  });

  return (
    <group ref={outer} visible={false}>
      <group ref={spin} name="creatures">
        {sets.flat().map((set, i) => <primitive key={`${low} ${i}`} object={set.mesh} renderOrder={set.kind === 'skywhale' ? 1 : 0} />)}
        <primitive object={rest.shade.mesh} renderOrder={1} />
        <primitive object={rest.foam.mesh} renderOrder={1} />
        <primitive object={rest.shell.mesh} />
        <primitive object={rest.drops.mesh} renderOrder={2} />
        <primitive object={rest.halo} renderOrder={3} />
      </group>
    </group>
  );
}
