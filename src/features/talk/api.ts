import {
  defineRegistry,
  defineState,
  type ContentEntry,
  type EventName,
  type GameEvents,
  type World,
} from '#kernel/index.ts';
import type { Params, Urgency } from '#features/radio/api.ts';

/** What gives the occasion to say something: an event, or `watch` for things noticed by keeping an eye on you. */
export type Occasion = EventName | 'watch';
/** What is known besides the state of the world: the event's own data, or nothing. */
export type Moment<K extends Occasion> = K extends EventName ? GameEvents[K] : undefined;
export type When<K extends Occasion = Occasion> = (world: World, moment: Moment<K>) => boolean;

/**
 * Something somebody might say on the radio, and when. The words are text under the remark's own id. Any feature can add
 * some:
 *
 *   remark('dagny.down.soft', { on: 'flight:touchdown', who: 'dagny', ways: 2, when: [mine, (_, e) => e.grade === 'soft'] })
 *
 * needs the lines `dagny.down.soft.1` and `dagny.down.soft.2` in text.ts.
 */
export interface Remark<K extends Occasion = Occasion> {
  readonly on: K;
  /** Who says it. A list is an exchange: these say the lines <id>.1, <id>.2 and so on, one after another. */
  readonly who: string | readonly string[];
  /** Different ways to say the same thing, <id>.1 to <id>.<ways>. Each comes round once before any comes again. */
  readonly ways?: number;
  /**
   * All of these must hold. When several remarks by the same person fit, the one with the most conditions is said, because
   * it knows the most about the moment.
   */
  readonly when?: readonly When<K>[];
  readonly params?: (world: World, moment: Moment<K>) => Params;
  /**
   * How soon. In an exchange only the first line cuts in on somebody else, and the others follow it. What is said about
   * something on the radio, or after an answer, comes right behind that, unless it has an `after`.
   */
  readonly urgency?: Urgency;
  /** Seconds to wait before saying it. */
  readonly after?: number | ((world: World) => number);
  /** Said only once ever, or once for each thing this names, such as a job. Counts as one more condition. */
  readonly once?: true | ((world: World, moment: Moment<K>) => string | number);
  /** Seconds before it may be said again. */
  readonly every?: number;
  /** What it is about, where others say the same in other words. For a minute after one of them the rest keep quiet. */
  readonly topic?: string;
  /**
   * It is a question. What you can say back are the lines <id>.<answer>. The answer comes as `radio:answered`. There are two
   * buttons for it, and to say nothing is an answer as well.
   */
  readonly ask?: {
    readonly answers: readonly [first: string] | readonly [first: string, second: string];
    readonly seconds: number;
  };
  /** Drops whatever was waiting to be said. */
  readonly hush?: true;
}
export const REMARKS = defineRegistry<Remark>('talk.remarks');

export const remark = <K extends Occasion>(id: string, r: Remark<K>): ContentEntry =>
  REMARKS.entry(id, r as unknown as Remark);

/**
 * Somebody who keeps quiet on the radio for as long as this holds, or everybody if it names nobody. Only what cuts in is
 * still said, and the remarks whose ids begin with `but`, or with one of them.
 */
export interface Silence {
  readonly who?: string;
  readonly when: (world: World) => boolean;
  readonly but: string | readonly string[];
}
export const SILENCES = defineRegistry<Silence>('talk.silences');

/** Every line a remark can put on the screen. For tests and translators. */
export const linesOf = (id: string, r: Remark): string[] => [
  ...(Array.isArray(r.who)
    ? r.who.map((_, i) => `${id}.${i + 1}`)
    : r.ways === undefined
      ? [id]
      : Array.from({ length: r.ways }, (_, i) => `${id}.${i + 1}`)),
  ...(r.ask?.answers ?? []).map((a) => `${id}.${a}`),
];

export interface Told {
  /** When it was last said. */
  readonly at: number;
  /** What it was about, for remarks said once for each of something. */
  readonly about?: string;
  /** Which way it was put, which ones it was before that, newest last, and which have yet to have their turn. */
  readonly way?: number;
  readonly past?: readonly number[];
  readonly left?: readonly number[];
}
export interface Later {
  readonly at: number;
  readonly id: string;
  readonly lines: readonly (readonly [who: string, line: string])[];
  readonly params: Params;
}
/** What has been said, and what is waiting to be said. */
export const Talk = defineState<{ told: Record<string, Told>; later: Later[] }>('talk', () => ({
  told: {},
  later: [],
}));

/** Conditions: a remark has been said before, at least so many seconds ago, or has not. */
export const said =
  (id: string, ago = 0) =>
  (world: World): boolean =>
    world.time - (world.state(Talk).told[id]?.at ?? Infinity) >= ago;
export const unsaid =
  (id: string) =>
  (world: World): boolean =>
    world.state(Talk).told[id] === undefined;
/** Condition: the answer to this question was this. Leave the answer out for silence. */
export const answered =
  (question: string, given: string | null = null) =>
  (_: World, e: GameEvents['radio:answered']): boolean =>
    e.id === question && e.answer === given;
