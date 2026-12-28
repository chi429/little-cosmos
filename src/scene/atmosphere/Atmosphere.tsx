import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ATMOSPHERE_FRAGMENT, PLANET_VERTEX } from '../../shaders/planet';
import { currentWarmth } from '../../store/universeStore';
import type { Planet } from '../../types/planet';
import { airColor, type SurfaceUniforms } from '../planets/appearance';
import { sphereLow } from '../shared';

const SHELL = 1.32;
const goal = new THREE.Color();

export const createAirMaterial = (p: Planet, surface: SurfaceUniforms) => new THREE.ShaderMaterial({
  vertexShader: PLANET_VERTEX,
  fragmentShader: ATMOSPHERE_FRAGMENT,
  uniforms: {
    uCenter: surface.uCenter,
    uRadius: surface.uRadius,
    uPole: surface.uPole,
    uFlat: surface.uFlat,
    uOpen: surface.uOpen,
    uShut: surface.uShut,
    uVeil: surface.uVeil,
    uMurk: surface.uMurk,
    uRim: surface.uRim,
    uDensity: { value: 0 },
    uShell: { value: SHELL },
    uAir: { value: airColor(p, new THREE.Color(), currentWarmth()) },
  },
  side: THREE.BackSide,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

export function Atmosphere({ planet, surface }: { planet: Planet; surface: SurfaceUniforms }) {
  const mesh = useRef<THREE.Mesh>(null);
  const latest = useRef(planet);
  latest.current = planet;

  const material = useMemo(() => createAirMaterial(latest.current, surface), [surface]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame((_, dt) => {
    const u = material.uniforms;
    const p = latest.current;
    u.uAir!.value.lerp(airColor(p, goal, currentWarmth()), 1 - Math.exp(-3 * dt));
    // Living worlds carry a visibly richer sky.
    u.uDensity!.value = Math.min(1.25, surface.uAtmos.value * (1.15 + surface.uLife.value * 0.7));
    if (!mesh.current) return;
    mesh.current.visible = u.uDensity!.value > 0.02;
    mesh.current.scale.set(SHELL, SHELL * surface.uFlat.value, SHELL);
  });

  return <mesh ref={mesh} geometry={sphereLow} material={material} />;
}
