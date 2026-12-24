import { Images, Monitor, PawPrint, Scan, Smartphone, Tablet } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { inView, keep, savesBySharing, takePicture, type Snap } from '../../app/pictures';
import { sound } from '../../audio/engine';
import { useLayout } from '../../hooks/useLayout';
import { framedPaper } from '../../scene/lens';
import { FRAME_MARGIN, type WallpaperShape } from '../../simulation/wallpaper';
import { useAlbum } from '../../store/albumStore';
import { useSettings } from '../../store/settingsStore';
import { useUi } from '../../store/uiStore';
import { useUniverse } from '../../store/universeStore';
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

const SHAPES: { shape: WallpaperShape; label: string; Icon: typeof Scan; turned?: boolean }[] = [
  { shape: 'screen', label: 'This screen', Icon: Scan },
  { shape: 'phone', label: 'Phone', Icon: Smartphone },
  { shape: 'tablet', label: 'Tablet', Icon: Tablet, turned: true },
  { shape: 'computer', label: 'Computer', Icon: Monitor },
];

/** Ordinary pictures or wallpapers, and which screen a wallpaper is for. */
function KindPicker() {
  const wallpaper = useUi((s) => s.wallpaper);
  // It comes back to the shape that was chosen last.
  const [last, setLast] = useState<WallpaperShape>(wallpaper ?? 'screen');
  const choose = (shape: WallpaperShape | null) => {
    if (shape) setLast(shape);
    useUi.getState().setWallpaper(shape);
    sound.select();
  };
  const box = 'pointer-events-auto flex rounded-xl bg-ink p-0.5 ring-1 ring-line';
  const option = (on: boolean) => `min-h-11 rounded-[10px] transition-colors ${on ? 'bg-paper font-medium text-void' : 'text-soft hover:text-paper'}`;
  return (
    <div className="flex flex-col-reverse items-center gap-2 [@media(max-height:540px)]:flex-row">
      <div role="radiogroup" aria-label="Kind of picture" className={box}>
        <button type="button" role="radio" aria-checked={!wallpaper} onClick={() => choose(null)} className={`px-4 ${option(!wallpaper)}`}>Picture</button>
        <button type="button" role="radio" aria-checked={!!wallpaper} onClick={() => choose(last)} className={`px-4 ${option(!!wallpaper)}`}>Wallpaper</button>
      </div>
      {wallpaper && (
        <div role="radiogroup" aria-label="Wallpaper for" className={`settle ${box}`}>
          {SHAPES.map(({ shape, label, Icon, turned }) => (
            <button key={shape} type="button" role="radio" aria-checked={wallpaper === shape} onClick={() => choose(shape)}
              className={`flex min-w-19 flex-col items-center justify-center gap-0.5 px-1.5 py-1 text-[13px] leading-tight whitespace-nowrap ${option(wallpaper === shape)}`}>
              <Icon size={18} className={turned ? 'rotate-90' : ''} />{label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A world is still a world with nobody on it, and that may be the wallpaper somebody wants. */
function AnimalSwitch() {
  const shown = !useUi((s) => s.hiding);
  const usual = useSettings((s) => s.showAnimals);
  const lived = useUniverse((s) => !!s.planets.find((p) => p.id === s.selectedId)?.nests?.length);
  const close = useUi((s) => s.view === 'planet');
  if (!lived || !close || !usual) return null;
  return (
    <button type="button" aria-pressed={shown} onClick={() => { useUi.getState().setHiding(shown); sound.select(); }}
      className={`pointer-events-auto flex min-h-11 items-center gap-2 rounded-xl bg-ink px-3.5 ring-1 ring-line transition-colors ${shown ? 'text-star' : 'text-soft hover:text-paper'}`}>
      <PawPrint size={18} />Animals
    </button>
  );
}

const CORNERS = ['top-0 left-0 border-t-2 border-l-2 rounded-tl-xl', 'top-0 right-0 border-t-2 border-r-2 rounded-tr-xl', 'bottom-0 left-0 border-b-2 border-l-2 rounded-bl-xl', 'bottom-0 right-0 border-b-2 border-r-2 rounded-br-xl'];

/** The camera: panels gone, a frame around the view, and one large button. */
export function Viewfinder() {
  const title = useCaption();
  const pictures = useAlbum((s) => s.pictures);
  const kept = useAlbum((s) => s.kept);
  const [snap, setSnap] = useState<(Snap & { url: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const shutter = useRef<HTMLButtonElement>(null);
  useUi((s) => s.wallpaper);
  useLayout(); // turning the device over turns the frame for its own screen
  const paper = framedPaper();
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
  const shape = snap?.wallpaper ? snap.width / snap.height : 4 / 3;
  const note = failed ? 'That one didn’t come out. Try again.' : !kept ? 'This browser can’t keep an album, so save the ones you like.' : null;

  return (
    <section aria-label="Camera" className="settle pointer-events-none absolute inset-0 z-30 overflow-hidden [container-type:size]">
      {paper ? (
        // The same sum as frameFor, so the frame on screen is exactly what is drawn. Everything past it is dimmed.
        <div aria-hidden="true" data-testid="frame" className="absolute inset-0 m-auto rounded-xl shadow-[0_0_0_100vmax_rgb(4_6_12/0.62)]"
          style={{ aspectRatio: paper.width / paper.height, width: `min(100cqw - ${FRAME_MARGIN * 2}px, (100cqh - ${FRAME_MARGIN * 2}px) * ${paper.width / paper.height})` }}>
          {CORNERS.map((c) => <span key={c} className={`absolute size-9 border-paper/75 ${c}`} />)}
        </div>
      ) : (
        <div aria-hidden="true" className="absolute inset-x-[max(18px,4vw)] top-[max(18px,env(safe-area-inset-top),4dvh)] bottom-[max(18px,env(safe-area-inset-bottom),4dvh)]">
          {CORNERS.map((c) => <span key={c} className={`absolute size-9 border-paper/75 ${c}`} />)}
        </div>
      )}
      {snap && <div key={snap.id} aria-hidden="true" className="flash absolute inset-0 bg-paper" />}
      <div className="absolute inset-x-10 top-[max(30px,calc(env(safe-area-inset-top)+12px),calc(4dvh+12px))] text-center [text-shadow:0_1px_8px_#04060c,0_0_3px_#04060c]">
        <p className="px-6 font-display text-lg leading-tight" data-testid="caption">{title}</p>
        {note ? <p role="status" className="mt-1 text-sm text-soft">{note}</p>
          : paper && <p className="mt-0.5 text-sm tabular-nums" data-testid="paper-size">{paper.width} × {paper.height}</p>}
      </div>
      <p role="status" className="sr-only">{snap ? `${snap.wallpaper ? 'Wallpaper made' : 'Picture taken'}: ${snap.title}. ${snap.saved ? 'Saved to your device and your album.' : 'It is in your album.'}` : ''}</p>

      <div className="absolute inset-x-0 bottom-[calc(max(18px,env(safe-area-inset-bottom),4dvh)+18px)] flex flex-col items-center gap-3">
        {snap && (
          <div key={`card-${snap.id}`} className={`develop pointer-events-auto flex flex-col items-center gap-2 [@media(max-height:540px)]:flex-row [@media(max-height:540px)]:gap-4 ${snap.saved ? 'develop-away' : ''}`}>
            {/* A tall card has no room for its name on a phone held sideways. */}
            <Postcard url={snap.url} title={snap.title} shape={shape} className={shape < 1 ? '[@media(max-height:540px)]:pb-2 [@media(max-height:540px)]:[&>figcaption]:hidden' : ''} style={{ width: `clamp(76px, ${31.5 * shape}dvh, min(58vw, 260px))` }} />
            {!snap.saved && <Button tone="primary" onClick={() => void keep(snap.full)}>Save to Photos</Button>}
          </div>
        )}
        <div className="flex flex-wrap items-end justify-center gap-2"><KindPicker /><AnimalSwitch /></div>
        <div className="grid w-full max-w-md grid-cols-[1fr_auto_1fr] items-center px-9">
          <button type="button" onClick={openAlbum} aria-label="Open the album" title="Album" className="pointer-events-auto grid size-14 place-items-center overflow-hidden rounded-xl bg-ink ring-1 ring-line transition-transform active:scale-95">
            {last ? <img src={last.url} alt="" className="aspect-square w-full object-cover" /> : <Images size={22} />}
          </button>
          <button ref={shutter} type="button" onClick={() => void shoot()} aria-label={paper ? 'Make the wallpaper' : 'Take the picture'}
            className="group pointer-events-auto grid size-[76px] place-items-center rounded-full border-[3px] border-paper bg-void/30">
            <span className="size-[58px] rounded-full bg-paper transition-transform duration-150 group-hover:scale-105 group-active:scale-90" />
          </button>
          <Button className="pointer-events-auto justify-self-end bg-ink ring-1 ring-line" onClick={close}>Done</Button>
        </div>
      </div>
      {savesBySharing() && !snap && <p className="sr-only">Pictures go in your album. You can save each one to Photos.</p>}
    </section>
  );
}
