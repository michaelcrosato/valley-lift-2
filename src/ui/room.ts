import { computed, signal } from '@preact/signals';
import { device } from './device.ts';

/** One rem in pixels, for the few things that are placed by hand. */
export const room = { rem: 10 };

/** The window's width in rem, which is how much text fits beside each other, whatever the screen. */
const across = signal(120);

/**
 * Too narrow for dials on both sides with words between them: a phone held upright, or a page open beside something
 * else. Then things go one below the other. The style sheets see it as `data-room`.
 */
export const narrow = computed(() => across.value < (device.value === 'touch' ? 62 : 88));

/**
 * Something that is as tall as its words, with other things below it that have to give way. The style sheets see its
 * height under this name. Make one, and hand it over as the `ref` of what is to be measured.
 */
export const tallAs = (name: `--${string}`): ((el: HTMLElement | null) => void) => {
  let watch: ResizeObserver | undefined;
  return (el) => {
    const { style } = document.documentElement;
    watch?.disconnect();
    if (!el) {
      style.removeProperty(name);
      return;
    }
    watch = new ResizeObserver(() => style.setProperty(name, `${el.offsetHeight}px`));
    watch.observe(el);
  };
};

/** After anything that changes the window or the size of the text. */
export const measureRoom = (): void => {
  room.rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  across.value = innerWidth / room.rem;
};
