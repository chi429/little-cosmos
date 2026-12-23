import { create } from 'zustand';
import { erasePicture, readPictures, surplus, writePicture, type Picture } from '../persistence/album';

export interface Shown extends Picture {
  /** For showing it on the page. */
  url: string;
}

interface AlbumState {
  /** Newest first. */
  pictures: readonly Shown[];
  /** False once this browser has refused to keep a picture; the album then lasts until the page closes. */
  kept: boolean;
  /** Reads what is on this device. Safe to call again. */
  load: () => Promise<void>;
  add: (picture: Picture) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

const show = (p: Picture): Shown => ({ ...p, url: URL.createObjectURL(p.blob) });
let loading: Promise<void> | null = null;

export const useAlbum = create<AlbumState>()((set, get) => {
  const drop = (ids: readonly string[]) => {
    for (const p of get().pictures) if (ids.includes(p.id)) URL.revokeObjectURL(p.url);
    set((s) => ({ pictures: s.pictures.filter((p) => !ids.includes(p.id)) }));
  };
  return {
    pictures: [],
    kept: true,
    load: () => {
      loading ??= readPictures().then(
        (found) => set((s) => {
          const here = new Set(s.pictures.map((p) => p.id));
          return { pictures: [...s.pictures, ...found.filter((p) => !here.has(p.id)).map(show)].sort((a, b) => b.takenAt - a.takenAt) };
        }),
        () => set({ kept: false }),
      );
      return loading;
    },
    add: async (picture) => {
      // On show at once; storing it can take its time.
      set((s) => ({ pictures: [show(picture), ...s.pictures] }));
      await get().load();
      const old = surplus(get().pictures);
      drop(old);
      try {
        await writePicture(picture);
        await Promise.all(old.map(erasePicture));
        set({ kept: true });
      } catch {
        set({ kept: false });
      }
    },
    remove: async (id) => {
      drop([id]);
      await erasePicture(id).catch(() => undefined);
    },
  };
});
