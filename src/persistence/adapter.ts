/**
 * Where saves live. Async on purpose: a cloud-backed adapter can be swapped in
 * without touching the save manager or the interface.
 */
export type Slot = 'autosave' | 'manual' | 'previous' | 'own';

export interface PersistenceAdapter {
  read(slot: Slot): Promise<unknown | null>;
  write(slot: Slot, data: unknown): Promise<void>;
  remove(slot: Slot): Promise<void>;
}

export class LocalStorageAdapter implements PersistenceAdapter {
  private key = (slot: Slot) => `little-cosmos:save:${slot}`;

  async read(slot: Slot) {
    try {
      const raw = localStorage.getItem(this.key(slot));
      return raw ? (JSON.parse(raw) as unknown) : null;
    } catch {
      return null;
    }
  }
  async write(slot: Slot, data: unknown) {
    localStorage.setItem(this.key(slot), JSON.stringify(data));
  }
  async remove(slot: Slot) {
    localStorage.removeItem(this.key(slot));
  }
}
