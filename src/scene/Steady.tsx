import { addAfterEffect, addEffect, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useIsLowQuality, useSettings } from '../store/settingsStore';
import { Pace } from './pace';
import { cast, prepare } from './prepare';

/** Watches how smoothly things are going, and makes the picture easier to draw if they aren't. */
export function Steady({ onSharpness }: { onSharpness: (sharpness: number) => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const low = useIsLowQuality();

  useEffect(() => {
    const pace = new Pace();
    let last = 0;
    let began = 0;
    let work = 0;
    let lightening = false;
    const before = addEffect(() => {
      began = performance.now();
      const length = last ? (began - last) / 1000 : 0;
      last = began;
      if (!length || lightening) return;
      const change = pace.frame(length, work / 1000, !low && useSettings.getState().quality === 'auto');
      if (change === 'light') {
        // Drawing straight to the screen takes other shaders, so those come first.
        lightening = true;
        const { showing, waiting } = cast(scene);
        void prepare(gl, camera, 'screen', [...showing, ...waiting]).then(() => useSettings.getState().set({ struggling: true }));
      } else if (change) onSharpness(change.sharpness);
    });
    const after = addAfterEffect(() => { work = performance.now() - began; });
    return () => { before(); after(); };
  }, [gl, scene, camera, low, onSharpness]);
  return null;
}
