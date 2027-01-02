import { signal } from '@preact/signals';

/** The browser has not let the game make a sound yet. It waits for a key, a click or a tap. */
export const silent = signal(true);
