import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { focusStar } from '../../hooks/useFocusPlanet';
import {
  BEAM_FRAGMENT, BEAM_VERTEX, CORONA_FRAGMENT, CORONA_VERTEX, STAR_FRAGMENT, STAR_VERTEX,
} from '../../shaders/space';
import { runtime } from '../../simulation/runtime';
import { useIsLowQuality } from '../../store/settingsStore';
import { useUniverse } from '../../store/universeStore';
import { damp } from '../../utils/math';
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

  useFrame(({ camera, size }, dt) => {
    const { type } = useUniverse.getState().star;
    const look = STAR_LOOKS[type];
    const k = 1 - Math.exp(-3 * dt);
    for (const c of COLOURS) u[c].value.lerp(goal.setRGB(...look[c]), k);
    sharedUniforms.uSun.value.lerp(goal.setRGB(...look.light), k);
    u.uSpots.value = damp(u.uSpots.value, look.spots, 3, dt);
    u.uGrain.value = damp(u.uGrain.value, look.grain, 3, dt);
    u.uBeam.value = damp(u.uBeam.value, type === 'pulsar' ? 1 : 0, 3, dt);
    const r = runtime.starRadius;
    u.uStar.value = r;
    // Small stars keep a halo wide enough to notice from afar.
    u.uSize.value = r * 17 + Math.max(0, 1.6 - r) * 9;
    // Without bloom, the corona carries the glow alone.
    u.uStrength.value = low ? 1.25 : 0.85;
    body.current?.scale.setScalar(r);
    if (beams.current) {
      beams.current.visible = u.uBeam.value > 0.01;
      // Slow enough to follow, however fast real ones spin.
      beams.current.rotation.y = -sharedUniforms.uTime.value * 0.7;
    }
    const perPixel = (2 * camera.position.length() * Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360)) / size.height;
    hit.current?.scale.setScalar(Math.max(r * 1.1, perPixel * 24));
  });

  return (
    <group>
      <mesh ref={body} geometry={sphereHigh} material={surface} raycast={() => null} />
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
