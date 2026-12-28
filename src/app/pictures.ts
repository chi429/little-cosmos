/** Taking a picture: what is in it, saving it to the device, and putting a small copy in the album. */
import { sound } from '../audio/engine';
import type { Picture } from '../persistence/album';
import { nextFrame } from '../scene/exposure';
import { framedPaper, lens } from '../scene/lens';
import { sighting } from '../scene/sighting';
import { isDarkSun, sunsOf } from '../simulation/stars';
import { subjectOf } from '../simulation/subjects';
import { FIRST_LIGHT } from '../simulation/terraforming';
import { visitors } from '../simulation/visitors';
import { useAlbum } from '../store/albumStore';
import { useMissions } from '../store/missionStore';
import { useUi } from '../store/uiStore';
import { chosenSun, useUniverse } from '../store/universeStore';
import { uid } from '../utils/math';
import { story } from './vanishingStar';
import { companyInView } from './wildlife';

/** Longest side of an album copy, in pixels. */
const ALBUM_SIZE = 900;

/** What a picture taken now would be of. */
export function inView() {
  const { planets, selectedId, name, star } = useUniverse.getState();
  const p = planets.find((x) => x.id === selectedId);
  return subjectOf({
    view: useUi.getState().view,
    universe: name,
    planet: p ? { name: p.name, rings: p.rings, life: p.life, lit: p.lights >= FIRST_LIGHT } : null,
    family: companyInView(),
    dark: sighting.dark,
    shadows: sighting.shadows,
    visitor: sighting.visitorShows ? (visitors.current?.kind ?? null) : null,
    thrown: sighting.thrown,
    suns: sunsOf(star).length,
    hole: isDarkSun(chosenSun(useUniverse.getState())),
  });
}

const encode = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

/** Shrinks in halves, which keeps fine points of light that a single big step would lose. */
function shrink(from: HTMLCanvasElement, longest: number): HTMLCanvasElement {
  let now = from;
  const goal = Math.min(1, longest / Math.max(from.width, from.height));
  const width = Math.max(1, Math.round(from.width * goal));
  const height = Math.max(1, Math.round(from.height * goal));
  while (now.width > width) {
    const next = document.createElement('canvas');
    next.width = Math.max(width, Math.ceil(now.width / 2));
    next.height = Math.max(height, Math.ceil(now.height / 2));
    const ctx = next.getContext('2d');
    if (!ctx) return now;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(now, 0, 0, next.width, next.height);
    now = next;
  }
  return now;
}

const fileName = ({ title, takenAt }: Pick<Picture, 'title' | 'takenAt'>) => {
  const words = title.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  const d = new Date(takenAt);
  const two = (n: number) => String(n).padStart(2, '0');
  return `little-cosmos-${words || 'picture'}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.jpg`;
};

export const asFile = (picture: Pick<Picture, 'title' | 'takenAt'>, blob: Blob) => new File([blob], fileName(picture), { type: 'image/jpeg' });

/** iPhones and iPads only put a picture in Photos through their share sheet, and only when somebody taps for it. */
export const savesBySharing = () => {
  const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return apple && !!navigator.canShare?.({ files: [new File([], 'a.jpg', { type: 'image/jpeg' })] });
};

/** Puts a picture on the device: straight into downloads, or through the share sheet. */
export async function keep(file: File) {
  if (savesBySharing()) return navigator.share({ files: [file] }).catch(() => undefined); // closing the sheet counts as an error
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export interface Snap extends Picture {
  /** Full size. */
  full: File;
  /** Drawn for a screen of its own, rather than copied from this one. */
  wallpaper: boolean;
  /** Already in downloads. */
  saved: boolean;
  /** The picture the current mission was waiting for. */
  forMission: boolean;
}

/** Takes the picture, or draws the wallpaper that is being framed. Gives null if the scene could not be copied. */
export async function takePicture(): Promise<Snap | null> {
  if (framedPaper()) await lens.ready;
  if (!useUi.getState().photo) return null; // put away meanwhile
  const { subject, title } = inView();
  const { selectedId } = useUniverse.getState();
  const { progress, mark } = useMissions.getState();
  sound.shutter();
  const paper = framedPaper();
  const canvas = await nextFrame(paper);
  if (!canvas) return null;
  const small = shrink(canvas, ALBUM_SIZE);
  const [large, copy] = await Promise.all([encode(canvas, paper ? 0.97 : 0.94), encode(small, 0.85)]);
  if (!large || !copy) return null;
  const picture: Picture = { id: uid(), takenAt: Date.now(), subject, title, width: small.width, height: small.height, blob: copy };
  const forMission = progress.status === 'active' && ((progress.planetId === selectedId && subject === 'two-shadows' && progress.flags.includes('lined-up'))
    || (subject === 'bent-light' && !!story()?.found && !story()?.pictured));
  if (forMission) mark('pictured');
  const saved = !savesBySharing();
  const full = asFile({ title: paper ? `wallpaper ${title}` : title, takenAt: picture.takenAt }, large);
  if (saved) void keep(full);
  void useAlbum.getState().add(picture);
  return { ...picture, full, wallpaper: !!paper, saved, forMission };
}
