import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { CORONA_FRAGMENT, CORONA_VERTEX, STAR_FRAGMENT, STAR_VERTEX } from '../../shaders/space';
import { useIsLowQuality } from '../../store/settingsStore';
import { STAR_RADIUS, quad, sharedUniforms, sphereHigh } from '../shared';

export function Star() {
  const low = useIsLowQuality();
  const { surface, corona } = useMemo(
    () => ({
      surface: new THREE.ShaderMaterial({
        vertexShader: STAR_VERTEX, fragmentShader: STAR_FRAGMENT, uniforms: { uTime: sharedUniforms.uTime },
      }),
      corona: new THREE.ShaderMaterial({
        vertexShader: CORONA_VERTEX,
        fragmentShader: CORONA_FRAGMENT,
        uniforms: {
          uTime: sharedUniforms.uTime, uSize: { value: STAR_RADIUS * 17 },
          uStar: { value: STAR_RADIUS }, uStrength: { value: 1 },
        },
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }),
    }),
    [],
  );
  // Without bloom, the corona carries the glow alone.
  corona.uniforms.uStrength!.value = low ? 1.25 : 0.85;
  useEffect(() => () => { surface.dispose(); corona.dispose(); }, [surface, corona]);
  return (
    <group raycast={() => null}>
      <mesh geometry={sphereHigh} material={surface} scale={STAR_RADIUS} raycast={() => null} />
      <mesh geometry={quad} material={corona} frustumCulled={false} raycast={() => null} />
    </group>
  );
}
