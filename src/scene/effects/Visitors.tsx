import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { arriveVisitor, leaveVisitor } from '../../app/actions';
import { sound } from '../../audio/engine';
import { CORONA_VERTEX } from '../../shaders/space';
import {
  COMA_FRAGMENT, DUST_TAIL_FRAGMENT, GAS_TAIL_FRAGMENT, LOST_FRAGMENT, LOST_VERTEX, METEOR_FRAGMENT, METEOR_VERTEX, TAIL_VERTEX,
} from '../../shaders/visitors';
import { THROWN_SLOTS, boil, thrown } from '../../simulation/comets';
import { eclipses, shadowsOn } from '../../simulation/eclipse';
import { moonMotion } from '../../simulation/moons';
import { runtime } from '../../simulation/runtime';
import { LOST_WORLD_RADIUS, skyFor, visitors, type Visitor } from '../../simulation/visitors';
import { frameFor } from '../../simulation/wallpaper';
import { wrecks } from '../../simulation/wreck';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUi, type Insets } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
import { clamp } from '../../utils/math';
import { framedPaper, pixelAt } from '../lens';
import { quad, sharedUniforms, sphereHigh, sphereLow } from '../shared';
import { glint, sighting } from '../sighting';

const additive = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const;
/** Pixels, at least, across the thinnest things here, so they never crawl or vanish. */
const THIN = 0.8;

/** A strip from the head (x = 0) to the tip (x = 1), one either side of the middle. */
const ribbon = (() => {
  const steps = 72;
  const position = new Float32Array((steps + 1) * 6);
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    position.set([i / steps, -1, 0, i / steps, 1, 0], i * 6);
    if (i < steps) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setIndex(index);
  return g;
})();

/** Decides what comes and when. Runs before the camera, which may be following it. */
function Schedule() {
  useFrame((_, raw) => {
    const real = Math.min(raw, 0.1);
    const { planets, paused, speed, selectedId } = useUniverse.getState();
    const ui = useUi.getState();
    // Holding still for a picture, but not quite.
    const pace = paused ? 0 : speed * (ui.photo ? 0.3 : 1);
    thrown.advance(real * Math.min(pace, 1.5), real, runtime.starRadius);
    if (visitors.current?.planetId && !runtime.bodies.has(visitors.current.planetId)) visitors.leave();
    const quiet = !!ui.dialog || ui.spectacle || ui.photo || ui.sculpting || ui.down || ui.throwing || ui.view === 'sizes' || ui.realSizes || !!eclipses.lining || !!wrecks.current
      || !!moonMotion.pulling || ui.tuningOrbit || ui.tuningTilt || ui.moon !== null || thrown.comets.length > 0;
    visitors.advance(real, pace, { quiet, sky: skyFor(planets, selectedId), starRadius: runtime.starRadius });
    // Covers one that left with its world, or with a universe that has been replaced, too.
    if ((visitors.current?.id ?? null) !== (ui.visitor?.id ?? null)) {
      if (ui.visitor) leaveVisitor();
      if (visitors.current) arriveVisitor();
    }
  }, -2.5);
  return null;
}

type Source = () => { at: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number }; shine: number; scale: number; seed: number } | null;

