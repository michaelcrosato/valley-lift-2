import { openDB, type IDBPDatabase } from 'idb';
import type { SaveData } from '#kernel/index.ts';

const DB = 'valley-lift';
const STORE = 'saves';

/** What is kept for each slot. */
export interface Saved {
  readonly when: number;
  readonly build: string;
  readonly data: SaveData;
}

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

  async read(slot: string): Promise<Saved | undefined> {
    try {
      return (await this.#db?.get(STORE, slot)) as Saved | undefined;
    } catch {
      return undefined;
    }
  }

  async write(slot: string, data: SaveData): Promise<boolean> {
    if (!this.#db) return false;
    try {
      await this.#db.put(STORE, { when: Date.now(), build: __COMMIT__, data } satisfies Saved, slot);
      return true;
    } catch {
      // Full, or closed by the browser. The next autosave tries again.
      return false;
    }
  }

  async remove(slot: string): Promise<void> {
    await this.#db?.delete(STORE, slot);
  }
}
