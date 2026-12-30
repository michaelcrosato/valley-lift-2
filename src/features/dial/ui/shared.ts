import { signal } from '@preact/signals';

/** Whether the set may be switched on and there is a reason to. What cannot be seen can still be pressed. */
export const offered = signal(false);

/** A line that is on the air, for the sound. */
export interface Spoken {
  readonly key: string;
  readonly who: string;
  readonly text: string;
  /** How long it takes, and how much of that had gone when the needle came by. */
  readonly seconds: number;
  readonly gone: number;
}
export const spoken = signal<Spoken | undefined>(undefined);
