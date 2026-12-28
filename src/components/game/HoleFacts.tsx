/** What is known about black holes, a card at a time. Shown in the panel of any star that is one. */
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { HOLE_CARDS } from '../../simulation/holeCards';
import { StampMark } from './StoneCard';

export function HoleFacts() {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <section aria-label="About black holes">
      <h3 className="mb-1 text-lg">What we know</h3>
      <ul className="-mx-1.5">
        {HOLE_CARDS.map(({ id, name, says, stamp, sources, news }) => {
          const here = open === id;
          return (
            <li key={id} className={`rounded-lg transition-colors ${here ? 'bg-raised-2/70' : ''}`}>
              <button type="button" aria-expanded={here} onClick={() => setOpen(here ? null : id)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1.5 text-left hover:bg-raised-2/70">
                <span className={`min-w-0 flex-1 ${here ? 'font-semibold' : ''}`}>{name}</span>
                {news && <span className="shrink-0 rounded-full border border-current px-2 py-0.5 text-[12px] leading-snug text-star">New</span>}
                <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-soft transition-transform ${here ? 'rotate-180' : ''}`} />
              </button>
              {here && (
                <div className="px-1.5 pb-2.5 text-sm">
                  <p>{says}</p>
                  {news && <p className="mt-1.5 text-soft">{news}</p>}
                  <p className="mt-2"><StampMark stamp={stamp} /></p>
                  <p className="mt-1.5 text-[13px] text-soft/85">{sources.map((s) => s.name).join('. ')}</p>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
