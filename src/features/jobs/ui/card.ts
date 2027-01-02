import { effect, signal } from '@preact/signals';
import { inHand } from '#ui/aside.ts';

/**
 * Whether the paper in your hand is up: the job on offer, the job you have, or the pay slip. It never takes the sticks
 * away, so you can read it with the engine running. The screen shows it and the controls answer it.
 */
export const paper = signal<'offer' | 'job' | 'slip' | undefined>(undefined);

effect(() => {
  if (paper.value) inHand.value = 'job';
  else if (inHand.peek() === 'job') inHand.value = undefined;
});
effect(() => {
  if (inHand.value === 'map') paper.value = undefined;
});
