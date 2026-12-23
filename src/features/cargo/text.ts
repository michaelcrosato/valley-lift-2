import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'cargo.radio': ['Radio set', 'What people carry in their arms, and what stands in crates.'],
  'cargo.basket': ['A cat in a basket', 'Somebody brings the cat along in their arms.'],
  'cargo.batteries': ['Batteries'],
  'cargo.mast': ['A mast, in pieces', 'Pipes and wire for an aerial.'],
  'cargo.medicine': ['Medicine'],
  'cargo.flour': ['Flour'],
  'cargo.blankets': ['Blankets'],
  'cargo.pump': ['Well pump'],
  'cargo.tools': ['Tools'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
