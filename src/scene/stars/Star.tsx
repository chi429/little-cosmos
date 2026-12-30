import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { focusStar } from '../../hooks/useFocusPlanet';
import {
  BEAM_FRAGMENT, BEAM_VERTEX, CORONA_FRAGMENT, CORONA_VERTEX, HOLE_FRAGMENT, HOLE_VERTEX, STAR_FRAGMENT, STAR_VERTEX,
} from '../../shaders/space';
import { ageing } from '../../simulation/ageing';
import { dustEdges, dustiness, gasGlow, grips, ringLight } from '../../simulation/pull';
import { runtime, type SunBody } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { STAR_ID, radiusSeenFrom, standAt, trueStarRadius } from '../../simulation/sizes';
import { fallsDark, lightShares, ownWarmth, starWarmth, sunsOf, type StarType, type Sun } from '../../simulation/stars';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { stillHiding } from '../../missions/vanishingStar';
import { useMissions } from '../../store/missionStore';
import { useUniverse } from '../../store/universeStore';
import { clamp, damp, lerp, smoothstep } from '../../utils/math';
import { HOT, RIM, benders, followed, turnGas } from '../effects/BentLight';
import { pixelAt } from '../lens';
import { quad, sharedUniforms, sphereHigh, sphereLow } from '../shared';
import { EMBER, RING_LIGHT, STAR_LOOKS } from './looks';

const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
/** How far a pulsar's beams reach, in scene units, and how wide they open. */
const BEAM = { length: 46, width: 3.4 };
const beamGeometry = new THREE.ConeGeometry(1, 1, 48, 1, true).rotateX(Math.PI).translate(0, 0.5, 0);
const COLOURS = ['cool', 'mid', 'hot', 'rim', 'halo', 'glow'] as const;

const createUniforms = (type: StarType) => {
  const look = STAR_LOOKS[type];
  const colour = (k: (typeof COLOURS)[number]) => ({ value: new THREE.Color(...look[k]) });
  return {
    uTime: sharedUniforms.uTime,
    cool: colour('cool'), mid: colour('mid'), hot: colour('hot'), rim: colour('rim'), halo: colour('halo'), glow: colour('glow'),
    uSpots: { value: look.spots }, uGrain: { value: look.grain },
    uSize: { value: 1 }, uStar: { value: 1 }, uStrength: { value: 1 }, uBeam: { value: 0 },
  };
};
/** For a black hole drawn flat: its dark middle and the ring round it. */
const createHole = (uStar: { value: number }) => ({
  uSize: { value: 1 }, uStar, uGone: { value: 0 }, uFed: { value: 0 }, uTurn: { value: 0 }, uPlain: { value: 1 },
  uRim: { value: new THREE.Color(...RIM) }, uHot: { value: new THREE.Color(...HOT) },
  // The gas round it, where its light is followed. The flat of the orbits is the flat of the scene.
  uGas: { value: new THREE.Vector3() }, uPlane: { value: new THREE.Vector4(0, 1, 0, 0) }, uAcross: { value: new THREE.Vector3(1, 0, 0) },
});
/** How wide the flat drawing is, in widths of the dark middle: room for the glow of a ring that is being fed. */
const HOLE_SPAN = 7;
/** How much of a black hole it has to be before its dark middle shows, and before that is all there is of it. */
const DARK = [0.9, 0.995] as const;
/** How far out the gas round a black hole goes at its real size, in widths of the dark middle. */
const GAS_SPAN = 4.4;
/** How far out there is room for gas round one star, before it would run into another. */
function roomFor(sun: SunBody, suns: readonly Sun[]) {
  let room = Infinity;
  for (const [i, o] of runtime.suns.entries()) {
    if (o === sun || o.radius < 0.02) continue;
    const away = Math.hypot(o.x - sun.x, o.z - sun.z);
    // Two with gas of their own share the space between them.
    room = Math.min(room, suns[i]?.gas ? away * 0.47 : away - o.radius * 1.15);
  }
  return room;
}
/** How much light is left for the worlds when their giant has gone out, and only its small partner shines. */
const LEFT = 0.4;
/**
 * How far the view is that of somebody beside a world at its real size, 0–1, and how far out that world really is, in AU.
 * Out in space it is 0: only from close by does a star have to be as small as it would look there.
 */
