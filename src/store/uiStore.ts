import { create } from 'zustand';
import type { Find } from '../simulation/finds';
import type { Visitor } from '../simulation/visitors';
import type { Creature, SculptTool } from '../types/planet';
import type { Scope } from '../simulation/reach';
import type { WallpaperShape } from '../simulation/wallpaper';

export type Dialog =
  | 'intro' | 'save' | 'load' | 'settings' | 'help' | 'collection' | 'add-planet' | 'complete' | 'question' | 'news' | 'home-screen' | null;
export type SheetState = 'collapsed' | 'half' | 'full';
/** 'sizes' lines every world up at its real size; 'visitor' travels along with something passing through. */
export type CameraView = 'system' | 'planet' | 'star' | 'sizes' | 'visitor';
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

/** A stone somebody is holding. `fresh` says that it's the first of its kind they have found, and `own` tells it from others like it. */
export interface Held { kind: Find; own: number; from: 'ground' | 'pocket'; fresh: boolean }

/** Something only the player can decide, and what happens if they say yes. */
export interface Question { title: string; body: string; yes: string; no: string; then: () => void }

/** Screen edges covered by the interface, in CSS pixels. */
export interface Insets { top: number; right: number; bottom: number; left: number }

interface UiState {
  dialog: Dialog;
  /** What is being asked, while the dialog is a question. */
  question: Question | null;
  sheet: SheetState;
  view: CameraView;
  /** How much of a wide system the overview takes in. */
  scope: Scope;
  /** The close-up shows the world's dark side. */
  night: boolean;
  /** Bumped to replay a camera move even if the view is unchanged. */
  viewNonce: number;
  /** Worlds orbit at their real sizes, round a star at its own. */
  realSizes: boolean;
  /** The distance control is being dragged; the scene previews the zone. */
  tuningOrbit: boolean;
  /** The warm zone is being dragged in the scene, so the camera holds still. */
  holdingZone: boolean;
  /** The living world being dragged after the warm zone, so the camera holds still for that too. */
  carrying: string | null;
  /** The tilt control is being dragged; the scene shows the world's axis. */
  tuningTilt: boolean;
  /** Moon being restyled, oldest first; the camera steps back to show it. */
  moon: number | null;
  /** Moon spiralling in by itself, if one is. */
  falling: number | null;
  /** A big moment is playing, such as a moon breaking up: the interface fades out and rewards wait their turn. */
  spectacle: boolean;
  /** The camera is out: only its own controls show, and rewards wait here too. */
  photo: boolean;
  /** The selected world's land is being shaped by hand: the tools take the place of everything else. */
  sculpting: boolean;
  tool: SculptTool;
  /** Which of the brush sizes is in use. */
  brush: number;
  /** Standing on the selected world rather than looking down at it; see simulation/stroll.ts. */
  down: boolean;
  /** The egg in the player's hand, looking for somewhere to be put down. */
  basket: Creature | null;
  /** The stone in the player's hand, being looked at. */
  held: Held | null;
  /** Animals are out of the way for a picture. They are back as soon as the camera is put away. */
  hiding: boolean;
  /** The shape of wallpaper the camera makes, or null for an ordinary picture. */
  wallpaper: WallpaperShape | null;
  /** A wallpaper is being framed, and everything is ready to be drawn at its best. */
  finest: boolean;
  /** Dragging sends a comet instead of turning the view. */
  throwing: boolean;
  /** What is passing through the system, if anything is. */
  visitor: Pick<Visitor, 'id' | 'kind' | 'planetId'> | null;
  insets: Insets;
  pulses: Pulse[];
  toasts: Toast[];
  open: (dialog: Dialog) => void;
  close: () => void;
  ask: (question: Question) => void;
  setSheet: (sheet: SheetState) => void;
  setView: (view: CameraView, scope?: Scope) => void;
  /** Turns the close-up to the dark side, or back to the sunlit one. */
  setNight: (on: boolean) => void;
  setRealSizes: (on: boolean) => void;
  setTuningOrbit: (on: boolean) => void;
  setHoldingZone: (on: boolean) => void;
  setCarrying: (id: string | null) => void;
  setTuningTilt: (on: boolean) => void;
  setMoon: (moon: number | null) => void;
  setFalling: (moon: number | null) => void;
  setSpectacle: (on: boolean) => void;
  /** Also ends any big moment, so the camera can take over from it without the panels showing in between. */
  setPhoto: (on: boolean) => void;
  /** Moves in close to begin with, and comes back round to the day side afterwards. */
  setSculpting: (on: boolean) => void;
  /** Goes down to the selected world, or comes back up from it. */
  setDown: (on: boolean) => void;
  setBasket: (kind: Creature | null) => void;
  setHeld: (held: Held | null) => void;
  setHiding: (on: boolean) => void;
  setTool: (tool: SculptTool) => void;
  setBrush: (brush: number) => void;
  setWallpaper: (shape: WallpaperShape | null) => void;
  setFinest: (finest: boolean) => void;
  setThrowing: (on: boolean) => void;
  setVisitor: (visitor: UiState['visitor']) => void;
  setInsets: (insets: Insets) => void;
  pulse: (p: Omit<Pulse, 'id'>) => void;
  endPulse: (id: number) => void;
  toast: (title: string, body?: string) => void;
  dismissToast: (id: number) => void;
}

