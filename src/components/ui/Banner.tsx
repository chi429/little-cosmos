import type { ReactNode } from 'react';

/** Says what an unusual view is showing, with a way back that is always in reach. */
/** With `wrap`, what it offers goes underneath when there is no room beside the words. */
export function Banner({ title, note, testId, wrap, className = '', children }: { title: string; note: string; testId?: string; wrap?: boolean; className?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={`panel settle pointer-events-auto flex min-w-0 items-center gap-x-3 gap-y-1.5 ${wrap ? 'flex-wrap' : ''} py-1.5 pr-1.5 pl-4 ${className}`}>
      <div className={`min-w-0 flex-1 ${wrap ? 'basis-36' : ''}`}>
        <h2 className="line-clamp-2 text-lg leading-tight">{title}</h2>
        <p className="line-clamp-3 text-sm leading-tight text-soft" data-testid={testId}>{note}</p>
      </div>
      {children}
    </section>
  );
}
