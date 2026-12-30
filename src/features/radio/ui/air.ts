import { signal } from '@preact/signals';
import type { GameEvents } from '#kernel/index.ts';
import type { Params, Question, Urgency } from '../api.ts';

export interface Spoken {
  readonly key: number;
  readonly who: string;
  readonly text: string;
}
/** Something that was on the air, by the id of its line, so that it can be read again in another language too. */
export interface Heard {
  readonly key: number;
  /** Undefined for what you said yourself. */
  readonly who: string | undefined;
  readonly line: string;
  readonly params: Params;
}
interface Waiting extends Spoken {
  readonly line: string;
  readonly params: Params;
  /** The key of the first line of what this one belongs to. */
  readonly talk: number;
  readonly urgency: Urgency;
  readonly since: number;
}

/** Small talk that has waited this long is no longer worth saying. */
const STALE = 7;
/** Silence between two lines. */
const GAP = 0.55;
/** How many lines back somebody can still answer. */
const RECALLS = 6;
/** How many lines can be read again. That is a job and what came before it. */
const KEPT = 40;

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
  /** What was said, the latest last. Lines that never got on the air are not in it. */
  readonly heard = signal<readonly Heard[]>([]);
  #waiting: Waiting[] = [];
  /** What was on the air, the latest last. */
  #said: Waiting[] = [];
  #left = 0;
  #time = 0;
  #key = 0;
  readonly #words: (line: string, params: GameEvents['radio:say']['params']) => string;

  constructor(words: (line: string, params: GameEvents['radio:say']['params']) => string) {
    this.#words = words;
  }

  say({ who, line, params, urgency, behind }: GameEvents['radio:say']): void {
    const key = ++this.#key;
    const next = {
      key,
      who,
      line,
      params,
      text: this.#words(line, params),
      talk: key,
      urgency,
      since: this.#time,
    };
    const to = [...this.#said, ...this.#waiting].findLast((w) => w.line === behind);
    if (to) {
      this.#follow({ ...next, talk: to.talk, urgency: to.urgency, since: to.since });
    } else if (urgency === 'now') {
      this.#waiting = [next, ...this.#waiting.filter((w) => w.urgency !== 'chat')];
      this.now.value = undefined;
      this.#left = 0.12;
    } else this.#waiting.push(next);
  }

  /** Right behind the last of its own that is waiting, or, when they have all been said, before everybody else. */
  #follow(next: Waiting): void {
    let last = this.#waiting.findLastIndex((w) => w.talk === next.talk);
    if (last < 0) while (this.#waiting[last + 1]?.urgency === 'now') last++;
    this.#waiting.splice(last + 1, 0, next);
  }

  /** Keeps this line up. Undefined lets it go, and cuts it short if it is still being spoken. */
  hold(q: { who: string; line: string; params: GameEvents['radio:say']['params'] } | undefined): void {
    const was = this.open.value;
    if (!q) {
      this.open.value = undefined;
      // Nobody answers an answer in the same breath.
      if (was && (!this.now.value || this.now.value.key === was.key)) this.#end();
      return;
    }
    const text = this.#words(q.line, q.params);
    if (was?.text === text) return;
    // The same line, whether it is waiting, being spoken or was never spoken because the game was loaded here.
    const said = [this.now.value, ...this.#waiting].find((w) => w?.text === text);
    this.open.value = { key: said?.key ?? ++this.#key, who: q.who, text };
  }

  /** What you said back. Whoever reads it later wants to know to what, so the question goes before it if it was not heard. */
  reply(line: string, to: Pick<Question, 'who' | 'line' | 'params'>): void {
    const last = this.heard.peek().findLast((h) => h.who !== undefined);
    if (last?.line !== to.line)
      this.#keep({ key: ++this.#key, who: to.who, line: to.line, params: to.params });
    this.#keep({ key: ++this.#key, who: undefined, line, params: to.params });
  }

  #keep({ key, who, line, params }: Heard): void {
    this.heard.value = [...this.heard.peek().slice(1 - KEPT), { key, who, line, params }];
  }

  /** Somebody is talking, has more to say or waits for an answer. */
  get busy(): boolean {
    return (this.now.value ?? this.open.value) !== undefined || this.#waiting.length > 0;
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
    const talk = this.#said.at(-1)?.talk;
    const goesOn = (w: Waiting): boolean => w.talk === talk;
    this.#waiting = this.#waiting.filter(
      (w) => w.urgency !== 'chat' || goesOn(w) || this.#time - w.since < STALE,
    );
    // Small talk lets everything else go first, unless it has begun. Everybody waits for an answer, except to shout a
    // warning.
    const open = this.open.value !== undefined;
    const first = this.#waiting.findIndex((w, i) =>
      open ? w.urgency === 'now' : w.urgency !== 'chat' || (i === 0 && goesOn(w)),
    );
    if (open && first < 0) return;
    const [next] = this.#waiting.splice(Math.max(0, first), 1);
    if (!next) return;
    this.now.value = next;
    this.#keep(next);
    this.#said = [...this.#said.slice(1 - RECALLS), next];
    this.#left = reading(next.text);
  }

  /** Nothing that was waiting is worth saying now. */
  hush(): void {
    this.#waiting = [];
  }

  clear(): void {
    this.#waiting = [];
    this.#said = [];
    this.heard.value = [];
    this.now.value = undefined;
    this.open.value = undefined;
    this.#left = 0;
  }

  #end(): void {
    this.now.value = undefined;
    this.#left = GAP;
  }
}
