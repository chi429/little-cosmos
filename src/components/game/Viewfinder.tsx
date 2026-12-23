import { Images } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inView, keep, savesBySharing, takePicture, type Snap } from '../../app/pictures';
import { sound } from '../../audio/engine';
import { useAlbum } from '../../store/albumStore';
import { useUi } from '../../store/uiStore';
import { Button } from '../ui/Button';
import { Postcard } from '../ui/Postcard';

/** How long a new picture stays up: longer if it still has to be saved by hand. */
const SHOWN_MS = { saved: 3200, unsaved: 9000 };

/** Reads what the camera sees a few times a second. */
function useCaption() {
  const [title, setTitle] = useState(() => inView().title);
  useEffect(() => {
    const t = setInterval(() => setTitle(inView().title), 250);
    return () => clearInterval(t);
  }, []);
  return title;
}

/** The camera: panels gone, a frame around the view, and one large button. */
export function Viewfinder() {
  const title = useCaption();
  const pictures = useAlbum((s) => s.pictures);
  const kept = useAlbum((s) => s.kept);
  const [snap, setSnap] = useState<(Snap & { url: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const shutter = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => useUi.getState().setPhoto(false), []);

  useEffect(() => { void useAlbum.getState().load(); shutter.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  useEffect(() => {
    if (!snap) return;
    const t = setTimeout(() => { setSnap(null); if (snap.forMission) close(); }, snap.saved ? SHOWN_MS.saved : SHOWN_MS.unsaved);
    return () => { clearTimeout(t); URL.revokeObjectURL(snap.url); };
  }, [snap, close]);

  const shoot = async () => {
    // Once the picture a mission asked for is taken, there is nothing left to wait for.
    if (busy.current || snap?.forMission) return;
    busy.current = true;
    const taken = await takePicture().catch(() => null);
    busy.current = false;
    setFailed(!taken);
    if (taken) setSnap({ ...taken, url: URL.createObjectURL(taken.blob) });
  };
  const openAlbum = () => {
    close();
    // Closing the camera may have finished a mission, and that comes first.
    if (!useUi.getState().dialog) useUi.getState().open('collection');
    sound.select();
  };
  const last = pictures[0];
  const note = failed ? 'That one didn’t come out. Try again.' : !kept ? 'This browser can’t keep an album, so save the ones you like.' : null;

  return (
    <section aria-label="Camera" className="settle pointer-events-none absolute inset-0 z-30">
      {snap && <div key={snap.id} aria-hidden="true" className="flash absolute inset-0 bg-paper" />}
      <div aria-hidden="true" className="absolute inset-x-[max(18px,4vw)] top-[max(18px,env(safe-area-inset-top),4dvh)] bottom-[max(18px,env(safe-area-inset-bottom),4dvh)]">
        {['top-0 left-0 border-t-2 border-l-2 rounded-tl-xl', 'top-0 right-0 border-t-2 border-r-2 rounded-tr-xl', 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-xl', 'bottom-0 right-0 border-b-2 border-r-2 rounded-br-xl'].map((c) => (
          <span key={c} className={`absolute size-9 border-paper/75 ${c}`} />
        ))}
      </div>
      <p className="absolute inset-x-16 top-[max(30px,calc(env(safe-area-inset-top)+12px),calc(4dvh+12px))] text-center font-display text-lg leading-tight [text-shadow:0_1px_8px_#04060c,0_0_3px_#04060c]" data-testid="caption">{title}</p>
      {note && <p role="status" className="absolute inset-x-10 top-[calc(4dvh+48px)] text-center text-sm text-soft [text-shadow:0_1px_6px_#04060c]">{note}</p>}

      {snap && (
        <div key={`card-${snap.id}`} className="absolute inset-x-0 bottom-[calc(max(18px,env(safe-area-inset-bottom),4dvh)+112px)] flex justify-center landscape:max-h-screen">
          <div className={`develop pointer-events-auto flex flex-col items-center gap-2 ${snap.saved ? 'develop-away' : ''}`}>
            <Postcard url={snap.url} title={snap.title} className="w-[min(58vw,30dvh*1.4,260px)]" />
            {!snap.saved && <Button tone="primary" onClick={() => void keep(snap, snap.full)}>Save to Photos</Button>}
          </div>
        </div>
      )}
      <p role="status" className="sr-only">{snap ? `Picture taken: ${snap.title}. ${snap.saved ? 'Saved to your device and your album.' : 'It is in your album.'}` : ''}</p>

      <div className="absolute inset-x-0 bottom-[calc(max(18px,env(safe-area-inset-bottom),4dvh)+18px)] mx-auto grid max-w-md grid-cols-[1fr_auto_1fr] items-center px-9">
        <button type="button" onClick={openAlbum} aria-label="Open the album" title="Album" className="pointer-events-auto grid size-14 place-items-center overflow-hidden rounded-xl bg-ink ring-1 ring-line transition-transform active:scale-95">
          {last ? <img src={last.url} alt="" className="size-full object-cover" /> : <Images size={22} />}
        </button>
        <button ref={shutter} type="button" onClick={() => void shoot()} aria-label="Take the picture"
          className="group pointer-events-auto grid size-[76px] place-items-center rounded-full border-[3px] border-paper bg-void/30">
          <span className="size-[58px] rounded-full bg-paper transition-transform duration-150 group-hover:scale-105 group-active:scale-90" />
        </button>
        <Button className="pointer-events-auto justify-self-end bg-ink ring-1 ring-line" onClick={close}>Done</Button>
      </div>
      {savesBySharing() && !snap && <p className="sr-only">Pictures go in your album. You can save each one to Photos.</p>}
    </section>
  );
}
