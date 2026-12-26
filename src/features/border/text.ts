import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'border.back': [
    'That’s the edge of the map, and of my patience. Turn round.',
    'Dagny, when you fly too far from the valley. The wind pushes you back.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
