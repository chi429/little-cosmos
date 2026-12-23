import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type Quality = 'auto' | 'low' | 'high';

interface SettingsState {
  quality: Quality;
  soundOn: boolean;
  volume: number;
  /** Worlds play as they go round, and light is strung between those that keep time. */
  music: boolean;
  autosave: boolean;
  showLabels: boolean;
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
      set: (patch) => set(patch),
    }),
    { name: 'little-cosmos:settings' },
  ),
);

export const isSmallDevice = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600);

export const useIsLowQuality = () =>
  useSettings((s) => (s.quality === 'auto' ? isSmallDevice() : s.quality === 'low'));
