import { defineRegistry, defineState, type World } from '#kernel/index.ts';

/** Somebody you hear on the radio. */
export interface Speaker {
  readonly name: string;
  /** What they are, for the small line under the name. That may change as the story goes on. */
  readonly role: string | ((world: World) => string);
  readonly faction?: string;
  /** Pitch and pace of the voice sound, 1 is ordinary. */
  readonly pitch: number;
  readonly pace: number;
}
export const SPEAKERS = defineRegistry<Speaker>('radio.speakers');

/** How much somebody's voice shakes, 0 to 1, because of whatever they sit on or in. The most of all of these counts. */
export const SHAKES = defineRegistry<(world: World, who: string) => number>('radio.shakes');

export type Params = Readonly<Record<string, string | number>>;

/**
 * How badly a line needs hearing. `now` cuts in. `next` waits for the line being spoken. `chat` is dropped when
 * anything else is waiting, or when it has waited too long.
 */
export type Urgency = 'now' | 'next' | 'chat';

/**
 * Puts a line on the air. The screen paces it, because only the screen knows how long it is in the player's language.
 * `behind` is a line this one goes with: an answer to it, or how somebody goes on. It comes right after that one, whatever
 * else is waiting, and is as urgent as that was.
 */
export const say = (
  world: World,
  who: string,
  line: string,
  params: Params = {},
  urgency: Urgency = 'next',
  behind?: string,
): void => world.emit('radio:say', { who, line, params, urgency, ...(behind !== undefined && { behind }) });

/** Something somebody asks you, and what you can say back. Saying nothing is an answer too. */
export interface Question {
  /** Comes back with the answer, so whoever asked knows what it was about. */
  readonly id: string;
  readonly who: string;
  readonly line: string;
  readonly params: Params;
  /** One or two. `text` is the message id of what you say. */
  readonly answers: readonly { readonly id: string; readonly text: string }[];
  readonly asked: number;
  readonly until: number;
}
export const Radio = defineState<{ question: Question | null }>('radio', () => ({ question: null }));

/** Asks the player something. It cuts in, and stays up until it is answered or the time is over. */
export const ask = (
  world: World,
  q: Pick<Question, 'id' | 'who' | 'line' | 'answers'> & {
    readonly params?: Params;
    readonly seconds: number;
  },
): void => {
  const { seconds, params = {}, ...rest } = q;
  // Whoever was left without an answer draws their own conclusion.
  answer(world, null);
  world.state(Radio).question = { ...rest, params, asked: world.time, until: world.time + seconds };
  say(world, q.who, q.line, params, 'now');
};

/** Closes the open question. Null is silence. */
export const answer = (world: World, given: string | null): void => {
  const s = world.state(Radio);
  const { question } = s;
  if (!question) return;
  s.question = null;
  world.emit('radio:answered', { id: question.id, who: question.who, line: question.line, answer: given });
};

/** Whatever was waiting to be said is not worth saying any more. An open question is dropped without an answer. */
export const hush = (world: World): void => {
  world.state(Radio).question = null;
  world.emit('radio:hush', {});
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'radio:say': { who: string; line: string; params: Params; urgency: Urgency; behind?: string };
    /** `line` is how the question was put. */
    'radio:answered': { id: string; who: string; line: string; answer: string | null };
    'radio:hush': Record<string, never>;
  }
  interface GameCommands {
    /** One of the answers of the open question. */
    'radio:answer': { answer: string };
  }
}
