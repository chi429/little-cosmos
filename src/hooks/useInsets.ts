import { useEffect } from 'react';
import { useUi } from '../store/uiStore';

/** Tell the camera how much of the screen is covered. While land is being shaped, only the `tools` have a say. */
export function useInsets(top: number, right: number, bottom: number, left: number, tools = false) {
  const setInsets = useUi((s) => s.setInsets);
  const showing = useUi((s) => s.sculpting) === tools;
  useEffect(() => { if (showing) setInsets({ top, right, bottom, left }); }, [showing, top, right, bottom, left, setInsets]);
}
