import type { CSSProperties } from 'react';

/** A picture with a paper edge and its name underneath. */
export function Postcard({ url, title, shape = 4 / 3, className = '', style }: { url: string; title: string; /** Width over height. */ shape?: number; className?: string; style?: CSSProperties }) {
  return (
    <figure className={`rounded-[5px] bg-paper p-2 pb-0 text-void shadow-[0_14px_40px_rgb(0_0_0/0.6)] ${className}`} style={style}>
      <img src={url} alt="" draggable={false} className="block w-full rounded-[2px] bg-void object-cover" style={{ aspectRatio: shape }} />
      <figcaption className="px-1 pt-1.5 pb-1 font-display text-[15px] leading-tight"><span className="line-clamp-2">{title}</span></figcaption>
    </figure>
  );
}
