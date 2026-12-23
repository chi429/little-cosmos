import { ArrowLeft, Camera, Download } from 'lucide-react';
import { useEffect } from 'react';
import { asFile, keep, savesBySharing } from '../../app/pictures';
import { FRAMES } from '../../simulation/subjects';
import { useAlbum, type Shown } from '../../store/albumStore';
import { useUi } from '../../store/uiStore';
import { Button } from '../ui/Button';
import { DeleteButton } from './PlanetInspector';

const day = (at: number) => new Date(at).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });

/** Pictures the player has taken, with an empty frame for each thing still to be found. */
export function Album({ onOpen }: { onOpen: (picture: Shown) => void }) {
  const pictures = useAlbum((s) => s.pictures);
  const kept = useAlbum((s) => s.kept);
  useEffect(() => { void useAlbum.getState().load(); }, []);
  const framed = FRAMES.map((f) => ({ ...f, picture: pictures.find((p) => p.subject === f.subject) }));
  const hung = new Set(framed.map((f) => f.picture?.id));
  const rest = pictures.filter((p) => !hung.has(p.id));
  const camera = () => { useUi.getState().close(); useUi.getState().setPhoto(true); };
  return (
    <section aria-label="Album">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="text-lg">Album</h3>
        <Button className="px-3.5 text-sm" icon={<Camera size={16} />} onClick={camera}>Take a picture</Button>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {framed.map(({ subject, title, hint, picture }, i) => (
          <li key={subject}>
            {picture ? (
              <button type="button" onClick={() => onOpen(picture)} aria-label={`Open ${picture.title}`}
                className="block w-full rounded-[4px] bg-paper p-1.5 pb-0 text-left text-void transition-transform duration-200 hover:-translate-y-0.5" style={{ rotate: `${[-1.2, 0.8, -0.5, 1.3][i % 4]}deg` }}>
                <img src={picture.url} alt="" className="block aspect-[4/3] w-full rounded-[2px] bg-void object-cover" />
                <span className="line-clamp-2 px-0.5 py-1 text-[13px] leading-tight">{picture.title}</span>
              </button>
            ) : (
              <div className="flex h-full min-h-28 flex-col justify-center rounded-[4px] border border-dashed border-paper/25 px-3 py-2.5 text-center">
                <p className="font-display text-[15px] leading-tight">{title}</p>
                <p className="mt-1 text-[13px] leading-snug text-soft">{hint}</p>
              </div>
            )}
          </li>
        ))}
      </ul>
      {rest.length > 0 && (
        <ul aria-label="More pictures" className="scroll-quiet mt-3 flex gap-2 overflow-x-auto overscroll-x-contain pb-1">
          {rest.map((p) => (
            <li key={p.id} className="shrink-0">
              <button type="button" onClick={() => onOpen(p)} aria-label={`Open ${p.title}`} title={p.title} className="block rounded-[4px] bg-paper p-1">
                <img src={p.url} alt="" className="block h-15 w-20 rounded-[2px] bg-void object-cover" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!kept && <p className="mt-3 text-sm text-soft">This browser can’t keep an album, so these pictures will go when you close the page. Save the ones you like.</p>}
    </section>
  );
}

/** One picture, as large as it will go. */
export function AlbumPicture({ picture, onBack }: { picture: Shown; onBack: () => void }) {
  return (
    <div>
      <Button tone="quiet" className="mb-2 -ml-3 px-3" icon={<ArrowLeft size={16} />} onClick={onBack}>Album</Button>
      <figure className="mx-auto w-fit rounded-[6px] bg-paper p-2.5 pb-0 text-void">
        <img src={picture.url} alt={picture.title} width={picture.width} height={picture.height} className="block h-auto max-h-[54dvh] w-auto max-w-full rounded-[2px]" />
        <figcaption className="flex w-0 min-w-full flex-wrap items-baseline justify-between gap-x-4 px-1 py-2.5">
          <span className="font-display text-lg leading-tight">{picture.title}</span>
          <span className="text-sm text-void/70">{day(picture.takenAt)}</span>
        </figcaption>
      </figure>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <DeleteButton id={picture.id} name="this picture" label="Delete" onDelete={() => { void useAlbum.getState().remove(picture.id); onBack(); }} />
        <Button icon={<Download size={16} />} onClick={() => void keep(asFile(picture, picture.blob))}>{savesBySharing() ? 'Save to Photos' : 'Save a copy'}</Button>
      </div>
    </div>
  );
}
