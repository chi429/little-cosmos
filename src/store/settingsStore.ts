import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { useUi } from './uiStore';

export type Quality = 'auto' | 'low' | 'high';

interface SettingsState {
  quality: Quality;
  soundOn: boolean;
  volume: number;
  /** Worlds play as they go round, and light is strung between those that keep time. */
  music: boolean;
  autosave: boolean;
  showLabels: boolean;
  /** Everyone who lives on a world can be seen. */
  showAnimals: boolean;
  /** This computer couldn't keep up with High, so Automatic means Light until the next visit. */
  struggling: boolean;
  set: (patch: Partial<Omit<SettingsState, 'set'>>) => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      quality: 'auto',
      soundOn: true,
      volume: 0.5,
      music: false,
      autosave: true,
      showLabels: true,
      showAnimals: true,
      struggling: false,
      set: (patch) => set(patch),
    }),
    { name: 'little-cosmos:settings', partialize: ({ struggling: _, ...kept }) => kept },
  ),
);

export const isSmallDevice = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600);

export const useIsLowQuality = () => {
  // A wallpaper is looked at for weeks, so a phone puts everything it has into one while it is being framed.
  const finest = useUi((s) => s.finest);
  return useSettings((s) => (s.quality === 'auto' ? (s.struggling || isSmallDevice()) && !finest : s.quality === 'low'));
};
