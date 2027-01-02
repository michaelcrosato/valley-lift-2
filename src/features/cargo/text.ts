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
  'cargo.receiver': ['Half a radio', 'A receiver without a transmitter, in a crate.'],
  'cargo.cloth': ['Dyed cloth', 'Rolled up, on a pallet.'],
  'cargo.soup': ['Soup', 'A pot of it, in a box of hay that keeps it hot. The lid does not fit.'],
  'cargo.spoons': [
    '{n, plural, one {spoon} other {spoons}}',
    'Under a large number: how much soup is left in the pot. It slops over if one does not fly gently.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
