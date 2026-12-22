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
