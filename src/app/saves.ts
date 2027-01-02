import { openDB, type IDBPDatabase } from 'idb';
import { SLOTS, type Kept, type Saved, type Slot } from './games.ts';

const DB = 'valley-lift';
const STORE = 'saves';

/**
 * Saved games, in the browser's database. In a private window or an embedded page there may be none, and then the game
 * goes on without saving and says so.
 */
export class Saves {
  #db: IDBPDatabase | undefined;
  /** False when this browser keeps nothing. */
  works = true;

  async open(): Promise<void> {
    try {
      this.#db = await openDB(DB, 1, {
        upgrade(db) {
          db.createObjectStore(STORE);
        },
      });
    } catch {
      this.works = false;
    }
  }

  async read(slot: Slot): Promise<Saved | undefined> {
    try {
      return (await this.#db?.get(STORE, slot)) as Saved | undefined;
    } catch {
      return undefined;
    }
  }

  /** All there are, the first slot first. */
  async all(): Promise<Kept[]> {
    const found = await Promise.all(SLOTS.map(async (slot) => ({ slot, saved: await this.read(slot) })));
    return found.flatMap(({ slot, saved }) => (saved ? [{ ...saved, slot }] : []));
  }

  async write(slot: Slot, game: Pick<Saved, 'data' | 'about'>): Promise<boolean> {
    if (!this.#db) return false;
    try {
      await this.#db.put(STORE, { when: Date.now(), build: __COMMIT__, ...game } satisfies Saved, slot);
      return true;
    } catch {
      // Full, or closed by the browser. The next autosave tries again.
      return false;
    }
  }

  async remove(slot: Slot): Promise<void> {
    await this.#db?.delete(STORE, slot);
  }
}