function besideWorld(camera: THREE.Camera) {
  const { selectedId, planets } = useUniverse.getState();
  const real = runtime.real * (1 - runtime.gathered);
  const b = real > 0 && selectedId && useUi.getState().view === 'planet' ? runtime.bodies.get(selectedId) : undefined;
  const p = b && planets.find((w) => w.id === selectedId);
  if (!b || !p) return { much: 0, au: 1 };
  const { x, y, z } = camera.position;
  const off = Math.hypot(x - b.x, y - b.y, z - b.z) / Math.max(Math.hypot(b.x, b.z), 1e-6);
  return { much: real * smoothstep(0.8, 0.25, off), au: p.distance * (1 - p.eccentricity * Math.cos(b.anomaly)) };
}
/** Glows add up, so stars that share the sky each have a softer one. */
const SOFTER = [1, 0.8, 0.68] as const;

/** Every star there is, and the light they give between them. */
export function Star() {
  const goal = useMemo(() => new THREE.Color(), []);
  useFrame((_, dt) => {
    const { star, dust } = useUniverse.getState();
    const shares = lightShares(star);
    goal.setRGB(0, 0, 0);
    sunsOf(star).forEach((s, i) => {
      const [r, g, b] = STAR_LOOKS[s.type].light;
      goal.r += r * shares[i]!;
      goal.g += g * shares[i]!;
      goal.b += b * shares[i]!;
    });
    if (star.vanishing && fallsDark(star)) goal.multiplyScalar(LEFT);
    // Whatever is falling into a black hole shines, and that is light for the worlds too.
    const fed = ringLight(star, dustiness(dust));
    goal.r += RING_LIGHT[0] * fed;
    goal.g += RING_LIGHT[1] * fed;
    goal.b += RING_LIGHT[2] * fed;
    sharedUniforms.uSun.value.lerp(goal, ageing.share ?? 1 - Math.exp(-3 * dt));
  });
  // Each keeps to its own star, whichever place that has in the list by now.
  const [suns] = useState(() => [...runtime.suns]);
  return suns.map((sun, i) => <OneStar key={i} sun={sun} slot={i} />);
}

