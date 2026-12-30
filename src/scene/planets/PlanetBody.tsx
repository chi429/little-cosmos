import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { choosePlanet } from '../../hooks/useFocusPlanet';
import { firstLights } from '../../simulation/firstLights';
import { cloudSeed, cloudsOf } from '../../simulation/clouds';
import { facesOf, gemGround, ringing } from '../../simulation/crystal';
import { cloudTops, grounds, type Ground } from '../../simulation/ground';
import { landSeed, ringOuter } from '../../simulation/planetFactory';
import { MAX_BANDS } from '../../simulation/rings';
import { grips } from '../../simulation/pull';
import { runtime } from '../../simulation/runtime';
import { sculpting } from '../../simulation/sculpt';
import { wrecks } from '../../simulation/wreck';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { currentWarmth, useUniverse } from '../../store/universeStore';
import type { Planet, Stroke } from '../../types/planet';
import { clamp, damp, easeOutBack, smoothstep } from '../../utils/math';
import { FloatingClouds, MagneticField } from '../atmosphere/Skies';
import { Atmosphere } from '../atmosphere/Atmosphere';
import { bakeCubemap } from '../bakeCubemap';
import { drawnRatio, lens, pixelAt } from '../lens';
import { PORTRAIT_LAYER, ballFor, quad, sphereFine, sphereHigh, sphereLow } from '../shared';
import { stretchOf } from '../effects/StarDust';
import { Axis } from './Axis';
import { subjects } from './portraits';
import { lieOf } from './seaLevel';
import { createGround } from './survey';
import {
  castShadows, createGlintMaterial, createInsideMaterial, createRingMaterial, createSurfaceMaterial, createSurfaceUniforms, easeAppearance, easeInside, familyOf, giants, shiftBands, showFalling, showWreck, surfaces,
} from './appearance';
import { gemGeometry } from './gem';
import { Handmade } from './handmade';
import { insideOf } from '../../simulation/insides';
import { opening, useOpening } from '../../simulation/opening';

const ringGeometry = new THREE.RingGeometry(1.42, ringOuter('gas'), 160, 1);
const wideRingGeometry = new THREE.RingGeometry(1.42, ringOuter('super-saturn'), 220, 1);
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
const UNTOUCHED: readonly Stroke[] = [];
/** With more worlds than this, only the one being visited has the finest map, or they would fill a phone's memory. */
const CROWD = 12;
/** The radius of a world in the small pictures of it, in pixels. */
const THUMBNAIL = 45;
const viewer = new THREE.Vector3();
const leaning = new THREE.Quaternion();
const toPortraitLayer = (o: THREE.Object3D | null) => o?.layers.enable(PORTRAIT_LAYER);

