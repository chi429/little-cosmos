import { useEffect } from 'react';
import { useUi, type Toast } from '../../store/uiStore';

function Item({ toast }: { toast: Toast }) {
  const dismiss = useUi((s) => s.dismissToast);
  useEffect(() => {
    const t = setTimeout(() => dismiss(toast.id), 4500);
    return () => clearTimeout(t);
  }, [toast.id, dismiss]);
  return (
    <button type="button" onClick={() => dismiss(toast.id)} className="settle pointer-events-auto rounded-2xl bg-paper px-5 py-3 text-left text-void shadow-xl">
      <span className="block font-semibold">{toast.title}</span>
      {toast.body && <span className="block text-sm text-void/75">{toast.body}</span>}
    </button>
  );
}

export function Toasts({ className }: { className: string }) {
  const toasts = useUi((s) => s.toasts);
  return <div role="status" className={`pointer-events-none absolute z-40 flex flex-col items-center gap-2 ${className}`}>{toasts.map((t) => <Item key={t.id} toast={t} />)}</div>;
}
