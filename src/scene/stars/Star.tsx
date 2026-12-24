import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { focusStar } from '../../hooks/useFocusPlanet';
import {
  BEAM_FRAGMENT, BEAM_VERTEX, CORONA_FRAGMENT, CORONA_VERTEX, STAR_FRAGMENT, STAR_VERTEX,
} from '../../shaders/space';
import { ageing } from '../../simulation/ageing';
import { runtime } from '../../simulation/runtime';
import { stroll } from '../../simulation/stroll';
import { STAR_ID, standAt, trueStarRadius } from '../../simulation/sizes';
import { ownWarmth, starWarmth } from '../../simulation/stars';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import { clamp, damp, lerp, smoothstep } from '../../utils/math';
import { pixelAt } from '../lens';
import { quad, sharedUniforms, sphereHigh, sphereLow } from '../shared';
import { STAR_LOOKS } from './looks';

const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
/** How far a pulsar's beams reach, in scene units, and how wide they open. */
const BEAM = { length: 46, width: 3.4 };
const beamGeometry = new THREE.ConeGeometry(1, 1, 48, 1, true).rotateX(Math.PI).translate(0, 0.5, 0);
const COLOURS = ['cool', 'mid', 'hot', 'rim', 'halo', 'glow'] as const;

const createUniforms = () => {
  const look = STAR_LOOKS[useUniverse.getState().star.type];
  const colour = (k: (typeof COLOURS)[number]) => ({ value: new THREE.Color(...look[k]) });
  return {
    uTime: sharedUniforms.uTime,
    cool: colour('cool'), mid: colour('mid'), hot: colour('hot'), rim: colour('rim'), halo: colour('halo'), glow: colour('glow'),
    uSpots: { value: look.spots }, uGrain: { value: look.grain },
    uSize: { value: 1 }, uStar: { value: 1 }, uStrength: { value: 1 }, uBeam: { value: 0 },
  };
};

export function Star() {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const body = useRef<THREE.Mesh>(null);
  const beams = useRef<THREE.Group>(null);
  const hit = useRef<THREE.Mesh>(null);
  const real = useRef<THREE.Mesh>(null);
  const { uniforms: u, surface, corona, beam } = useMemo(() => {
    const uniforms = createUniforms();
    const glowing = { uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false };
    return {
      uniforms,
      surface: new THREE.ShaderMaterial({ vertexShader: STAR_VERTEX, fragmentShader: STAR_FRAGMENT, uniforms }),
      corona: new THREE.ShaderMaterial({ vertexShader: CORONA_VERTEX, fragmentShader: CORONA_FRAGMENT, ...glowing }),
      beam: new THREE.ShaderMaterial({ vertexShader: BEAM_VERTEX, fragmentShader: BEAM_FRAGMENT, side: THREE.DoubleSide, ...glowing }),
    };
  }, []);
  useEffect(() => () => { surface.dispose(); corona.dispose(); beam.dispose(); }, [surface, corona, beam]);
  const goal = useMemo(() => new THREE.Color(), []);
  /** How much harder it burns than it would by itself, in powers of ten. */
  const fierce = useRef(0);
  const grounded = useRef(0);

  useFrame(({ camera, size }, dt) => {
    const { star } = useUniverse.getState();
    const { type } = star;
    const look = STAR_LOOKS[type];
    // One that is growing old changes far more slowly than one that has been swapped.
    const k = ageing.share ?? 1 - Math.exp(-3 * dt);
    // At its real size it fills so much of the view that its glow would wash out everything, itself included.
    // From the ground of a world it is just as large, and has to share the view with whoever lives there.
    grounded.current = damp(grounded.current, stroll.planetId ? 1 : 0, 2.5, dt);
    const dim = (low ? 1 : lerp(1, 0.5, runtime.real)) * lerp(1, low ? 0.36 : 0.74, grounded.current);
    for (const c of COLOURS) u[c].value.lerp(goal.setRGB(...look[c]).multiplyScalar(dim), k);
    sharedUniforms.uSun.value.lerp(goal.setRGB(...look.light), k);
    u.uSpots.value = lerp(u.uSpots.value, look.spots, k);
    u.uGrain.value = lerp(u.uGrain.value, look.grain, k);
    u.uBeam.value = damp(u.uBeam.value, type === 'pulsar' ? 1 : 0, 3, dt);
    const perPixel = camera.position.length() * pixelAt(camera, size);
    // A dead star at its real size, or any star from far enough away, would be too small to see, so it stays a point of light.
    const r = Math.max(runtime.starRadius * (1 + ageing.throb), perPixel * lerp(3.2, 2.4, runtime.real));
    u.uStar.value = r;
    // Small stars keep a halo wide enough to notice from afar.
    fierce.current = damp(fierce.current, ageing.current ? 0 : clamp(Math.log10(starWarmth(star) / ownWarmth(star)), -2, 4.5), 3, dt);
    u.uSize.value = (r * 17 + Math.max(0, 1.6 - r) * 9) * (1 + Math.max(0, fierce.current) * 0.12);
    // Without bloom, the corona carries the glow alone.
    // It steps back for the cloud, or the two together would be blinding.
    u.uStrength.value = (low ? 1.25 : 0.85) * (1 - ageing.glowing * (low ? 0.5 : 0.15)) * lerp(1, 0.7, runtime.real) * lerp(1, low ? 0.4 : 0.5, grounded.current) * (1 + fierce.current * (fierce.current > 0 ? 0.2 : 0.25));
    body.current?.scale.setScalar(r);
    if (beams.current) {
      beams.current.visible = u.uBeam.value > 0.01;
      // Slow enough to follow, however fast real ones spin.
      beams.current.rotation.y = -sharedUniforms.uTime.value * 0.7;
    }
    hit.current?.scale.setScalar(Math.max(r * 1.1, perPixel * 24));

    // Its real size, once the worlds have lined up.
    const line = runtime.gathered > 0 ? runtime.lineup : null;
    if (!real.current) return;
    real.current.visible = !!line?.plan;
    if (!line?.plan) {
      // Unseen things can still be tapped, so tuck it inside the star itself.
      real.current.position.set(0, 0, 0);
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
    const wide = towering ? towering.radius : Math.max(trueStarRadius(useUniverse.getState().star), point) * Math.max(here, 0.001);
    real.current.quaternion.copy(camera.quaternion);
    // Squashed towards the camera, or the nearest part of a giant would hide the worlds beside it.
    real.current.scale.set(wide, wide, Math.min(wide, 2));
  });

  return (
    <group>
      <mesh ref={body} geometry={sphereHigh} material={surface} raycast={() => null} />
      <mesh ref={real} geometry={sphereHigh} material={surface} visible={false} frustumCulled={false} onClick={(e) => { if (e.delta <= 8) { e.stopPropagation(); focusStar(); } }} />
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
        onClick={(e) => {
          if (e.delta > 8) return; // a drag, not a tap
          e.stopPropagation();
          focusStar();
        }}
        onPointerOver={() => { gl.domElement.style.cursor = 'pointer'; }}
        onPointerOut={() => { gl.domElement.style.cursor = ''; }}
      />
    </group>
  );
}
