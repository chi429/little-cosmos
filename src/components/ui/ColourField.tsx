import { Plus } from 'lucide-react';

export function ColourField({ legend, prefix, colors, value, plain, onChange }: {
  legend: string;
  /** Names each swatch, e.g. "Colour #a8765a". */
  prefix: string;
  colors: string[];
  value: string;
  /** The colour it has by nature, offered first, for things that needn't be given one. `face` is how to draw that, if not as water. */
  plain?: { color: string; chosen: boolean; onChoose: () => void; face?: string };
  onChange: (color: string) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 text-soft">{legend}</legend>
      <div className="-mx-1.5 flex flex-wrap">
        {plain && (
          <button type="button" aria-label={`Natural ${prefix.toLowerCase()}`} title="Natural" aria-pressed={plain.chosen} onClick={plain.onChoose} className="grid size-11 place-items-center rounded-full">
            <span className={`size-7 rounded-full transition-shadow ${plain.chosen ? 'shadow-[0_0_0_3px_var(--color-ink),0_0_0_5px_var(--color-paper)]' : ''}`} style={{ background: plain.face ?? `linear-gradient(135deg, #3fa3a0, ${plain.color} 45%, #0c2f52)` }} />
          </button>
        )}
        {colors.map((c) => (
          <button
            key={c} type="button" aria-label={`${prefix} ${c}`} aria-pressed={value === c}
            onClick={() => onChange(c)} className="grid size-11 place-items-center rounded-full"
          >
            <span className={`size-7 rounded-full transition-shadow ${value === c ? 'shadow-[0_0_0_3px_var(--color-ink),0_0_0_5px_var(--color-paper)]' : ''}`} style={{ background: c }} />
          </button>
        ))}
        <label className="grid size-11 place-items-center" title={`Custom ${prefix.toLowerCase()}`}>
          <span className="relative grid size-7 place-items-center overflow-hidden rounded-full border border-dashed border-soft text-soft focus-within:outline-2 focus-within:outline-star">
            <Plus size={14} />
            <input type="color" aria-label={`Custom ${prefix.toLowerCase()}`} value={value} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </span>
        </label>
      </div>
    </fieldset>
  );
}
