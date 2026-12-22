import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({ 'places.fennick': ['Fennick', 'A small town with a clinic.'] });
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