export const PlanetBody = memo(function PlanetBody({ planet, order }: { planet: Planet; order: number }) {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const position = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  /** Turns it to face the star, draws it out that way, and turns it back. */
  const facingStar = useRef<THREE.Group>(null);
  const drawnOut = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const hit = useRef<THREE.Mesh>(null);
  const glint = useRef<THREE.Mesh>(null);
  const inner = useRef<THREE.Mesh>(null);
  const age = useRef(-order * 0.14);
  const latest = useRef(planet);
  latest.current = planet;
  const bands = useRef(planet.ringBands);

  const family = familyOf(planet.type);
  const { id, seed } = planet;

  // The shader family is the only thing that needs a new material.
  const { uniforms, material, insideMaterial, ringMaterial, glintMaterial } = useMemo(() => {
    const u = createSurfaceUniforms(latest.current, currentWarmth());
    return {
      uniforms: u,
      material: createSurfaceMaterial(latest.current, u),
      insideMaterial: createInsideMaterial(latest.current, u),
      ringMaterial: createRingMaterial(u),
      glintMaterial: createGlintMaterial(u),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [family, seed]);
  const gem = useMemo(() => (family === 'crystal' ? gemGeometry(facesOf(seed)) : null), [family, seed]);
  useEffect(() => () => gem?.dispose(), [gem]);

  useEffect(() => () => {
    material.dispose();
    insideMaterial.dispose();
    ringMaterial.dispose();
    glintMaterial.dispose();
  }, [material, insideMaterial, ringMaterial, glintMaterial]);

  const crowded = useUniverse((s) => s.planets.length > CROWD && s.selectedId !== id);
  const fineness = low || crowded ? 256 : 512;
  const { kind, detail, like } = planet.land;
  const terrain = landSeed(planet);
  /** A giant's clouds have a map too, which says where its storms are. */
  const sky = family === 'gas' ? cloudSeed(planet) : 0;
  const storms = family === 'gas' ? cloudsOf(planet).storms : 1;
  const baked = useRef<THREE.WebGLCubeRenderTarget | null>(null);
  const ground = useRef<Ground | null>(null);
  const shown = useRef(lieOf(planet.land));
  const made = useRef('');
  useEffect(() => {
    if (family === 'crystal') return; // its light needs no map
    const map = [family, seed, terrain, kind, detail, like, sky].join();
    const same = made.current === map; // only sharper or softer
    const bake = () => {
      const next = family === 'gas' ? bakeCubemap(gl, 'gas', sky, fineness, undefined, storms)
        : bakeCubemap(gl, 'solid', terrain, fineness, { kind, detail, like });
      uniforms.uMap.value = next.texture;
      // Its stripes are laid out by the same thing as its storms, so they change together.
      uniforms.uSky.value = sky % 997;
      baked.current?.dispose();
      baked.current = next;
      if (!same) {
        ground.current = null;
        firstLights.places.delete(id); // the coast has moved
      }
      shown.current = like ?? kind;
      made.current = map;
    };
    if (!uniforms.uMap.value || !baked.current) return bake();
    // Wait for a pause while a slider is moving, then let the new land rise into place.
    const t = setTimeout(() => {
      bake();
      if (!same) uniforms.uHeight.value *= 0.3;
    }, 60);
    return () => clearTimeout(t);
  }, [gl, id, family, seed, terrain, kind, detail, like, sky, storms, fineness, uniforms]);
  useEffect(() => () => {
    baked.current?.dispose();
    baked.current = null;
  }, []);
  /** Land shaped by hand has a map of its own, made when there is first something to put in it. */
  const handmade = useRef<Handmade | null>(null);
  useEffect(() => () => {
    handmade.current?.dispose();
    handmade.current = null;
  }, [gl, low, family]);
  const shape = (dt: number) => {
    if (family !== 'solid') return;
    const strokes = latest.current.land.shaped ?? UNTOUCHED;
    const here = useUi.getState().sculpting && useUniverse.getState().selectedId === id;
    const { over, reach, lamp } = sculpting;
    uniforms.uLamp.value.set(lamp.x, lamp.y, lamp.z, damp(uniforms.uLamp.value.w, here ? 1 : 0, 4, dt));
    if (here && over) uniforms.uTool.value.set(over.x, over.y, over.z, reach);
    else uniforms.uTool.value.w = 0;
    if (!strokes.length && !handmade.current) return;
    handmade.current ??= new Handmade(gl, low ? 256 : 512);
    if (handmade.current.update(strokes, dt, here, here && sculpting.drawing)) {
      ground.current = null;
      firstLights.places.delete(id);
    }
    if (!here) handmade.current.rest();
    const { texture } = handmade.current;
    uniforms.uHand.value = texture;
    uniforms.uShaped.value = texture ? 1 : 0;
  };
  /** Opens it for whoever asked to see inside, and closes it again. */
  const look = (camera: THREE.Camera, dt: number, spun: number) => {
    const open = opening.isOpen(id);
    const { uOpen, uCut } = uniforms;
    if (!inner.current || !spin.current || !tilt.current || !position.current || !(open || uOpen.value)) return;
    // The hole turns to face them until it is open. From then on it stays where it is, and the world goes round behind it.
    if (open && uOpen.value < 0.97) {
      const at = viewer.copy(camera.position).sub(position.current.position).applyQuaternion(leaning.setFromEuler(tilt.current.rotation).invert());
      opening.bearing = Math.atan2(at.z, at.x) - 0.2;
    }
    uOpen.value = still() ? (open ? 1 : 0) : damp(uOpen.value, open ? 1 : 0, 2.4, dt);
    if (!open && uOpen.value < 0.003) uOpen.value = 0;
    if (open) {
      uCut.value = opening.bearing + spun;
      Object.assign(opening, { open: uOpen.value, cut: uCut.value });
      facing.current = opening.bearing;
    } else uCut.value = facing.current + spun;
    inner.current.visible = uOpen.value > 0.002;
    inner.current.geometry = spin.current.geometry;
    easeInside(insideMaterial, latest.current, currentWarmth(), dt);
    const u = insideMaterial.uniforms;
    const { picked } = useOpening.getState();
    const at = open && picked ? insideOf(latest.current, currentWarmth()).layers.findIndex((l) => l.id === picked) : -1;
    if (at >= 0) u.uPicked!.value = at;
    u.uPick!.value = damp(u.uPick!.value, at >= 0 ? 1 : 0, 6, dt);
    const { x, y, z, age } = opening.knock;
    u.uKnock!.value.set(x, y, z, open ? age : -1);
    u.uFine!.value = low ? 0 : 1;
  };
  /** Which way the hole was facing when it began to close. */
  const facing = useRef(0);
  const walking = () => useUi.getState().down && useUniverse.getState().selectedId === id;
  useEffect(() => {
    const own = family === 'gas' ? cloudTops : family === 'crystal' ? gemGround(seed) : null;
    grounds.set(id, () => own ?? (ground.current ??= createGround(gl, uniforms)));
    if (!own) surfaces.set(id, uniforms);
    if (family === 'gas') giants.set(id, uniforms);
    return () => { grounds.delete(id); surfaces.delete(id); giants.delete(id); };
  }, [gl, id, family, seed, uniforms]);

  useEffect(() => {
    subjects.set(id, position.current!);
    return () => void subjects.delete(id);
  }, [id]);

  useFrame((state, dt) => {
    const b = runtime.bodies.get(id);
    if (!b || !position.current || !tilt.current || !spin.current || !ring.current || !hit.current) return;
    age.current += Math.min(dt, 0.05);
    const grow = age.current <= 0 ? 0.001 : Math.max(0.001, easeOutBack(clamp(age.current / 1.3, 0, 1)));
    const r = b.radius * grow;

    position.current.position.set(b.x, b.y, b.z);
    tilt.current.scale.setScalar(r);
    tilt.current.rotation.set(b.lean, 0, b.roll);
    spin.current.rotation.y = b.spin;
    if (facingStar.current && drawnOut.current) {
      const grip = grips.of(id) * (1 - runtime.gathered);
      const { long, across: thin } = stretchOf(grip);
      const heading = grip ? -Math.atan2(b.z, b.x) : 0;
      facingStar.current.rotation.y = heading;
      facingStar.current.scale.set(long, thin, thin);
      drawnOut.current.rotation.y = -heading;
    }

    const wreck = wrecks.of(id);
    const { ringBands } = latest.current;
    if (ringBands !== bands.current) {
      if (wreck && bands.current.length === MAX_BANDS && ringBands.length === MAX_BANDS) shiftBands(uniforms);
      bands.current = ringBands;
    }
    easeAppearance(uniforms, latest.current, dt, currentWarmth(), shown.current);
    shape(Math.min(dt, 0.05));
    const near = walking();
    uniforms.uClear.value = damp(uniforms.uClear.value, near ? 1 : 0, 2.6, Math.min(dt, 0.05));
    spin.current.scale.y = uniforms.uFlat.value;
    const distance = state.camera.position.distanceTo(position.current.position);
    const perPixel = distance * pixelAt(state.camera, state.size);
    // It may be having its picture taken too, and the chosen world has a large one.
    const across = useUniverse.getState().selectedId === id ? Infinity : Math.max(THUMBNAIL, (r / perPixel) * drawnRatio(state.viewport.dpr));
    // Close enough to see that clouds float, they are drawn over the world rather than on it.
    uniforms.uFloat.value = smoothstep(26, 60, r / perPixel);
    const simple = low && !lens.paper;
    // Raised land needs a finer ball to stand out from.
    const raised = (uniforms.uLift.value > 0.001 || uniforms.uShaped.value > 0) && family === 'solid';
    // From the ground, a coarse ball has corners on its horizon, and nobody's feet quite reach it.
    spin.current.geometry = gem ?? (near || uniforms.uClear.value > 0.4 ? sphereFine : !raised ? ballFor(across, simple) : simple || across < 60 ? sphereHigh : sphereFine);
    if (gem) ringing.light(id, facesOf(seed), material.uniforms.uLit!.value);
    uniforms.uCenter.value.set(b.x, b.y, b.z);
    uniforms.uRadius.value = r;
    uniforms.uPole.value.set(0, 1, 0).applyEuler(tilt.current.rotation);
    look(state.camera, Math.min(dt, 0.05), b.spin);
    showWreck(uniforms, latest.current, wreck, tilt.current.rotation);
    showFalling(uniforms, id, tilt.current.rotation, b.spin);
    castShadows(uniforms, id, tilt.current.rotation, 1 - runtime.gathered);
    ring.current.visible = uniforms.uRings.value > 0.01;
    ring.current.geometry = uniforms.uRingOut.value > ringOuter('gas') + 0.01 ? wideRingGeometry : ringGeometry;

    // From far enough away, a world is lost in the light of its star. What is left there to see and tap is the star.
    const away = state.camera.position.length();
    const apart = runtime.gathered ? 1 : smoothstep(4, 11, Math.hypot(
      state.camera.position.x / away - (state.camera.position.x - b.x) / distance,
      state.camera.position.y / away - (state.camera.position.y - b.y) / distance,
      state.camera.position.z / away - (state.camera.position.z - b.z) / distance,
    ) / pixelAt(state.camera, state.size));
    // Keep small, distant worlds easy to tap.
    hit.current.scale.setScalar(Math.max(b.radius * 1.12, perPixel * 24 * apart));
    // Below a few pixels, a point of light keeps them from vanishing.
    if (glint.current) {
      const lit = smoothstep(3.2, 1.6, r / perPixel) * clamp(age.current, 0, 1) * apart;
      glint.current.visible = lit > 0.01;
      // Just in front of the world, which would otherwise cover it.
      glint.current.position.copy(state.camera.position).sub(position.current.position).setLength(r * 1.5);
      glintMaterial.uniforms.uGlint!.value = lit;
      glintMaterial.uniforms.uSize!.value = perPixel * 13;
    }
  });

  return (
    <group ref={position}>
      <group ref={facingStar}><group ref={drawnOut}><group ref={tilt}>
        <mesh ref={(m) => { spin.current = m; toPortraitLayer(m); }} geometry={gem ?? (low ? sphereLow : sphereHigh)} material={material}>
          <mesh ref={inner} geometry={sphereLow} material={insideMaterial} visible={false} raycast={() => null} />
          <FloatingClouds planet={planet} surface={uniforms} />
        </mesh>
        <mesh ref={(m) => { ring.current = m; toPortraitLayer(m); }} geometry={ringGeometry} material={ringMaterial} rotation-x={-Math.PI / 2} />
        <Atmosphere planet={planet} surface={uniforms} />
        <MagneticField planet={planet} surface={uniforms} low={low} />
        <Axis planetId={id} />
      </group></group></group>
      <mesh ref={glint} geometry={quad} material={glintMaterial} visible={false} frustumCulled={false} raycast={() => null} />
      <mesh
        ref={hit}
        geometry={sphereLow}
        material={hitMaterial}
        onClick={(e) => {
          if (e.delta > 8) return; // a drag, not a tap
          e.stopPropagation();
          if (opening.isOpen(id)) return; // see InsideHandling
          choosePlanet(id);
        }}
        onPointerOver={() => { gl.domElement.style.cursor = 'pointer'; }}
        onPointerOut={() => { gl.domElement.style.cursor = ''; }}
      />
    </group>
  );
});

