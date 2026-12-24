import { useEffect } from 'react';
import { useUi } from '../store/uiStore';

/** Whose interface is on show: the usual one, the sculpting tools, or the few things there are down on the ground. */
export type Mode = 'usual' | 'sculpting' | 'down';

/** Tell the camera how much of the screen is covered. Only the interface on show has a say. */
export function useInsets(top: number, right: number, bottom: number, left: number, mode: Mode = 'usual') {
  const setInsets = useUi((s) => s.setInsets);
  const showing = useUi((s): Mode => (s.sculpting ? 'sculpting' : s.down ? 'down' : 'usual')) === mode;
  useEffect(() => { if (showing) setInsets({ top, right, bottom, left }); }, [showing, top, right, bottom, left, setInsets]);
}
