import { X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useUi, type SheetState } from '../../store/uiStore';
import { clamp } from '../../utils/math';
import { IconButton } from '../ui/Button';

export const PEEK = 86;
const ORDER: SheetState[] = ['collapsed', 'half', 'full'];

export const sheetHeight = (state: SheetState, viewport: number) =>
  state === 'collapsed' ? PEEK : state === 'half' ? Math.round(clamp(viewport * 0.44, 240, 420)) : viewport - Math.max(84, viewport * 0.16);

/** Drag the handle, or tap it, to move between peek, half and full. */
export function BottomSheet({ label, header, children, onClose, viewport }: { label: string; header: ReactNode; children: ReactNode; onClose: () => void; viewport: number }) {
  const sheet = useUi((s) => s.sheet);
  const setSheet = useUi((s) => s.setSheet);
  const [drag, setDrag] = useState<number | null>(null);
  const from = useRef({ y: 0, h: 0, moved: false });
  const body = useRef<HTMLDivElement>(null);
  const height = drag ?? sheetHeight(sheet, viewport);

  useEffect(() => { if (sheet === 'collapsed') body.current?.scrollTo(0, 0); }, [sheet]);

  const release = () => {
    if (drag === null) return;
    if (drag < PEEK - 34) onClose();
    else setSheet(ORDER.reduce((a, b) => (Math.abs(sheetHeight(b, viewport) - drag) < Math.abs(sheetHeight(a, viewport) - drag) ? b : a)));
    setDrag(null);
  };

  return (
    <section
      aria-label={label}
      data-sheet={sheet}
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-30 mx-auto flex max-w-[560px] flex-col overflow-hidden rounded-t-[22px] border border-b-0 border-line bg-ink shadow-[0_-14px_40px_rgb(0_0_0/0.5)]"
      style={{ height, transition: drag === null ? 'height .34s cubic-bezier(.2,.85,.25,1)' : 'none', paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <button
        type="button"
        aria-label={sheet === 'full' ? 'Shrink inspector' : 'Expand inspector'}
        className="h-7 w-full shrink-0 cursor-grab touch-none"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, h: height, moved: false }; }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const dy = from.current.y - e.clientY;
          if (Math.abs(dy) > 4) from.current.moved = true;
          if (from.current.moved) setDrag(clamp(from.current.h + dy, 20, sheetHeight('full', viewport)));
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onClick={() => { if (!from.current.moved) setSheet(sheet === 'collapsed' ? 'half' : sheet === 'half' ? 'full' : 'half'); from.current.moved = false; }}
      >
        <span className="mx-auto block h-1 w-10 rounded-full bg-soft/50" />
      </button>
      <div className="flex shrink-0 items-start gap-1 pr-2 pl-3">
        {header}
        <IconButton label="Close inspector" onClick={onClose}><X size={20} /></IconButton>
      </div>
      <div ref={body} className={`scroll-quiet min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-3 pb-6 ${sheet === 'collapsed' && drag === null ? 'invisible' : ''}`}>
        {children}
      </div>
    </section>
  );
}
