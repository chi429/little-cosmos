/** What there is to know about a stone, one look at a time. The same wherever it is shown: in the hand, or on its shelf. */
import { Atom, ExternalLink, Flashlight, Gem, Microscope, Zap } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Find } from '../../simulation/finds';
import { CARDS, ELEMENT_CARDS, LINES_FROM, RAINBOW, STAMPS, TOOLS, colorOf, sourcesOf, type Element, type Source, type Stamp } from '../../simulation/materials';
import { beadOf, sliceRows } from '../../simulation/slide';
import { Sample } from './StonePicture';

export type Look = 'stone' | 'grains' | 'atoms' | 'spark' | 'torch';

const LOOKS: readonly { id: Look; label: string; icon: ReactNode }[] = [
  { id: 'stone', label: 'Stone', icon: <Gem size={20} /> },
  { id: 'grains', label: 'Grains', icon: <Microscope size={20} /> },
  { id: 'atoms', label: 'Made of', icon: <Atom size={20} /> },
  { id: 'spark', label: 'Spark', icon: <Zap size={20} /> },
  { id: 'torch', label: 'Torch', icon: <Flashlight size={20} /> },
];
/** Closer and closer looks, and the tools that rovers carry. */
/** `nudge` is the one that somebody is meant to try next. */
export function LookBar({ look, onLook, nudge, ref }: { look: Look; onLook: (look: Look) => void; nudge?: Look; ref?: Ref<HTMLDivElement> }) {
  return (
    <div ref={ref} role="toolbar" aria-label="Look closer" className="flex justify-between border-t border-line p-1.5">
      {LOOKS.map(({ id, label, icon }) => (
        <button key={id} type="button" aria-pressed={look === id} onClick={() => onLook(id)}
          className={`flex h-13 min-w-11 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[12.5px] leading-none whitespace-nowrap transition-colors active:scale-95 max-[359px]:text-[11.5px] ${look === id ? 'bg-raised-2 text-star' : nudge === id ? 'text-star ring-1 ring-star/60 hover:bg-raised' : 'text-soft hover:bg-raised hover:text-paper'}`}>
          {icon}{label}
        </button>
      ))}
    </div>
  );
}

/** How sure anybody is of it. */
export function StampMark({ stamp }: { stamp: Stamp }) {
  const { label, why } = STAMPS[stamp];
  return <span title={why} className="inline-flex items-center rounded-full border border-current px-2.5 py-0.5 text-[12.5px] leading-snug whitespace-nowrap text-leaf">{label}</span>;
}
/** Where a fact comes from. On a shelf it leads there; in the hand it is only the name, so that nobody leaves the game by accident. */
function SourceLink({ source: { name, link }, linked }: { source: Source; linked: boolean }) {
  if (!linked) return <span className="inline-block py-1 text-[13px] text-soft/85">{name}</span>;
  return (
    <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-soft underline decoration-line underline-offset-4 hover:text-paper">
      <span>{name}</span><ExternalLink size={13} aria-hidden="true" className="shrink-0" /><span className="sr-only"> (opens a web page)</span>
    </a>
  );
}

