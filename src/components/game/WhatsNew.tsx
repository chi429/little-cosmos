import { useEffect, useState } from 'react';
import { RELEASES, markSeen, unseen } from '../../releases';
import { Dialog } from '../ui/Dialog';

const day = (date: string) => new Date(`${date}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

export function WhatsNew() {
  const [fresh] = useState(unseen); // counted once, as opening this is what makes them seen
  useEffect(markSeen, []);
  return (
    <Dialog title="What’s new">
      <ol className="flex flex-col">
        {RELEASES.map((r, i) => (
          <li key={r.id} className="border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0">
            <p className="flex items-center gap-2 text-sm text-soft">
              <time dateTime={r.date}>{day(r.date)}</time>
              {i < fresh && <span className="rounded-full bg-star px-2 py-0.5 text-xs font-semibold text-void">New</span>}
            </p>
            <h3 className="mt-0.5 text-lg">{r.title}</h3>
            <ul className="mt-1 flex list-disc flex-col gap-1 pl-5 text-soft marker:text-star">
              {r.notes.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </li>
        ))}
      </ol>
    </Dialog>
  );
}
