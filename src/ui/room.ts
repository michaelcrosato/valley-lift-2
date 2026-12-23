import { computed, signal } from '@preact/signals';
import { device } from './device.ts';

/** The window's width in rem, which is how much text fits beside each other, whatever the screen. */
const across = signal(120);

/**
 * Too narrow for dials on both sides with words between them: a phone held upright, or a page open beside something
 * else. Then things go one below the other. The style sheets see it as `data-room`.
 */
export const narrow = computed(() => across.value < (device.value === 'touch' ? 62 : 88));

/** After anything that changes the window or the size of the text. */
export const measureRoom = (): void => {
  across.value = innerWidth / parseFloat(getComputedStyle(document.documentElement).fontSize);
};
