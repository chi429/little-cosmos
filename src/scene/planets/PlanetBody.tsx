import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFocusPlanet } from '../../hooks/useFocusPlanet';
import { RING_FRAGMENT, RING_VERTEX } from '../../shaders/planet';
import { isGiant, ringOuter } from '../../simulation/planetFactory';
import { runtime } from '../../simulation/runtime';
import { useIsLowQuality } from '../../store/settingsStore';
import type { Planet } from '../../types/planet';
import { clamp, easeOutBack } from '../../utils/math';
import { Atmosphere } from '../atmosphere/Atmosphere';
import { bakeCubemap } from '../bakeCubemap';
import { PORTRAIT_LAYER, sphereHigh, sphereLow } from '../shared';
import { subjects } from './portraits';
import { axialTilt, createSurfaceMaterial, createSurfaceUniforms, easeAppearance } from './appearance';

const ringGeometry = new THREE.RingGeometry(1.42, ringOuter('gas'), 160, 1);
const wideRingGeometry = new THREE.RingGeometry(1.42, ringOuter('super-saturn'), 220, 1);
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
const toPortraitLayer = (o: THREE.Object3D | null) => o?.layers.enable(PORTRAIT_LAYER);

export const PlanetBody = memo(function PlanetBody({ planet, order }: { planet: Planet; order: number }) {
  const gl = useThree((s) => s.gl);
  const low = useIsLowQuality();
  const focus = useFocusPlanet();
  const position = useRef<THREE.Group>(null);
  const tilt = useRef<THREE.Group>(null);
  const spin = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const hit = useRef<THREE.Mesh>(null);
  const age = useRef(-order * 0.14);
  const latest = useRef(planet);
  latest.current = planet;

  const isGas = isGiant(planet.type);
  const { id, seed } = planet;

  // The shader family is the only thing that needs a new material.
  const { uniforms, material, ringMaterial } = useMemo(() => {
    const u = createSurfaceUniforms(latest.current);
    return {
      uniforms: u,
      material: createSurfaceMaterial(latest.current, u),
      ringMaterial: new THREE.ShaderMaterial({
        vertexShader: RING_VERTEX,
        fragmentShader: RING_FRAGMENT,
        uniforms: u,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGas, seed]);

  useEffect(() => () => {
    material.dispose();
    ringMaterial.dispose();
  }, [material, ringMaterial]);

  useEffect(() => {
    const map = bakeCubemap(gl, isGas ? 'gas' : 'solid', seed, low ? 256 : 512);
    uniforms.uMap.value = map.texture;
    return () => map.dispose();
  }, [gl, isGas, seed, low, uniforms]);

  useEffect(() => {
    subjects.set(id, position.current!);
    return () => void subjects.delete(id);
  }, [id]);

  const rotation = useMemo(() => axialTilt(planet), [planet.type, seed]); // eslint-disable-line

  useFrame((state, dt) => {
    const b = runtime.bodies.get(id);
    if (!b || !position.current || !tilt.current || !spin.current || !ring.current || !hit.current) return;
    age.current += Math.min(dt, 0.05);
    const grow = age.current <= 0 ? 0.001 : Math.max(0.001, easeOutBack(clamp(age.current / 1.3, 0, 1)));
    const r = b.radius * grow;

    position.current.position.set(b.x, 0, b.z);
    tilt.current.scale.setScalar(r);
    spin.current.rotation.y = b.spin;

    easeAppearance(uniforms, latest.current, dt);
    uniforms.uCenter.value.set(b.x, 0, b.z);
    uniforms.uRadius.value = r;
    uniforms.uPole.value.set(0, 1, 0).applyEuler(tilt.current.rotation);
    ring.current.visible = uniforms.uRings.value > 0.01;
    ring.current.geometry = uniforms.uRingOut.value > ringOuter('gas') + 0.01 ? wideRingGeometry : ringGeometry;

    // Keep small, distant worlds easy to tap.
    const distance = state.camera.position.distanceTo(position.current.position);
    const fov = (state.camera as THREE.PerspectiveCamera).fov;
    const perPixel = (2 * distance * Math.tan((fov * Math.PI) / 360)) / state.size.height;
    hit.current.scale.setScalar(Math.max(b.radius * 1.12, perPixel * 24));
  });

  return (
    <group ref={position}>
      <group ref={tilt} rotation={rotation}>
        <mesh ref={(m) => { spin.current = m; toPortraitLayer(m); }} geometry={low ? sphereLow : sphereHigh} material={material} />
        <mesh ref={(m) => { ring.current = m; toPortraitLayer(m); }} geometry={ringGeometry} material={ringMaterial} rotation-x={-Math.PI / 2} />
        <Atmosphere planet={planet} surface={uniforms} />
      </group>
      <mesh
        ref={hit}
        geometry={sphereLow}
        material={hitMaterial}
        onClick={(e) => {
          if (e.delta > 8) return; // a drag, not a tap
          e.stopPropagation();
          focus(id);
        }}
        onPointerOver={() => { gl.domElement.style.cursor = 'pointer'; }}
        onPointerOut={() => { gl.domElement.style.cursor = ''; }}
      />
    </group>
  );
});

