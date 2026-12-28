import { useEffect, useRef } from 'react';
import { focusPlanet } from '../../hooks/useFocusPlanet';
import { labelElements } from '../../scene/Labels';
import { carryingStep } from '../../missions/redGiant';
import { zoneGrip } from '../../scene/orbits/ZoneGrip';
import { useMissions } from '../../store/missionStore';
import { isDark } from '../../simulation/stars';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';

/** How far a finger can stray and still have only tapped. */
const TAP = 6;

/** Drag it and the warm zone goes too, with the star heating up or cooling down to match. The star's own panel has the same thing as a slider. */
export function ZoneHandle() {
  // It is the worlds that have to move when a star grows old, not the zone.
  const mode = useUniverse((s) => s.mode);
  const fixed = useMissions((s) => carryingStep({ mode }, s.progress) !== null);
  // A black hole has no warm zone to take hold of.
  const wanted = useUniverse((s) => (s.showHabitableZone || s.starSelected) && !isDark(s.star)) && !fixed;
  const free = useUi((s) => s.view === 'system' && !s.spectacle && !s.photo && !s.throwing && !s.dialog);
  const holding = useUi((s) => s.holdingZone);
  const start = useRef({ finger: -1, x: 0, y: 0, dx: 0, dy: 0, moved: false });
  const letGo = () => { start.current.finger = -1; zoneGrip.held = null; useUi.getState().setHoldingZone(false); };
  const show = wanted && free;
  useEffect(() => letGo, [show]);
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        ref={(el) => { zoneGrip.el = el; }}
        data-zone-handle
        className={`pointer-events-auto absolute top-0 left-0 grid size-11 touch-none place-items-center transition-opacity duration-200 select-none ${holding ? 'cursor-grabbing' : 'cursor-grab'}`}
        style={{ opacity: 0, visibility: 'hidden' }}
        onPointerDown={(e) => {
          if (e.button !== 0 || start.current.finger >= 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          // Held wherever it was touched, so it doesn't jump to the finger.
          start.current = { finger: e.pointerId, x: e.clientX, y: e.clientY, dx: zoneGrip.x - e.clientX, dy: zoneGrip.y - e.clientY, moved: false };
        }}
        onPointerMove={(e) => {
          const s = start.current;
          if (e.pointerId !== s.finger) return;
          if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < TAP) return;
          if (!s.moved) { s.moved = true; useUi.getState().setHoldingZone(true); }
          zoneGrip.held = { x: e.clientX + s.dx, y: e.clientY + s.dy };
        }}
        onPointerUp={(e) => {
          if (e.pointerId !== start.current.finger) return;
          letGo();
          if (start.current.moved) return;
          // It can cover a world going by, so a tap is passed on to one underneath.
          for (const [id, label] of labelElements)
            if (Math.hypot(Number(label.dataset.x) - e.clientX, Number(label.dataset.y) - e.clientY) < 26) return focusPlanet(id);
        }}
        onPointerCancel={(e) => { if (e.pointerId === start.current.finger) letGo(); }}
      >
        <span className={`grid size-7 place-items-center rounded-full border-2 border-leaf bg-void/85 text-leaf transition-transform duration-150 ${holding ? 'scale-125' : ''}`}>
          <svg viewBox="0 0 24 24" className="size-4" style={{ transform: 'rotate(var(--out, 0deg))' }} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 6 2.5 12 8 18M16 6l5.5 6L16 18" />
          </svg>
        </span>
        <span className="absolute top-full -mt-1.5 text-[13px] leading-tight whitespace-nowrap text-leaf [text-shadow:0_1px_6px_#04060c]">Warm zone</span>
      </div>
    </div>
  );
}