/** A comet: a small bright head, a straight blue tail of gas and a curved pale one of dust. */
function Comet({ source }: { source: Source }) {
  const group = useRef<THREE.Group>(null);
  const head = useRef<THREE.Mesh>(null);
  const { shared, gas, dust, coma } = useMemo(() => {
    const shared = {
      uTime: sharedUniforms.uTime, uDirect: sharedUniforms.uDirect, uSun: sharedUniforms.uSun,
      uHead: { value: new THREE.Vector3() }, uAway: { value: new THREE.Vector3(1, 0, 0) }, uShine: { value: 0 }, uSeed: { value: 0 }, uMin: { value: 0 },
    };
    const own = () => ({ uLag: { value: new THREE.Vector3() }, uLength: { value: 1 }, uMouth: { value: 0.1 }, uSpread: { value: 1 }, uFlare: { value: 1 } });
    return {
      shared,
      gas: new THREE.ShaderMaterial({ vertexShader: TAIL_VERTEX, fragmentShader: GAS_TAIL_FRAGMENT, uniforms: { ...shared, ...own() }, side: THREE.DoubleSide, ...additive }),
      dust: new THREE.ShaderMaterial({ vertexShader: TAIL_VERTEX, fragmentShader: DUST_TAIL_FRAGMENT, uniforms: { ...shared, ...own() }, side: THREE.DoubleSide, ...additive }),
      coma: new THREE.ShaderMaterial({ vertexShader: CORONA_VERTEX, fragmentShader: COMA_FRAGMENT, uniforms: { ...shared, uSize: { value: 1 } }, ...additive }),
    };
  }, []);
  useEffect(() => () => { gas.dispose(); dust.dispose(); coma.dispose(); }, [gas, dust, coma]);
  const lag = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera, size }) => {
    const c = source();
    if (!group.current || !head.current) return;
    group.current.visible = !!c && c.shine > 0.002;
    if (!c) return;
    const { at, velocity: v, scale } = c;
    const away = Math.hypot(at.x, at.y, at.z) || 1;
    // Tails are as long as the star makes them.
    const grown = boil(away / scale);
    shared.uHead.value.set(at.x, at.y, at.z);
    shared.uAway.value.set(at.x, at.y, at.z).divideScalar(away);
    shared.uShine.value = c.shine * (0.35 + 0.65 * grown);
    shared.uSeed.value = c.seed;
    shared.uMin.value = pixelAt(camera, size) * THIN;
    // Dust is slower to be blown away, so it trails back along the path.
    const speed = Math.hypot(v.x, v.y, v.z) / scale;
    lag.set(-v.x, -v.y, -v.z);
    if (lag.lengthSq() > 1e-8) lag.normalize();
    lag.addScaledVector(shared.uAway.value, -lag.dot(shared.uAway.value)).multiplyScalar(clamp(0.28 + speed * 0.05, 0, 0.95));
    const g = gas.uniforms;
    g.uLength!.value = 15 * grown * scale;
    g.uMouth!.value = 0.13 * scale;
    g.uSpread!.value = 1.15 * grown * scale;
    g.uFlare!.value = 0.85;
    g.uLag!.value.copy(lag).multiplyScalar(0.06);
    const d = dust.uniforms;
    d.uLength!.value = 10.5 * grown * scale;
    d.uMouth!.value = 0.2 * scale;
    d.uSpread!.value = 2.5 * grown * scale;
    d.uFlare!.value = 0.8;
    d.uLag!.value.copy(lag);
    head.current.position.set(at.x, at.y, at.z);
    // From far off, the head stays a point of light.
    coma.uniforms.uSize!.value = Math.max(3.4 * scale * (0.6 + 0.4 * grown), pixelAt(camera, size) * camera.position.distanceTo(head.current.position) * 34);
  });

  return (
    <group ref={group} visible={false}>
      <mesh geometry={ribbon} material={dust} frustumCulled={false} raycast={() => null} renderOrder={3} />
      <mesh geometry={ribbon} material={gas} frustumCulled={false} raycast={() => null} renderOrder={3} />
      <mesh ref={head} geometry={quad} material={coma} frustumCulled={false} raycast={() => null} renderOrder={4} />
    </group>
  );
}

const STREAKS = 14;
const streaks = (count: number) => {
  const g = new THREE.InstancedBufferGeometry();
  g.setIndex(ribbon.getIndex()!.clone());
  g.setAttribute('position', ribbon.getAttribute('position').clone());
  for (const [name, n] of [['aFrom', 3], ['aAlong', 3], ['aLife', 4]] as const)
    g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(count * n), n).setUsage(THREE.DynamicDrawUsage));
  // Nothing is falling yet, but even a streak that isn't drawn needs a direction to point in.
  for (let i = 0; i < count; i++) {
    g.getAttribute('aFrom').setXYZ(i, 0, 1, 0);
    g.getAttribute('aAlong').setXYZ(i, 1, 0, 0);
    g.getAttribute('aLife').setXYZW(i, 1, 0.3, 0, 1);
  }
  g.instanceCount = count;
  return g;
};

