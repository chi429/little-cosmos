import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useUi } from '../../store/uiStore';
import { IconButton } from './Button';

/** `leaf` is which page of it is open, if it has any. Each starts at the top, and going back finds the first where it was left. */
export function Dialog({ title, children, wide, leaf }: { title: string; children: ReactNode; wide?: boolean; leaf?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const left = useRef(0);
  useLayoutEffect(() => { if (box.current) box.current.scrollTop = leaf ? 0 : left.current; }, [leaf]);
  const close = useUi((s) => s.close);
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={close}
      onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}
      className={`panel m-auto max-h-[88dvh] w-[calc(100vw-24px)] overflow-hidden p-0 text-paper ${wide ? 'max-w-2xl' : 'max-w-md'}`}
    >
      <div className="flex max-h-[88dvh] flex-col">
        <header className="flex items-center justify-between gap-4 py-3 pr-3 pl-6">
          <h2 className="text-2xl">{title}</h2>
          <IconButton label="Close" onClick={() => ref.current?.close()}><X size={20} /></IconButton>
        </header>
        <div ref={box} onScroll={(e) => { if (!leaf) left.current = e.currentTarget.scrollTop; }} className="scroll-quiet overflow-y-auto px-6 pb-6">{children}</div>
      </div>
    </dialog>
  );
}
