import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'cargo.medicine': ['Medicine'],
  'cargo.plasma': ['Blood plasma'],
  'cargo.flour': ['Flour'],
  'cargo.blankets': ['Blankets'],
  'cargo.pump': ['Well pump'],
  'cargo.tools': ['Tools'],
  'cargo.aboard': ['Aboard', 'Heading over the list of what the helicopter carries.'],
  'cargo.kg': ['{kg, number} kg'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
