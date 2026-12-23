import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { OrbitControls as Controls } from 'three-stdlib';
import { beltEdges } from '../simulation/belts';
import { axialTilt, moonLook, moonOrbit, ringOuter, ringScale } from '../simulation/planetFactory';
import { runtime } from '../simulation/runtime';
import { wrecks } from '../simulation/wreck';
import { auToScene } from '../simulation/orbitalPhysics';
import { STAR_INFO, orbitRoom, orbitSize } from '../simulation/stars';
import { useUi, type Insets } from '../store/uiStore';
import { useUniverse, type UniverseState } from '../store/universeStore';
import { clamp, damp, easeInOutCubic } from '../utils/math';

const FOV = 38;
/** One distance for every star, so a giant looks giant and a dwarf looks tiny. */
const STAR_SPAN = Math.max(...Object.values(STAR_INFO).map((s) => s.radius[2])) * 1.1;

/** As far back as the camera goes: enough to see a stretched orbit at 250 AU. */
const MAX_DISTANCE = 460;

const NOTHING_COVERED: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
/** What the interface covers. It fades out completely for the biggest moments. */
const covered = () => (useUi.getState().spectacle ? NOTHING_COVERED : useUi.getState().insets);

const up = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
/** Heading in the same sense as THREE.Spherical's theta. */
const bearingOf = (b: { x: number; z: number }) => Math.atan2(b.x, b.z);
const shortest = (a: number) => ((((a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;

interface Move {
  t: number;
  seconds: number;
  fromTarget: THREE.Vector3;
  from: THREE.Spherical;
  to: THREE.Spherical;
  planetId: string | null;
  /** Bearing of the world from the star when the move was planned. */
  bearing: number;
  /** Already with this world, so `fromTarget` is measured from it and the whole move travels along. */
  riding: boolean;
}

/** How far the outermost world or belt gets from the star. */
const systemReach = ({ planets, belts, star }: Pick<UniverseState, 'planets' | 'belts' | 'star'>) => {
  const room = orbitRoom(star);
  return Math.max(
    auToScene(2.2, room),
    ...planets.map((p) => orbitSize(p, star) * (1 + p.eccentricity) + p.radius * (p.type === 'super-saturn' && p.rings ? ringOuter(p.type) : 1)),
    ...belts.map((b) => beltEdges(b, room)[1]),
  );
};

/** Distance at which the outermost orbit fits the clear part of the screen. */
function systemDistance(width: number, height: number) {
  const { insets } = useUi.getState();
  const reach = systemReach(useUniverse.getState());
  const w = Math.max(200, width - insets.left - insets.right);
  const h = Math.max(200, height - insets.top - insets.bottom);
  const tan = Math.tan((FOV * Math.PI) / 360);
  const byWidth = reach / (tan * (w / height));
  const byHeight = (reach * 0.72) / (tan * (h / height));
  // On tall phones, let the outer orbits run off the sides rather than shrink everything.
  return clamp(Math.max(byHeight, byWidth * (w < h ? 0.82 : 0.86)), 30, MAX_DISTANCE - 40);
}

/** Close enough to watch the star's surface boil. */
function starDistance(width: number, height: number) {
  const { insets: i } = useUi.getState();
  const free = Math.max(130, Math.min(width - i.left - i.right, height - i.top - i.bottom));
  return (STAR_SPAN * height) / (free * 0.86 * Math.tan((FOV * Math.PI) / 360));
}

export function CameraRig() {
  const controls = useRef<Controls>(null);
  const { camera, size } = useThree();
  const move = useRef<Move | null>(null);
  const last = useRef<{ id: string; x: number; z: number } | null>(null);
  const waiting = useRef(false);
  const shift = useRef({ x: 0, y: 0 });
  const target = useRef(new THREE.Vector3());
  const offset = useRef(new THREE.Vector3());
  /** Default overview distance the current view was framed for. */
  const framed = useRef(0);
  /** How much closer or further the camera still has to glide after a resize. */
  const rescale = useRef(1);

  /** Default distance for looking at the star or the whole system. */
  const overview = () => (useUi.getState().view === 'star' ? starDistance : systemDistance)(size.width, size.height);

  const start = (seconds: number) => {
    const c = controls.current;
    if (!c) return;
    const { view, moon, spectacle } = useUi.getState();
    const { selectedId } = useUniverse.getState();
    const b = view === 'planet' && selectedId ? runtime.bodies.get(selectedId) : undefined;
    // A world created this instant has no position yet; go as soon as it does.
    waiting.current = view === 'planet' && !!selectedId && !b;
    if (waiting.current) return;
    rescale.current = 1;
    const from = new THREE.Spherical().setFromVector3(camera.position.clone().sub(c.target));
    let to: THREE.Spherical;
    if (b) {
      const planet = useUniverse.getState().planets.find((p) => p.id === selectedId);
      // Sunlit side, turned towards the terminator so the world keeps its volume.
      const sun = new THREE.Vector3(-b.x, 0, -b.z).normalize();
      const offset = sun.applyAxisAngle(up, 0.92).setY(planet?.rings ? 0.42 : 0.3).normalize();
      if (planet?.rings) {
        // Rise clear of the ring plane; seen edge-on, rings all but vanish.
        const { lean, roll } = axialTilt(planet);
        const pole = up.clone().applyEuler(new THREE.Euler(lean, 0, roll));
        const height = offset.dot(pole);
        const clear = spectacle ? 0.56 : 0.38;
        if (Math.abs(height) < clear) offset.addScaledVector(pole, clear - height).normalize();
      }
      // Fill most of the space the interface leaves, whatever its shape.
      const i = covered();
      const free = Math.max(130, Math.min(size.width - i.left - i.right, size.height - i.top - i.bottom));
      let span = planet?.rings ? 2.15 * ringScale(planet) : 1.16;
      if (planet && moon !== null && moon < planet.moons)
        span = Math.max(span, moonOrbit(planet, moon) + moonLook(planet, moon).size);
      const reach = b.radius * span;
      const fit = (reach * size.height) / (free * 0.86 * Math.tan((FOV * Math.PI) / 360));
      to = new THREE.Spherical().setFromVector3(offset.multiplyScalar(Math.min(fit, 70)));
    } else {
      framed.current = overview();
      to = new THREE.Spherical(framed.current, 1.1, from.theta);
    }
    // Take the short way round, and never swing far while there is something to watch.
    const swing = shortest(to.theta - from.theta);
    to.theta = from.theta + (spectacle ? clamp(swing, -0.7, 0.7) : swing);
    const riding = !!b && (last.current?.id === b.id || move.current?.planetId === b.id);
    const fromTarget = c.target.clone();
    if (b && riding) fromTarget.sub(new THREE.Vector3(b.x, 0, b.z));
    move.current = { t: 0, seconds, fromTarget, from, to, planetId: b ? selectedId : null, bearing: b ? bearingOf(b) : 0, riding };
    last.current = null;
  };

  /** Fit the space there is now, keeping the angle and zoom the player chose. */
  const reframe = () => {
    const fit = overview();
    if (framed.current) rescale.current *= fit / framed.current;
    framed.current = fit;
  };

  const nonce = useUi((s) => s.viewNonce);
  const view = useUi((s) => s.view);
  const count = useUniverse((s) => s.planets.length);
  const introOpen = useUi((s) => s.dialog === 'intro');
  const cinematic = useUi((s) => s.dialog === 'intro' || s.dialog === 'complete');
  const insets = useUi((s) => s.insets);
  const moon = useUi((s) => s.moon);
  const spectacle = useUi((s) => s.spectacle);
  // Coarse, so the overview only reframes when the system has clearly grown or shrunk.
  const reach = useUniverse((s) => Math.round(systemReach(s) / 2));

  useEffect(() => start(nonce === 0 ? 3.2 : 1.7), [nonce]); // eslint-disable-line
  useEffect(() => { if (!introOpen && useUi.getState().view === 'system') start(2.4); }, [introOpen]); // eslint-disable-line
  useEffect(() => { if (useUi.getState().view === 'planet') start(1.4); }, [moon]); // eslint-disable-line
  // Glide back to take in the whole ring; after the moon effect, so this move wins.
  const seen = useRef(false);
  useEffect(() => {
    if (spectacle || seen.current) { if (useUi.getState().view === 'planet') start(spectacle ? 6 : 1.8); }
    seen.current = spectacle;
  }, [spectacle]); // eslint-disable-line
  // Step back to the overview when the number of worlds changes.
  useEffect(() => {
    if (useUi.getState().view !== 'planet') start(1.2);
    else if (move.current) start(1.7);
  }, [count]); // eslint-disable-line
  // When the free space changes, a flight sets off again for the right place, but a resting camera must not:
  // the rise in a flight would make the whole system bounce on every resize.
  useEffect(() => {
    if (move.current) start(useUi.getState().view === 'planet' ? 1.7 : 1.2);
    else if (useUi.getState().view !== 'planet') reframe();
  }, [size.width, size.height, insets]); // eslint-disable-line
  useEffect(() => { if (useUi.getState().view === 'system') start(1.2); }, [reach]); // eslint-disable-line

  useFrame((_, rawDt) => {
    const c = controls.current;
    if (!c) return;
    const dt = Math.min(rawDt, 0.05);
    if (waiting.current) start(1.7);
    const m = move.current;

    if (m) {
      m.t = Math.min(1, m.t + dt / m.seconds);
      const k = easeInOutCubic(m.t);
      const b = m.planetId ? runtime.bodies.get(m.planetId) : null;
      if (m.planetId && !b) {
        move.current = null;
      } else {
        target.current.set(b?.x ?? 0, 0, b?.z ?? 0);
        const turned = b ? shortest(bearingOf(b) - m.bearing) : 0;
        // Rise slightly mid-flight so long moves arc instead of sliding.
        const arc = Math.sin(k * Math.PI) * 0.14;
        const s = new THREE.Spherical(
          Math.exp(THREE.MathUtils.lerp(Math.log(m.from.radius), Math.log(m.to.radius), k)),
          clamp(THREE.MathUtils.lerp(m.from.phi, m.to.phi, k) - arc, 0.1, 1.54),
          THREE.MathUtils.lerp(m.from.theta + (m.riding ? turned : 0), m.to.theta + turned, k),
        );
        // Turn towards the subject as fast as the view closes in, so it stays on screen throughout.
        const zoom = m.from.radius - m.to.radius;
        const left = Math.abs(zoom) > 0.01 ? (s.radius - m.to.radius) / zoom : 1 - k;
        if (m.riding) c.target.copy(m.fromTarget).multiplyScalar(left).add(target.current);
        else c.target.lerpVectors(target.current, m.fromTarget, left);
        camera.position.setFromSpherical(s).add(c.target);
        camera.lookAt(c.target); // the controls are off during a move, so they won't
        if (m.t >= 1) {
          move.current = null;
          last.current = b ? { id: b.id, x: b.x, z: b.z } : null;
        }
      }
    } else if (view === 'planet') {
      const { selectedId } = useUniverse.getState();
      const b = selectedId ? runtime.bodies.get(selectedId) : undefined;
      if (b) {
        if (last.current?.id === b.id) {
          // Travel round the star with the world, so its lighting holds still.
          const turn = shortest(bearingOf(b) - bearingOf(last.current));
          offset.current.copy(camera.position).sub(c.target).applyAxisAngle(up, turn);
          c.target.set(b.x, 0, b.z);
          camera.position.copy(c.target).add(offset.current);
        }
        last.current = { id: b.id, x: b.x, z: b.z };
      }
    } else if (Math.abs(rescale.current - 1) > 1e-4) {
      const step = Math.pow(rescale.current, 1 - Math.exp(-7 * dt));
      camera.position.sub(c.target).multiplyScalar(step).add(c.target);
      rescale.current /= step;
    }
    c.enabled = !move.current;
    c.autoRotate = cinematic;
    const b = view === 'planet' && last.current ? runtime.bodies.get(last.current.id) : undefined;
    c.minDistance = move.current ? 0 : b ? b.radius * 2.4 : Math.max(8, runtime.starRadius * 2.4);
    c.maxDistance = move.current ? Infinity : b ? 90 : MAX_DISTANCE;

    // Slide the picture so the subject sits in the space the interface leaves.
    const edge = covered();
    const sx = (edge.right - edge.left) / 2;
    const sy = (edge.bottom - edge.top) / 2;
    shift.current.x = damp(shift.current.x, sx, 4, dt);
    shift.current.y = damp(shift.current.y, sy, 4, dt);
    // A jolt when a moon breaks, unless the player has asked for less motion.
    const age = wrecks.current?.age ?? 9;
    const shake = age < 2 && !matchMedia('(prefers-reduced-motion: reduce)').matches ? size.height * 0.011 * Math.exp(-age * 3.2) : 0;
    (camera as THREE.PerspectiveCamera).setViewOffset(
      size.width, size.height, shift.current.x + shake * Math.sin(age * 61), shift.current.y + shake * Math.cos(age * 47), size.width, size.height,
    );
  }, -2);

  return (
    <OrbitControls
      ref={controls as never}
      makeDefault
      enablePan={false}
      enableDamping
      dampingFactor={0.055}
      rotateSpeed={0.55}
      zoomSpeed={0.7}
      minPolarAngle={0.12}
      maxPolarAngle={Math.PI * 0.86}
      autoRotateSpeed={0.35}
    />
  );
}
export { FOV };