let next = 1;

export const useUi = create<UiState>()((set) => ({
  dialog: 'intro',
  question: null,
  sheet: 'half',
  view: 'system',
  scope: 'all',
  night: false,
  viewNonce: 0,
  realSizes: false,
  tuningOrbit: false,
  holdingZone: false,
  carrying: null,
  tuningTilt: false,
  moon: null,
  falling: null,
  spectacle: false,
  photo: false,
  sculpting: false,
  tool: 'mountain',
  brush: 1,
  down: false,
  basket: null,
  held: null,
  hiding: false,
  wallpaper: null,
  finest: false,
  throwing: false,
  visitor: null,
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
  pulses: [],
  toasts: [],
  open: (dialog) => set({ dialog }),
  close: () => set({ dialog: null, question: null }),
  ask: (question) => set({ dialog: 'question', question }),
  setSheet: (sheet) => set({ sheet }),
  setView: (view, scope = 'all') => set((s) => ({ view, scope, night: false, throwing: false, sculpting: false, down: false, basket: null, held: null, viewNonce: s.viewNonce + 1 })),
  setNight: (night) => set((s) => ({ view: 'planet', night, throwing: false, sculpting: false, down: false, basket: null, held: null, viewNonce: s.viewNonce + 1 })),
  setRealSizes: (realSizes) => set({ realSizes }),
  setTuningOrbit: (tuningOrbit) => set({ tuningOrbit }),
  setHoldingZone: (holdingZone) => set({ holdingZone }),
  setCarrying: (carrying) => set({ carrying }),
  setTuningTilt: (tuningTilt) => set({ tuningTilt }),
  setMoon: (moon) => set({ moon }),
  setFalling: (falling) => set({ falling }),
  setSpectacle: (spectacle) => set({ spectacle }),
  setPhoto: (photo) => set(photo ? { photo, spectacle: false, throwing: false, sculpting: false, held: null } : { photo, hiding: false }),
  setSculpting: (sculpting) => set((s) => ({ view: 'planet', night: false, moon: null, throwing: false, photo: false, sculpting, down: false, basket: null, held: null, viewNonce: s.viewNonce + 1 })),
  // Coming up, the camera has to set out for its usual place; going down, it follows the ground.
  setDown: (down) => set((s) => (s.down === down ? s : { view: 'planet', night: false, moon: null, throwing: false, sculpting: false, down, basket: down ? s.basket : null, held: null, viewNonce: s.viewNonce + (down ? 0 : 1) })),
  setBasket: (basket) => set({ basket }),
  setHeld: (held) => set({ held }),
  setHiding: (hiding) => set({ hiding }),
  setTool: (tool) => set({ tool }),
  setBrush: (brush) => set({ brush }),
  setWallpaper: (wallpaper) => set({ wallpaper }),
  setFinest: (finest) => set({ finest }),
  setThrowing: (throwing) => set({ throwing }),
  setVisitor: (visitor) => set({ visitor }),
  setInsets: (insets) =>
    set((s) =>
      (Object.keys(insets) as (keyof Insets)[]).every((k) => s.insets[k] === insets[k]) ? s : { insets },
    ),
  pulse: (p) => set((s) => ({ pulses: [...s.pulses.slice(-5), { ...p, id: next++ }] })),
  endPulse: (id) => set((s) => ({ pulses: s.pulses.filter((p) => p.id !== id) })),
  toast: (title, body) => set((s) => ({ toasts: [...s.toasts.slice(-2), { id: next++, title, body }] })),
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
