import { create } from 'zustand';

export type Dialog =
  | 'intro' | 'save' | 'load' | 'settings' | 'help' | 'collection' | 'add-planet' | 'complete' | null;
export type SheetState = 'collapsed' | 'half' | 'full';
/** 'sizes' lines every world up at its real size. */
export type CameraView = 'system' | 'planet' | 'star' | 'sizes';
export type PulseKind = 'create' | 'remove' | 'water' | 'air' | 'life';

export interface Pulse {
  id: number;
  kind: PulseKind;
  planetId: string;
  /** Used when the world no longer exists. */
  at?: { x: number; y: number; z: number; radius: number };
}
export interface Toast {
  id: number;
  title: string;
  body?: string;
}

/** Screen edges covered by the interface, in CSS pixels. */
export interface Insets { top: number; right: number; bottom: number; left: number }

interface UiState {
  dialog: Dialog;
  sheet: SheetState;
  view: CameraView;
  /** The close-up shows the world's dark side. */
  night: boolean;
  /** Bumped to replay a camera move even if the view is unchanged. */
  viewNonce: number;
  /** The distance control is being dragged; the scene previews the zone. */
  tuningOrbit: boolean;
  /** The tilt control is being dragged; the scene shows the world's axis. */
  tuningTilt: boolean;
  /** Moon being restyled, oldest first; the camera steps back to show it. */
  moon: number | null;
  /** Moon spiralling in by itself, if one is. */
  falling: number | null;
  /** A moon is breaking up, or a world's first lights are coming on: the interface fades out and rewards wait their turn. */
  spectacle: boolean;
  insets: Insets;
  pulses: Pulse[];
  toasts: Toast[];
  open: (dialog: Dialog) => void;
  close: () => void;
  setSheet: (sheet: SheetState) => void;
  setView: (view: CameraView) => void;
  /** Turns the close-up to the dark side, or back to the sunlit one. */
  setNight: (on: boolean) => void;
  setTuningOrbit: (on: boolean) => void;
  setTuningTilt: (on: boolean) => void;
  setMoon: (moon: number | null) => void;
  setFalling: (moon: number | null) => void;
  setSpectacle: (on: boolean) => void;
  setInsets: (insets: Insets) => void;
  pulse: (p: Omit<Pulse, 'id'>) => void;
  endPulse: (id: number) => void;
  toast: (title: string, body?: string) => void;
  dismissToast: (id: number) => void;
}

let next = 1;

export const useUi = create<UiState>()((set) => ({
  dialog: 'intro',
  sheet: 'half',
  view: 'system',
  night: false,
  viewNonce: 0,
  tuningOrbit: false,
  tuningTilt: false,
  moon: null,
  falling: null,
  spectacle: false,
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
  pulses: [],
  toasts: [],
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null }),
  setSheet: (sheet) => set({ sheet }),
  setView: (view) => set((s) => ({ view, night: false, viewNonce: s.viewNonce + 1 })),
  setNight: (night) => set((s) => ({ view: 'planet', night, viewNonce: s.viewNonce + 1 })),
  setTuningOrbit: (tuningOrbit) => set({ tuningOrbit }),
  setTuningTilt: (tuningTilt) => set({ tuningTilt }),
  setMoon: (moon) => set({ moon }),
  setFalling: (falling) => set({ falling }),
  setSpectacle: (spectacle) => set({ spectacle }),
  setInsets: (insets) =>
    set((s) =>
      (Object.keys(insets) as (keyof Insets)[]).every((k) => s.insets[k] === insets[k]) ? s : { insets },
    ),
  pulse: (p) => set((s) => ({ pulses: [...s.pulses.slice(-5), { ...p, id: next++ }] })),
  endPulse: (id) => set((s) => ({ pulses: s.pulses.filter((p) => p.id !== id) })),
  toast: (title, body) => set((s) => ({ toasts: [...s.toasts.slice(-2), { id: next++, title, body }] })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