/** Shooting stars over a world's night side. They all come from one direction, as real showers do. */
function ShootingStars() {
  const mesh = useRef<THREE.Mesh>(null);
  const geometry = useMemo(() => streaks(STREAKS), []);
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: METEOR_VERTEX, fragmentShader: METEOR_FRAGMENT, side: THREE.DoubleSide, ...additive,
      uniforms: { uRadius: { value: 1 }, uMin: { value: 0 }, uDirect: sharedUniforms.uDirect },
    }),
    [],
  );
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  const state = useRef({ visit: 0, next: 0, last: 9, falling: Array.from({ length: STREAKS }, () => ({ age: 1, seconds: 1 })), radiant: new THREE.Vector3() });
  const scratch = useMemo(() => ({ night: new THREE.Vector3(), at: new THREE.Vector3(), along: new THREE.Vector3() }), []);

  useFrame(({ camera, size }, raw) => {
    if (!mesh.current) return;
    const s = state.current;
    const v = visitors.current?.kind === 'meteors' ? visitors.current : null;
    const b = v?.planetId ? runtime.bodies.get(v.planetId) : undefined;
    const { paused } = useUniverse.getState();
    const ui = useUi.getState();
    const dt = paused ? 0 : Math.min(raw, 0.05) * (ui.photo ? 0.3 : 1);
    s.last += dt;
    sighting.meteor = s.last < 1.2;
    mesh.current.visible = !!b;
    if (!v || !b) { s.last = 9; return; }
    const { night, at, along } = scratch;
    night.set(b.x, 0, b.z).normalize();
    if (s.visit !== v.id) {
      s.visit = v.id;
      s.next = 0.6;
      for (const f of s.falling) f.age = 1;
      // Square to the starlight and tipped downwards, so streaks slope across the dark.
      s.radiant.set(-night.z, -0.75, night.x).normalize();
    }
    const from = geometry.getAttribute('aFrom') as THREE.InstancedBufferAttribute;
    const way = geometry.getAttribute('aAlong') as THREE.InstancedBufferAttribute;
    const life = geometry.getAttribute('aLife') as THREE.InstancedBufferAttribute;
    s.next -= dt;
    if (s.next <= 0 && v.shine > 0.3) {
      const free = s.falling.findIndex((f) => f.age >= 1);
      // They come in ones and twos, with a rush in the middle.
      s.next = (0.16 + Math.random() * 1.15) * (1.5 - v.shine * Math.sin((v.age / v.seconds) * Math.PI));
      if (free >= 0) {
        // Somewhere dark. Where the camera is looking from counts double, so that most of them are seen.
        do at.randomDirection(); while (at.dot(night) < 0.22 || (at.dot(along.copy(camera.position).sub(mesh.current.position).normalize()) < 0.15 && Math.random() < 0.8));
        along.copy(s.radiant).addScaledVector(at, -s.radiant.dot(at)).normalize();
        const bright = Math.random() < 0.14 ? 2.1 : 0.7 + Math.random() * 0.6;
        const long = (0.55 + Math.random() * 0.45) * (bright > 2 ? 1.3 : 1);
        at.addScaledVector(along, -long / 2).normalize();
        from.setXYZ(free, at.x, at.y, at.z);
        way.setXYZ(free, along.x, along.y, along.z);
        life.setXYZW(free, 0, long, bright, 1.045 + Math.random() * 0.03);
        s.falling[free] = { age: 0, seconds: (0.95 + Math.random() * 0.5) * (bright > 2 ? 1.6 : 1) };
        from.needsUpdate = way.needsUpdate = true;
        s.last = 0;
        if (ui.view === 'planet' && useUniverse.getState().selectedId === v.planetId && !ui.dialog) sound.meteor(bright > 2);
      }
    }
    s.falling.forEach((f, i) => { f.age = Math.min(1, f.age + dt / f.seconds); life.setX(i, f.age); });
    life.needsUpdate = true;
    mesh.current.position.set(b.x, b.y, b.z);
    mesh.current.scale.setScalar(b.radius);
    material.uniforms.uRadius!.value = b.radius;
    material.uniforms.uMin!.value = pixelAt(camera, size) * THIN;
  });
  return <mesh ref={mesh} geometry={geometry} material={material} visible={false} frustumCulled={false} renderOrder={4} raycast={() => null} />;
}

/** A world that was thrown out of its own system, drifting by in the dark. */
function LostWorld() {
  const low = useIsLowQuality();
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () => new THREE.ShaderMaterial({
      vertexShader: LOST_VERTEX, fragmentShader: LOST_FRAGMENT,
      uniforms: { uTime: sharedUniforms.uTime, uSun: sharedUniforms.uSun, uEncode: sharedUniforms.uEncode, uShine: { value: 0 }, uSeed: { value: 0 } },
    }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    if (!mesh.current) return;
    const v = visitors.current?.kind === 'lost-world' ? visitors.current : null;
    mesh.current.visible = !!v;
    if (!v) return;
    mesh.current.position.set(v.x, v.y, v.z);
    // It grows out of the distance rather than appearing.
    mesh.current.scale.setScalar(runtime.drawn(LOST_WORLD_RADIUS) * (0.05 + 0.95 * v.shine));
    mesh.current.rotation.set(0.35, v.age * 0.045 + v.seed, 0.2);
    material.uniforms.uShine!.value = v.shine;
    material.uniforms.uSeed!.value = v.seed % 60;
  });
  return <mesh ref={mesh} geometry={low ? sphereLow : sphereHigh} material={material} visible={false} frustumCulled={false} raycast={() => null} />;
}

/** Room for the glint and its name. */
const ROOM = { x: 58, top: 40, bottom: 52 };

/** Where the interface leaves space, with room for the glint. Wide panels reach further than the camera cares about. */
const openArea = (width: number, height: number, i: Insets) => ({
  left: (i.left ? 330 : 0) + ROOM.x, right: width - i.right - ROOM.x, top: i.top + ROOM.top, bottom: height - i.bottom - ROOM.bottom,
});

