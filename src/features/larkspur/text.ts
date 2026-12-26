import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'places.larkspur': [
    'Camp Larkspur',
    'Home: two tents by a landing pad, named after the blue flower. Keep the name.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
