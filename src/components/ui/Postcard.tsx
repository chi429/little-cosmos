/** A picture with a paper edge and its name underneath. */
export function Postcard({ url, title, className = '' }: { url: string; title: string; className?: string }) {
  return (
    <figure className={`rounded-[5px] bg-paper p-2 pb-0 text-void shadow-[0_14px_40px_rgb(0_0_0/0.6)] ${className}`}>
      <img src={url} alt="" draggable={false} className="block aspect-[4/3] w-full rounded-[2px] bg-void object-cover" />
      <figcaption className="line-clamp-2 px-1 pt-1.5 pb-1 font-display text-[15px] leading-tight">{title}</figcaption>
    </figure>
  );
}