const DOTS = 280;
/** Slices that have been worked out already. */
const slices = new Map<string, ImageData>();
function Slide({ find, own }: { find: Find; own: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const key = `${find} ${beadOf(own)}`;
  const [ready, setReady] = useState('');
  useEffect(() => {
    const show = (image: ImageData) => { ref.current?.getContext('2d')?.putImageData(image, 0, 0); setReady(key); };
    const before = slices.get(key);
    if (before) { show(before); return; }
    const image = new ImageData(DOTS, DOTS);
    let [row, frame] = [0, 0];
    const more = () => {
      const until = performance.now() + 9;
      while (row < DOTS && performance.now() < until) { sliceRows(find, DOTS, beadOf(own), image.data, row, row + 4); row += 4; }
      if (row < DOTS) frame = requestAnimationFrame(more);
      else { slices.set(key, image); show(image); }
    };
    more();
    return () => cancelAnimationFrame(frame);
  }, [find, own, key]);
  return (
    <span className="relative block aspect-square w-[clamp(112px,34vw,168px)] shrink-0 overflow-hidden rounded-full bg-void ring-3 ring-raised-2">
      <canvas ref={ref} width={DOTS} height={DOTS} className={`size-full transition-opacity duration-300 ${ready === key ? '' : 'opacity-0'}`} aria-hidden="true" />
      <span aria-hidden="true" className="absolute inset-0 rounded-full shadow-[inset_0_0_22px_6px_rgb(4_6_12/0.62)]" />
    </span>
  );
}

/** All of them in a row, to choose from. */
function Samples({ elements, chosen, onChoose, even = false }: { elements: readonly Element[]; chosen: Element | null; onChoose: (e: Element) => void; even?: boolean }) {
  return (
    <ul className="flex flex-wrap items-end gap-x-1 gap-y-1.5">
      {elements.map((e, i) => (
        <li key={e}>
          <button type="button" aria-pressed={chosen === e} onClick={() => onChoose(e)}
            className={`flex min-w-14 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[13px] leading-tight transition-colors ${chosen === e ? 'bg-raised-2 text-paper' : 'text-soft hover:bg-raised hover:text-paper'}`}>
            <Sample element={e} size={even ? 42 : 58 - Math.min(i, 5) * 3} />
            {ELEMENT_CARDS[e].name}
          </button>
        </li>
      ))}
    </ul>
  );
}

const across = (nm: number) => ((nm - RAINBOW[0]) / (RAINBOW[1] - RAINBOW[0])) * 100;
const ink = (nm: number) => `rgb(${colorOf(nm).map((c) => Math.round(c * 255)).join(' ')})`;
const BAND = `linear-gradient(to right, ${Array.from({ length: 17 }, (_, i) => ink(RAINBOW[0] + (i * (RAINBOW[1] - RAINBOW[0])) / 16)).join(', ')})`;
/** The light of the flash, spread out into a rainbow: dark, but for the lines of whatever is in the stone. */
function Rainbow({ elements, chosen }: { elements: readonly Element[]; chosen: Element | null }) {
  return (
    <div role="img" aria-label={`The flash, spread out into a rainbow. ${chosen ? `The lines of ${ELEMENT_CARDS[chosen].name.toLowerCase()} are lit.` : 'Each ingredient has lines of its own.'}`}
      className="relative h-14 w-full overflow-hidden rounded-lg bg-void ring-1 ring-line">
      <span className="absolute inset-0 opacity-[0.17]" style={{ background: BAND }} />
      {elements.flatMap((e) => ELEMENT_CARDS[e].lines.map((nm) => (
        <span key={`${e} ${nm}`} style={{ left: `${across(nm)}%`, background: ink(nm), boxShadow: `0 0 9px 1px ${ink(nm)}` }}
          className={`absolute inset-y-0 w-[2.5px] -translate-x-1/2 transition-opacity duration-300 ${chosen && chosen !== e ? 'opacity-[0.12]' : ''}`} />
      )))}
    </div>
  );
}

/** One look at a stone. */
export function StoneLook({ find, own, look, linked = false }: { find: Find; own: number; look: Look; linked?: boolean }) {
  const card = CARDS[find];
  const [chosen, setChosen] = useState<Element | null>(null);
  useEffect(() => setChosen(null), [find, look]);
  const choose = (e: Element) => setChosen((was) => (was === e ? null : e));
  if (look === 'stone')
    return (
      <>
        <p>{card.how}</p>
        <p className="mt-2 text-soft">{card.where}</p>
        <p className="mt-2.5 flex flex-wrap items-center gap-x-3"><StampMark stamp={card.stamp} /><SourceLink linked={linked} source={card.source} /></p>
      </>
    );
  if (look === 'grains')
    return (
      <div className="flex items-center gap-4">
        <Slide find={find} own={own} />
        <div className="min-w-0">
          <p>{card.close}</p>
          {card.grains.length > 0 && (
            <ul className="mt-2.5 flex flex-col gap-1 text-sm text-soft">
              {card.grains.map((g) => <li key={g.name} className="flex items-center gap-2"><span aria-hidden="true" className="size-3 shrink-0 rounded-full ring-1 ring-line" style={{ background: g.color }} />{g.name}</li>)}
            </ul>
          )}
        </div>
      </div>
    );
  if (look === 'atoms') {
    const e = chosen ?? card.elements[0]!;
    return (
      <>
        <p className="mb-1.5">{card.elements.length > 1 ? 'Everything in it, the most first.' : 'There’s only one thing in it.'}</p>
        <Samples elements={card.elements} chosen={e} onChoose={setChosen} />
        <p className="mt-2" aria-live="polite"><strong className="font-semibold">{ELEMENT_CARDS[e].name}.</strong> {ELEMENT_CARDS[e].alone} {ELEMENT_CARDS[e].known}</p>
        <p className="flex flex-wrap gap-x-4">{sourcesOf(e).map((s) => <SourceLink key={s.link} linked={linked} source={s} />)}</p>
      </>
    );
  }
  if (look === 'spark')
    return (
      <>
        <Rainbow elements={card.elements} chosen={chosen} />
        <div className="mt-1.5"><Samples elements={card.elements} chosen={chosen} onChoose={choose} even /></div>
        <p className="mt-1.5">{TOOLS.spark.says}</p>
        <p className="flex flex-wrap gap-x-4"><SourceLink linked={linked} source={TOOLS.spark.source} /><SourceLink linked={linked} source={{ ...LINES_FROM, name: 'NIST, for the colours' }} /></p>
      </>
    );
  const says = card.glow ? { says: card.glow.why, source: card.glow.source } : TOOLS.quiet;
  return (
    <>
      <p>{says.says}</p>
      <SourceLink linked={linked} source={says.source} />
      <p className="text-soft">{TOOLS.torch.says}</p>
      <SourceLink linked={linked} source={TOOLS.torch.source} />
    </>
  );
}
