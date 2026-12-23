import { signal } from '@preact/signals';
import type { GameEvents } from '#kernel/index.ts';
import type { Urgency } from '../api.ts';

export interface Spoken {
  readonly key: number;
  readonly who: string;
  readonly text: string;
}
interface Waiting extends Spoken {
  readonly urgency: Urgency;
  readonly since: number;
}

/** Small talk that has waited this long is no longer worth saying. */
const STALE = 7;
/** Silence between two lines. */
const GAP = 0.55;

/** Seconds a line stays up: long enough to read it twice at an easy pace. */
export const reading = (text: string): number => Math.max(2.4, 1.3 + text.length * 0.058);

/**
 * One radio channel: only one person can talk at a time. Lines queue here, because how long each takes depends on the
 * player's language and not on the simulation.
 */
export class Air {
  /** What is being said. The screen shows it and the sound murmurs along. */
  readonly now = signal<Spoken | undefined>(undefined);
  /** A question that waits for its answer. It stays up after it was spoken, and small talk waits. */
  readonly open = signal<Spoken | undefined>(undefined);
  #waiting: Waiting[] = [];
  #left = 0;
  #time = 0;
  #key = 0;
  readonly #words: (line: string, params: GameEvents['radio:say']['params']) => string;

  constructor(words: (line: string, params: GameEvents['radio:say']['params']) => string) {
    this.#words = words;
  }

  say({ who, line, params, urgency }: GameEvents['radio:say']): void {
    const next = { key: ++this.#key, who, text: this.#words(line, params), urgency, since: this.#time };
    if (urgency === 'now') {
      this.#waiting = [next, ...this.#waiting.filter((w) => w.urgency !== 'chat')];
      this.now.value = undefined;
      this.#left = 0.12;
    } else this.#waiting.push(next);
  }

  /** Keeps this line up. Undefined lets it go, and cuts it short if it is still being spoken. */
  hold(q: { who: string; line: string; params: GameEvents['radio:say']['params'] } | undefined): void {
    const was = this.open.value;
    if (!q) {
      this.open.value = undefined;
      if (was && this.now.value?.key === was.key) this.#end();
      return;
    }
    const text = this.#words(q.line, q.params);
    if (was?.text === text) return;
    // The same line, whether it is waiting, being spoken or was never spoken because the game was loaded here.
    const said = [this.now.value, ...this.#waiting].find((w) => w?.text === text);
    this.open.value = { key: said?.key ?? ++this.#key, who: q.who, text };
  }

  /** Seconds left of the line on the air, for the sound. */
  get left(): number {
    return this.now.value ? this.#left : 0;
  }

  frame(dt: number): void {
    this.#time += dt;
    this.#left -= dt;
    if (this.#left > 0) return;
    if (this.now.value) {
      this.#end();
      return;
    }
    this.#waiting = this.#waiting.filter((w) => w.urgency !== 'chat' || this.#time - w.since < STALE);
    // Small talk lets everything else go first, and everybody waits for an answer except to shout a warning.
    const open = this.open.value !== undefined;
    const first = this.#waiting.findIndex((w) => (open ? w.urgency === 'now' : w.urgency !== 'chat'));
    if (open && first < 0) return;
    const [next] = this.#waiting.splice(Math.max(0, first), 1);
    if (!next) return;
    this.now.value = next;
    this.#left = reading(next.text);
  }

  /** Nothing that was waiting is worth saying now. */
  hush(): void {
    this.#waiting = [];
  }

  clear(): void {
    this.#waiting = [];
    this.now.value = undefined;
    this.open.value = undefined;
    this.#left = 0;
  }

  #end(): void {
    this.now.value = undefined;
    this.#left = GAP;
  }
}
