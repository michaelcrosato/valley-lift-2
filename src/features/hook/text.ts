import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'hook.let': [
    '{drop} Let go',
    'What hung under the helicopter stands on the ground now. {drop} becomes a picture of the button.',
  ],
  'hook.hold': [
    'Hold {drop} to drop it',
    'The button was only pressed for a moment, while something hangs in the air under the helicopter.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
