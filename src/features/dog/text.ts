import { defineText, type TextOf } from '#text/messages.ts';

/**
 * A stray sheepdog at Camp Larkspur, black and white. Dagny calls it Over, which is also what everybody says at the end of
 * a message on the radio. In another language it is called whatever they say there. It is a she, but nobody has looked yet.
 */
const text = defineText({
  'dog.seen': [
    'Don’t look now. There’s a dog by the old tail. Leave the engine off. Don’t look. You looked.',
    'The broken tail of a helicopter lies beside the pad. The dog is shy.',
  ],
  'dog.nearer': [
    'It’s lying down. That’s closer than it ever let me come. Whatever you’re doing over there, keep not doing it.',
    'The dog. All you do is sit still with the engine off.',
  ],
  'dog.fled.1': [
    'And there it goes. I don’t blame it. I’d run too, if I had the legs.',
    'The dog ran from the noise of the rotor.',
  ],
  'dog.fled.2': [
    'Gone again. It’ll be back. I’ve left half a sausage by the drums.',
    'The dog. They are drums of fuel.',
  ],
  'dog.fled.3': [
    'It doesn’t like your engine. That makes two of us.',
    'The dog ran from the noise of the rotor.',
  ],
  'dog.stays.1': [
    'It’s sitting at your door. That’s our dog, then. I call it Over, because that’s when it stops listening.',
    'The dog. Over is what they say at the end of a message on the radio.',
  ],
  'dog.stays.2': [
    'You can’t call a dog Over! I say it all day! Over! Over!',
    'Tilda is nine, and ends every line with it.',
  ],
  'dog.stays.3': [
    'It’s barking at the radio, Sorrel. Say something else.',
    'The dog barks because it hears its name.',
  ],
  'dog.greets.1': ['Over heard you before I did. I’ve stopped looking at the clock.', 'Over is the dog.'],
  'dog.greets.2': ['You’re being stared at. It wants to know where you’ve been. I said out.', 'The dog.'],
  'dog.greets.3': ['Somebody’s at your door. Four legs, no manners.', 'The dog.'],
  'dog.greets.4': ['The dog’s pleased to see you. It speaks for the whole camp, more or less.'],
  'dog.shakes.1': [
    'Over’s come in to get dry. The dog’s dry now. The log isn’t.',
    'The dog shook itself next to the book in which she writes down the flights.',
  ],
  'dog.shakes.2': ['It had the whole valley to shake itself in, and it chose my table.', 'The dog.'],
  'dog.asks.1': [
    'Sorrel to Larkspur. Can I talk to Over? Over.',
    'Over is the dog. Tilda says over at the end of every line.',
  ],
  'dog.asks.2': ['She’s lying on my foot, Sorrel. Turns out she’s a she. Go ahead.', 'The dog.'],
  'dog.asks.3': ['Hello Over! It’s Tilda! Good girl! Over!', 'Over is the dog.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