function OneStar({ sun, slot }: { sun: SunBody; slot: number }) {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const body = useRef<THREE.Mesh>(null);
  const beams = useRef<THREE.Group>(null);
  const hit = useRef<THREE.Mesh>(null);
  const real = useRef<THREE.Mesh>(null);
  const flat = useRef<THREE.Mesh>(null);
  const mark = useRef<THREE.Mesh>(null);
  const place = useRef<THREE.Group>(null);
  const { uniforms: u, surface, corona, beam, hole, marker } = useMemo(() => {
    const uniforms = createUniforms(useUniverse.getState().star.type);
    const glowing = { uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    // The middle covers what is behind it, and the ring adds its light on top.
    const dark = { vertexShader: HOLE_VERTEX, fragmentShader: HOLE_FRAGMENT, transparent: true, premultipliedAlpha: true, depthWrite: false };
    return {
      uniforms,
      surface: new THREE.ShaderMaterial({ vertexShader: STAR_VERTEX, fragmentShader: STAR_FRAGMENT, uniforms }),
      corona: new THREE.ShaderMaterial({ vertexShader: CORONA_VERTEX, fragmentShader: CORONA_FRAGMENT, ...glowing }),
      beam: new THREE.ShaderMaterial({ vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, side: THREE.DoubleSide, ...glowing }),
      hole: new THREE.ShaderMaterial({ uniforms: createHole(uniforms.uStar), ...dark }),
      marker: new THREE.ShaderMaterial({ uniforms: createHole({ value: 1 }), ...dark }),
    };
  }, []);
  useEffect(() => () => { surface.dispose(); corona.dispose(); beam.dispose(); hole.dispose(); marker.dispose(); }, [surface, corona, beam, hole, marker]);
  // Nothing is left bending the light once the star that did it has gone.
  useEffect(() => () => { benders[slot]!.strength = 0; }, [slot]);
  /** How much of a black hole it is by now. */
  const gone = useRef(0);
  /** How brightly the gas close round it shines by now. */
  const glow = useRef(0);
  /** How plainly a black hole's ring marks where it is. Less for one that somebody still has to find. */
  const plain = useRef(1);
  const goal = useMemo(() => new THREE.Color(), []);
  const middle = useMemo(() => new THREE.Vector3(), []);
  /** How much harder it burns than it would by itself, in powers of ten. */
  const fierce = useRef(0);
  const grounded = useRef(0);
  const softer = useRef(1);
  /** How much narrower than usual it is drawn, for whoever is beside a world at its real size. As a logarithm, so that it shrinks evenly. */
  const narrower = useRef(0);
  /** How much of its glow is held back: by dust in the way, or for somebody right beside it watching a world come apart. */
  const veiled = useRef(0);
  /** What it was before it left, as it takes a moment to go. */
  const kind = useRef<StarType>('yellow');
  /** Tapped, if it is there at all and this wasn't a drag. */
  const choose = (e: ThreeEvent<MouseEvent>) => {
    const i = runtime.suns.indexOf(sun);
    if (e.delta > 8 || i >= sunsOf(useUniverse.getState().star).length) return;
    e.stopPropagation();
    focusStar(i);
  };

  useFrame(({ camera, size }, dt) => {
    const { star, starIndex, dust, selectedId } = useUniverse.getState();
    const index = runtime.suns.indexOf(sun);
    const suns = sunsOf(star);
    const me = suns[index];
    const showing = !!me || sun.radius > 0.02;
    if (place.current) place.current.visible = showing;
    const bend = benders[slot]!;
    if (!showing) {
      hit.current?.scale.setScalar(0.001);
      real.current?.scale.setScalar(0.001);
      if (mark.current) mark.current.visible = false;
      bend.strength = 0;
      if (!index) followed.amount = 0;
      return;
    }
    // One that has only just come is its own colour from the start.
    const fresh = !!me && sun.radius < 0.3;
    if (me) kind.current = me.type;
    const type = kind.current;
    // A giant goes through colours of its own on the way.
    const turning = index ? null : ageing.colour;
    const look = turning?.look === 'ember' ? EMBER : STAR_LOOKS[turning?.look as StarType | undefined ?? type];
    // One that is growing old changes far more slowly than one that has been swapped.
    const k = turning ? turning.share : fresh ? 1 : ageing.share ?? 1 - Math.exp(-3 * dt);
    // At its real size it fills so much of the view that its glow would wash out everything, itself included.
    // From the ground of a world it is just as large, and has to share the view with whoever lives there.
    grounded.current = damp(grounded.current, stroll.planetId ? 1 : 0, 2.5, dt);
    const beside = besideWorld(camera);
    const toStar = camera.position.distanceTo(middle.set(sun.x, 0, sun.z));
    const seen = me && beside.much ? lerp(sun.radius, radiusSeenFrom(me, beside.au, toStar), beside.much) : sun.radius;
    narrower.current = damp(narrower.current, Math.log(Math.max(seen, 1e-6) / Math.max(sun.radius, 1e-6)), 5, dt);
    const drawn = sun.radius * Math.exp(narrower.current);
    /** How far it fills the view, as a star at its real size does until it is seen from a world. */
    const filling = runtime.real * (1 - beside.much);
    const dim = (low ? 1 : lerp(1, 0.5, filling)) * lerp(1, low ? 0.36 : 0.74, grounded.current);
    const dark = type === 'black-hole';
    // How brightly the dust round it shines as it falls in. Without any, there is nothing to see it by.
    const fed = dark ? Math.min(1, dustiness(dust)) : 0;
    // And the gas close round it, which gathers and thins out slowly.
    glow.current = damp(glow.current, me ? gasGlow(star, index, dustiness(dust)) : 0, 1.6, dt);
    for (const c of COLOURS) {
      goal.setRGB(...look[c]).multiplyScalar(dim);
      // From the ground a black hole is far too small to see, but a ring that is being fed shines like a bright star.
      if (dark && (c === 'halo' || c === 'glow')) goal.setRGB(...HOT).multiplyScalar(dim * Math.max(fed, glow.current) * grounded.current * (c === 'glow' ? 0.8 : 0.4));
      u[c].value.lerp(goal, k);
    }
    u.uSpots.value = lerp(u.uSpots.value, look.spots, k);
    u.uGrain.value = lerp(u.uGrain.value, look.grain, k);
    u.uBeam.value = damp(u.uBeam.value, type === 'pulsar' ? 1 : 0, 3, dt);
    place.current?.position.set(sun.x, 0, sun.z);
    const perPixel = toStar * pixelAt(camera, size);
    // A dead star at its real size, or any star from far enough away, would be too small to see, so it stays a point of light.
    const r = Math.max(drawn * (1 + ageing.throb), me ? perPixel * lerp(3.2, 2.4, runtime.real) : 0);
    u.uStar.value = r;
    sun.seen = r;
    // Small stars keep a halo wide enough to notice from afar.
    fierce.current = damp(fierce.current, ageing.current ? 0 : clamp(Math.log10(starWarmth(star) / ownWarmth(star)), -2, 4.5), 3, dt);
    u.uSize.value = (r * 17 + Math.max(0, 1.6 - r) * 9) * (1 + Math.max(0, fierce.current) * 0.12);
    // Without bloom, the corona carries the glow alone.
    // It steps back for the cloud, or the two together would be blinding.
    softer.current = damp(softer.current, SOFTER[suns.length - 1]!, 3, dt);
    const held = selectedId && useUi.getState().view === 'planet' ? Math.min(1, grips.of(selectedId) * 2) : 0;
    veiled.current = damp(veiled.current, 1 - (1 - 0.7 * held) * (1 - 0.45 * Math.min(1, dustiness(dust))), 2, dt);
    u.uStrength.value = (1 - veiled.current) * softer.current * (low ? 1.25 : 0.85) * (1 - ageing.glowing * (low ? 0.5 : 0.15)) * lerp(1, 0.7, filling) * lerp(1, low ? 0.4 : 0.5, grounded.current) * (1 + fierce.current * (fierce.current > 0 ? 0.2 : 0.25));
    body.current?.scale.setScalar(r);
    // A star that is turned into a black hole goes dark first, and then its light is bent round where it was.
    gone.current = !index && ageing.out !== null ? ageing.out : fresh ? Number(dark) : damp(gone.current, dark && me ? 1 : 0, 3, dt);
    const there = smoothstep(DARK[0], DARK[1], gone.current) * (1 - grounded.current);
    // Round a black hole by itself, dust is glowing gas too. So it is where whatever else there is keeps well away.
    const alone = suns.length === 1 || (!index && !!star.vanishing);
    if (!index) {
      followed.amount = alone ? there : 0;
      turnGas();
    }
    // The gas keeps clear of any other star. At its real size the black hole is a speck, and so is its ring.
    const spread = lerp(dustEdges(alone ? runtime.core : sun.radius)[1], r * GAS_SPAN, runtime.real);
    const outer = alone ? spread : Math.min(spread, roomFor(sun, suns));
    const shining = glow.current * smoothstep(1.4, 2.2, outer / r);
    const gassy = shining > 0.004;
    // Where light can't be bent and there is only a ring of dust, the dark ball stays: it hides the far side of the ring, and any glow from behind it.
    if (body.current) body.current.visible = (low && !alone && !gassy) || gone.current < DARK[0];
    bend.x = sun.x;
    bend.z = sun.z;
    bend.radius = r;
    bend.fed = fed;
    bend.glow = shining;
    bend.outer = outer;
    const { mode } = useUniverse.getState();
    const hiding = !index && stillHiding(mode, useMissions.getState().progress, star);
    // While it is only just going out, it never shines out in the first place.
    plain.current = hiding && ageing.current ? 0 : damp(plain.current, hiding ? 0 : 1, 2, dt);
    bend.plain = plain.current;
    // Where the picture can't be bent, it is drawn flat instead.
    bend.strength = low ? 0 : there;
    // Sizes are compared in front of an empty sky.
    const glowing = low && gassy ? there * shining * (1 - runtime.gathered) : 0;
    hole.uniforms.uGas!.value.set(outer, glowing, followed.turned);
    hole.uniforms.uSize!.value = Math.max(r * HOLE_SPAN, glowing ? outer * 2.2 : 0);
    hole.uniforms.uGone!.value = low ? there : 0;
    hole.uniforms.uFed!.value = fed;
    hole.uniforms.uPlain!.value = plain.current;
    hole.uniforms.uTurn!.value = Math.atan2(camera.position.x - sun.x, camera.position.z - sun.z);
    if (flat.current) {
      flat.current.visible = low && there > 0.004;
      // Drawn after the ring of dust, whose far side it hides now that the dark ball doesn't.
      flat.current.renderOrder = !alone && gassy ? 2.5 : 0;
    }
    if (beams.current) {
      beams.current.visible = u.uBeam.value > 0.01;
      // Slow enough to follow, however fast real ones spin.
      beams.current.rotation.y = -sharedUniforms.uTime.value * 0.7;
    }
    // Close together on screen, they would cover each other up. Glowing gas is part of the star, so that can be tapped too.
    hit.current?.scale.setScalar(me ? Math.max(gassy && there ? Math.min(r * 2, outer) : r * 1.1, perPixel * (hiding ? 32 : suns.length > 1 ? 16 : 24)) : 0.001);

    // Its real size, once the worlds have lined up.
    const line = runtime.gathered > 0 ? runtime.lineup : null;
    if (!real.current) return;
    // Beside the worlds there is room for one, so it is whichever has been chosen.
    const shown = index === starIndex && !!me;
    real.current.visible = shown && !!line?.plan && !dark;
    if (mark.current) mark.current.visible = shown && !!line?.plan && dark;
    if (!shown || !line?.plan) {
      // Unseen things can still be tapped, so tuck it inside the star itself.
      real.current.position.set(sun.x, 0, sun.z);
      real.current.scale.setScalar(0.01);
      return;
    }
    const { towering, spots, scale } = line.plan;
    const here = smoothstep(0.72, 1, runtime.lined);
    // An edge this large slides in from the side.
    const at = towering ? { x: towering.x - ((1 - here) * 260) / scale, y: 0 } : spots.get(STAR_ID)!;
    real.current.position.copy(standAt(line, at) as THREE.Vector3);
    // A pulsar is far too small to see, so it shows as a point of light.
    const point = 1.8 * camera.position.distanceTo(real.current.position) * pixelAt(camera, size);
    const wide = towering ? towering.radius : Math.max(trueStarRadius(me), point) * Math.max(here, 0.001);
    real.current.quaternion.copy(camera.quaternion);
    // Squashed towards the camera, or the nearest part of a giant would hide the worlds beside it.
    real.current.scale.set(wide, wide, Math.min(wide, 2));
    if (dark && mark.current) {
      // A black hole is a few dozen kilometres across: nothing to see beside a world. So where it is gets a ring round it.
      mark.current.position.copy(real.current.position);
      const middle = Math.max(trueStarRadius(me), point * 2.2) * Math.max(here, 0.001);
      marker.uniforms.uStar!.value = middle;
      marker.uniforms.uSize!.value = middle * HOLE_SPAN;
      marker.uniforms.uGone!.value = here;
    }
  });

  return (
    <>
      <mesh ref={real} geometry={sphereHigh} material={surface} visible={false} frustumCulled={false} onClick={choose} />
      <mesh ref={mark} geometry={quad} material={marker} visible={false} frustumCulled={false} raycast={() => null} />
      <group ref={place}>
        <mesh ref={body} geometry={sphereHigh} material={surface} raycast={() => null} />
        <mesh ref={flat} geometry={quad} material={hole} visible={false} frustumCulled={false} raycast={() => null} />
        <mesh geometry={quad} material={corona} frustumCulled={false} raycast={() => null} />
        <group ref={beams} visible={false}>
          <group rotation-z={0.95}>
            {[0, Math.PI].map((turn) => (
              <mesh key={turn} geometry={beamGeometry} material={beam} rotation-x={turn} scale={[BEAM.width, BEAM.length, BEAM.width]} frustumCulled={false} raycast={() => null} />
            ))}
          </group>
        </group>
        <mesh
          ref={hit}
          geometry={sphereLow}
          material={hitMaterial}
          onClick={choose}
          onPointerOver={() => { gl.domElement.style.cursor = 'pointer'; }}
          onPointerOut={() => { gl.domElement.style.cursor = ''; }}
        />
      </group>
    </>
  );
}
