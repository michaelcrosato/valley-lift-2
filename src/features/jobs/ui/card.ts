import { signal } from '@preact/signals';

/**
 * Whether the paper in your hand is up: the job on offer, the job you have, or the pay slip. It never takes the sticks
 * away, so you can read it with the engine running. The screen shows it and the controls answer it.
 */
export const paper = signal<'offer' | 'job' | 'slip' | undefined>(undefined);
