import { signal } from '@preact/signals';

/**
 * How far the middle of the picture steps aside to make room for a paper, as a share of the screen's width. More than 0
 * is to the right. Whoever holds up a paper sets it, the camera follows, and so does what stands in the middle.
 */
export const aside = signal(0);

/**
 * Which paper is in your hand: there is room for one. Whoever picks one up says so here, and the other one goes away by
 * itself.
 */
export const inHand = signal<'job' | 'map' | undefined>(undefined);

/** The camera has walked up to somebody. Dials and sticks step back for as long as that lasts. */
export const closeUp = signal(false);

/** Your hands are at something in the camp. Whatever else there is to do there waits with its offer. */
export const busy = signal(false);

/** Somebody is talking on the radio, or about to. Whatever can wait for a quiet moment does. */
export const talking = signal(false);

/** Who it is, for as long as their line is up. Whoever can see them sees their mouth move. */
export const speaker = signal<string | undefined>(undefined);

/** Where the middle of the free part is when `el` covers one side. */
export const besides = (el: HTMLElement): number => {
  const { left, right } = el.getBoundingClientRect();
  const w = window.innerWidth;
  const covered = left < w - right ? right / w : -(w - left) / w;
  // On a small screen the paper needs most of the room. The helicopter should still be there.
  return Math.sign(covered) * Math.min(0.2, Math.abs(covered) / 2);
};
