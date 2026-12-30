import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'radio.log': [
    'What was said',
    'A line in the pause menu, and the heading of what it opens: the last lines from the radio, to read again.',
  ],
  'radio.log.you': ['You', 'In place of a name, beside what the player answered on the radio.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
