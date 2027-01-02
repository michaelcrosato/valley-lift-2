import { defineText, type TextOf } from '#text/messages.ts';

/**
 * The landing pad at Camp Larkspur is made of steel sheets, pegged to the earth. Land too hard and some come loose, stand
 * up at one end and rattle. Dagny goes round with a hammer.
 */
const text = defineText({
  'matting.ledger': [
    'Pegs for the pad',
    'Why money went out: steel pegs that hold the sheets of the pad down.',
  ],
  'matting.first': [
    'That noise was the pad. It’s steel sheets on pegs, and the pegs have opinions about landings. I’ll get the hammer.',
    'After a hard landing. Some sheets have come loose.',
  ],
  'matting.again.1': [
    'There goes the floor. Switch off, and I’ll come out with the hammer.',
    'Sheets of the pad have come loose. She only comes out when the rotor stands still.',
  ],
  'matting.again.2': ['I hammered that down once already. It was going so well.', 'A sheet of the pad.'],
  'matting.again.3': [
    'Pad’s come up to meet you. Other way round next time.',
    'Sheets of the pad stand up at one end after a hard landing.',
  ],
  'matting.again.4': ['Mind your feet out there. The floor’s got corners now.', 'Loose steel sheets.'],
  'matting.many.1': [
    'That’s {count, plural, one {# sheet} other {# sheets}} up. If you’re after what’s underneath, it’s mud. I’ve looked.',
    'Sheets of the pad after a very hard landing.',
  ],
  'matting.many.2': [
    'I’m counting {count, plural, one {# sheet} other {# sheets}}. We had a landing pad here a minute ago.',
    'After a very hard landing.',
  ],
  'matting.flat.1': ['Pad’s flat. You’re welcome to try it gently.', 'She has hammered the sheets down.'],
  'matting.flat.2': [
    'All pegged down. I’ve put the hammer where I can find it. I’m not saying why.',
    'The sheets of the pad.',
  ],
  'matting.flat.3': [
    'There. A floor. My knees send their regards.',
    'She has hammered the sheets of the pad down.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
