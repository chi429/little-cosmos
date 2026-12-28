import { Bloom, EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode, type BloomEffect, type EffectComposer as Composer } from 'postprocessing';
import { createRef } from 'react';
import type { Material } from 'three';
import { isDarkSun, sunsOf } from '../../simulation/stars';
import { useUniverse } from '../../store/universeStore';
import { BentLight } from './BentLight';

/** What draws the glow, when there is one. */
export const composer = createRef<Composer>();
const bloom = createRef<BloomEffect>();

/** The glow's own shaders, by where they draw, so that they can be prepared too. Null until it has been set up. */
export function glowMaterials(): { within: Material[]; last: Material[] } | null {
  const passes = composer.current?.passes.slice(1) ?? []; // the first draws the scene itself
  if (!passes.length || !bloom.current) return null;
  const { luminancePass, mipmapBlurPass } = bloom.current;
  const blur = mipmapBlurPass as unknown as { downsamplingMaterial: Material; upsamplingMaterial: Material };
  return {
    within: [luminancePass.fullscreenMaterial, blur.downsamplingMaterial, blur.upsamplingMaterial],
    last: passes.map((p) => p.fullscreenMaterial),
  };
}

export function PostEffects() {
  // Bending light has a cost, so it is only set up while there is a black hole to bend it.
  const bending = useUniverse((s) => sunsOf(s.star).some(isDarkSun));
  return (
    <EffectComposer ref={composer} multisampling={4}>
      {[
        // Light is bent on its way here, and glows in the eye once it arrives: so the bending comes first.
        ...(bending ? [<BentLight key="bent" />] : []),
        <Bloom key="bloom" ref={bloom} mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.25} intensity={0.85} radius={0.72} />,
        <Vignette key="vignette" offset={0.28} darkness={0.62} />,
        <ToneMapping key="tone" mode={ToneMappingMode.ACES_FILMIC} />,
      ]}
    </EffectComposer>
  );
}