/** Works out what the camera can see, and keeps the glint beside the visitor, or at the edge of the screen nearest to it. */
function Lookout() {
  const { v, sun, view } = useMemo(() => ({ v: new THREE.Vector3(), sun: new THREE.Vector3(), view: new THREE.Vector3() }), []);
  useFrame(({ camera, size }) => {
    const { selectedId } = useUniverse.getState();
    const ui = useUi.getState();
    const pixel = pixelAt(camera, size);
    const project = (at: { x: number; y: number; z: number }) => {
      v.set(at.x, at.y, at.z);
      const away = camera.position.distanceTo(v);
      const ahead = v.applyMatrix4(camera.matrixWorldInverse).z < 0;
      const side = { x: v.x, y: v.y };
      v.applyMatrix4(camera.projectionMatrix);
      return { x: (v.x * 0.5 + 0.5) * size.width, y: (-v.y * 0.5 + 0.5) * size.height, away, ahead, side };
    };
    const paper = framedPaper();
    const edge = paper ? frameFor(paper, size.width, size.height) : { top: 0, right: 0, bottom: 0, left: 0 };
    const inside = (p: { x: number; y: number; ahead: boolean }) =>
      p.ahead && p.x > edge.left && p.x < size.width - edge.right && p.y > edge.top && p.y < size.height - edge.bottom;

    // The chosen world: its shadows, and which side is showing.
    const b = ui.view === 'planet' && selectedId ? runtime.bodies.get(selectedId) : undefined;
    sighting.shadows = 0;
    sighting.dark = false;
    if (b) {
      view.copy(camera.position).sub(v.set(b.x, b.y, b.z)).normalize();
      sun.set(-b.x, 0, -b.z).normalize();
      sighting.dark = view.dot(sun) < 0.1;
      sighting.shadows = shadowsOn(b, moonMotion.of(b.id)).filter(({ at }) => at.x * view.x + at.y * view.y + at.z * view.z > 0.12).length;
    }
    sighting.thrown = thrown.comets.some((c) => thrown.shine(c) > 0.3 && inside(project(c)));

    const it = visitors.current;
    const el = glint.element;
    sighting.visitorShows = false;
    if (!it) { if (el) el.style.opacity = '0'; return; }
    const body = it.kind === 'meteors' ? runtime.bodies.get(it.planetId ?? '') : null;
    if (it.kind === 'meteors' && !body) return;
    const p = project(body ?? it);
    const wide = body ? body.radius : it.kind === 'comet' ? 2.4 : runtime.drawn(LOST_WORLD_RADIUS);
    const px = wide / p.away / pixel;
    Object.assign(sighting.visitor, { x: p.x, y: p.y, px, ahead: p.ahead });
    sighting.visitorShows = it.shine > 0.3 && inside(p) && (it.kind === 'meteors' ? !!b && selectedId === it.planetId && sighting.dark : px > (it.kind === 'comet' ? 5 : 9));
    if (!el) return;

    const area = openArea(size.width, size.height, ui.insets);
    const mid = { x: (area.left + area.right) / 2, y: (area.top + area.bottom) / 2 };
    const clear = p.ahead && p.x > area.left && p.x < area.right && p.y > area.top && p.y < area.bottom;
    let { x, y } = p;
    if (!clear) {
      // Out from the middle towards it, as far as there is room.
      let dx = p.ahead ? p.x - mid.x : p.side.x;
      let dy = p.ahead ? p.y - mid.y : -p.side.y;
      const long = Math.hypot(dx, dy) || 1;
      dx /= long;
      dy /= long;
      const far = Math.min(Math.max(20, area.right - area.left) / 2 / Math.max(Math.abs(dx), 1e-3), Math.max(20, area.bottom - area.top) / 2 / Math.max(Math.abs(dy), 1e-3));
      x = mid.x + dx * far;
      y = mid.y + dy * far;
      el.style.setProperty('--turn', `${Math.atan2(dy, dx).toFixed(3)}rad`);
    }
    el.dataset.edge = String(!clear);
    el.dataset.tiny = String(px < 7);
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -24px)`;
    el.style.opacity = it.shine > 0.08 ? '1' : '0';
  });
  return null;
}

const visiting: Source = () => {
  const v: Visitor | null = visitors.current;
  return v?.kind === 'comet' ? { at: v, velocity: v.velocity, shine: v.shine, scale: 1, seed: v.seed % 50 } : null;
};
const owned = Array.from({ length: THROWN_SLOTS }, (_, slot): Source => () => {
  const c = thrown.comets.find((x) => x.slot === slot);
  return c ? { at: c, velocity: c.velocity, shine: thrown.shine(c), scale: c.scale, seed: (c.id * 7) % 50 } : null;
});

export function Visitors() {
  return (
    <>
      <Schedule />
      <Comet source={visiting} />
      {owned.map((source, i) => <Comet key={i} source={source} />)}
      <ShootingStars />
      <LostWorld />
      <Lookout />
    </>
  );
}
