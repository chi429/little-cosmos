import { addAfterEffect, addEffect, useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useIsLowQuality, useSettings } from '../store/settingsStore';
import { useUi } from '../store/uiStore';
import { framedPaper, lens } from './lens';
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
      // A wallpaper is worth a few slow frames.
      const change = pace.frame(length, work / 1000, !low && !framedPaper() && useSettings.getState().quality === 'auto');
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

/** Milliseconds for sharper maps of land and sky to be drawn, once there is something to draw them for. */
const REDRAWN = 260;

/** Gets the shaders for a wallpaper ready while it is being framed, and then lifts Automatic out of Light. Until that is done the view stays as it was, instead of freezing. */
export function Finest() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const framing = useUi((s) => s.photo && s.wallpaper !== null);
  const auto = useSettings((s) => s.quality === 'auto');
  const low = useIsLowQuality();

  useEffect(() => {
    if (!framing) return;
    let gone = false;
    const lift = auto && low;
    const { showing, waiting } = cast(scene);
    lens.ready = prepare(gl, camera, low && !lift ? 'screen' : 'glow', [...showing, ...waiting]).then(() => {
      if (gone || !lift) return;
      useUi.getState().setFinest(true);
      return new Promise((resolve) => setTimeout(resolve, REDRAWN));
    });
    return () => {
      gone = true;
      lens.ready = Promise.resolve();
      useUi.getState().setFinest(false);
    };
    // Not when `low` changes, as that is what this does.
  }, [framing, auto, gl, scene, camera]); // eslint-disable-line
  return null;
}
