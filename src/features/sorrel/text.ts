import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'places.sorrel': ['Sorrel', 'A small town, named after the red flower. Keep the name.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
