import { computed, signal } from '@preact/signals';

/** What is in front of the player. The camera and the sound listen to this too. */
export type Screen = 'loading' | 'title' | 'play';
export const screen = signal<Screen>('loading');

/**
 * Things that open in front of the game: cards, menus. The one opened last is on top and has the controls. A dialog
 * that stops the clock is for reading in peace; one that does not is for things that happen while you stand there.
 */
export interface Dialog {
  readonly id: string;
  readonly stopsClock: boolean;
}
export const dialogs = signal<readonly Dialog[]>([]);

export const openDialog = (id: string, stopsClock = false): void => {
  dialogs.value = [...dialogs.peek().filter((d) => d.id !== id), { id, stopsClock }];
};
export const closeDialog = (id: string): void => {
  if (dialogs.peek().some((d) => d.id === id)) dialogs.value = dialogs.peek().filter((d) => d.id !== id);
};

export const topDialog = computed(() => dialogs.value.at(-1)?.id);
/** Sticks and keys move the choice and not the helicopter. */
export const inMenu = computed(() => screen.value !== 'play' || dialogs.value.length > 0);
export const clockStopped = computed(() => dialogs.value.some((d) => d.stopsClock));
