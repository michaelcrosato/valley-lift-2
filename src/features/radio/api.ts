import { defineRegistry, type World } from '#kernel/index.ts';

/** Somebody you hear on the radio. */
export interface Speaker {
  readonly name: string;
  /** What they are, for the small line under the name. */
  readonly role: string;
  readonly faction?: string;
  /** Pitch and pace of the voice sound, 1 is ordinary. */
  readonly pitch: number;
  readonly pace: number;
}
export const SPEAKERS = defineRegistry<Speaker>('radio.speakers');

export type Params = Readonly<Record<string, string | number>>;

/**
 * How badly a line needs hearing. `now` cuts in. `next` waits for the line being spoken. `chat` is dropped when
 * anything else is waiting, or when it has waited too long.
 */
export type Urgency = 'now' | 'next' | 'chat';

/** Puts a line on the air. The screen paces it, because only the screen knows how long it is in the player's language. */
export const say = (
  world: World,
  who: string,
  line: string,
  params: Params = {},
  urgency: Urgency = 'next',
): void => world.emit('radio:say', { who, line, params, urgency });

declare module '#kernel/events.ts' {
  interface GameEvents {
    'radio:say': { who: string; line: string; params: Params; urgency: Urgency };
  }
}
