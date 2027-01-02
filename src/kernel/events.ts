/**
 * The two ways things talk to each other without knowing about each other.
 *
 * An event says something happened. Any number of features may react. A command asks for something to happen, and
 * exactly one feature handles it. The screen, the controller and tests change the game only by sending commands.
 *
 * Features add their own by merging into these interfaces, so nobody edits this file:
 *
 *   declare module '#kernel/events.ts' {
 *     interface GameEvents { 'cargo:loaded': { crate: Entity; vehicle: Entity } }
 *     interface GameCommands { 'job:accept': { offer: string } }
 *   }
 */

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface GameEvents {}
// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface GameCommands {}

export type EventName = keyof GameEvents;
export type CommandName = keyof GameCommands;

export type GameEvent = {
  [K in EventName]: { readonly type: K; readonly data: GameEvents[K]; readonly tick: number };
}[EventName];
