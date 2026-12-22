export function Toggle({ label, checked, onChange, note }: { label: string; checked: boolean; onChange: (v: boolean) => void; note?: string }) {
  return (
    <label className="flex min-h-11 items-center justify-between gap-4">
      <span>
        <span className={note ? '' : 'text-soft'}>{label}</span>
        {note && <span className="block text-sm text-soft">{note}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          className="peer absolute inset-0 z-10 cursor-pointer opacity-0"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="h-7 w-12 rounded-full bg-raised-2 transition-colors peer-checked:bg-star peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-star" />
        <span className="absolute top-1 left-1 size-5 rounded-full bg-paper transition-transform peer-checked:translate-x-5 peer-checked:bg-void" />
      </span>
    </label>
  );
}
