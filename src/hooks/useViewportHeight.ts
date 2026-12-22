import { useSyncExternalStore } from 'react';
const subscribe = (cb: () => void) => {
  window.addEventListener('resize', cb);
  return () => window.removeEventListener('resize', cb);
};
export const useViewportHeight = () => useSyncExternalStore(subscribe, () => window.innerHeight);
