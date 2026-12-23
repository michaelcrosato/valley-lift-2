import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'lights.hint': [
    '{lamp} switches the landing light',
    'The first time it gets dark. {lamp} becomes a picture of the button, so the sentence has to work around it.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
