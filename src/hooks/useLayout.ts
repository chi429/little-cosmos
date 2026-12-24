import { useSyncExternalStore } from 'react';

export type Layout = 'desktop' | 'portrait' | 'landscape';

const read = (): Layout => {
  const { innerWidth: w, innerHeight: h } = window;
  if (w >= 900 && h >= 540) return 'desktop';
  return w > h ? 'landscape' : 'portrait';
};
const subscribe = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
export const useLayout = () => useSyncExternalStore(subscribe, read);

/** True when there are fewer CSS pixels across than this, once `taken` of them are used up. */
export const useNarrow = (below: number, taken = 0) =>
  useSyncExternalStore(subscribe, () => window.innerWidth - taken < below);

/** The size of the window, in CSS pixels. */
export const useScreen = () => ({ width: useSyncExternalStore(subscribe, () => window.innerWidth), height: useSyncExternalStore(subscribe, () => window.innerHeight) });
