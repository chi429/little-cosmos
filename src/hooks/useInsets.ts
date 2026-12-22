import { useEffect } from 'react';
import { useUi } from '../store/uiStore';

/** Tell the camera how much of the screen is covered. */
export function useInsets(top: number, right: number, bottom: number, left: number) {
  const setInsets = useUi((s) => s.setInsets);
  useEffect(() => setInsets({ top, right, bottom, left }), [top, right, bottom, left, setInsets]);
}
