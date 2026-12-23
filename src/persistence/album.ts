/**
 * The album: small copies of the player's pictures, on this device only. They
 * go in IndexedDB, as a few of them would fill the space that saves use. If
 * the browser won't allow that, the album still works until the page closes.
 */
import { isSubject, type Subject } from '../simulation/subjects';

export interface Picture {
  id: string;
  /** Milliseconds, as from Date.now(). */
  takenAt: number;
  subject: Subject;
  title: string;
  width: number;
  height: number;
  blob: Blob;
}

/** Around 5 MB in all. */
export const MAX_PICTURES = 60;

const DB = 'little-cosmos-album';
const STORE = 'pictures';
let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('The album is open in another tab.'));
  }).catch((e: unknown) => {
    opening = null; // so that it can be tried again
    throw e;
  });
  return opening;
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE, mode);
    const request = work(transaction.objectStore(STORE));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

const isPicture = (v: unknown): v is Picture => {
  const p = v as Partial<Picture> | null;
  return typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.takenAt === 'number' && typeof p.title === 'string'
    && isSubject(p.subject) && p.blob instanceof Blob && Number(p.width) > 0 && Number(p.height) > 0;
};

/** Newest first. */
export const readPictures = async () =>
  (await run('readonly', (s) => s.getAll() as IDBRequest<unknown[]>)).filter(isPicture).sort((a, b) => b.takenAt - a.takenAt);
export const writePicture = (picture: Picture) => run('readwrite', (s) => s.put(picture)).then(() => undefined);
export const erasePicture = (id: string) => run('readwrite', (s) => s.delete(id)).then(() => undefined);

/** The pictures to let go of when there are too many: the oldest, but never the only one of its kind. */
export function surplus(pictures: readonly Pick<Picture, 'id' | 'takenAt' | 'subject'>[], most = MAX_PICTURES): string[] {
  const left = new Map<Subject, number>();
  for (const p of pictures) left.set(p.subject, (left.get(p.subject) ?? 0) + 1);
  const gone: string[] = [];
  for (const p of [...pictures].sort((a, b) => a.takenAt - b.takenAt)) {
    if (pictures.length - gone.length <= most) break;
    if (left.get(p.subject)! < 2) continue;
    left.set(p.subject, left.get(p.subject)! - 1);
    gone.push(p.id);
  }
  return gone;
}
