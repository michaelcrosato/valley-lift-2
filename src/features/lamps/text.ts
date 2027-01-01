import { defineText, type TextOf } from '#text/messages.ts';

/**
 * The street lamps of Sorrel have been dark for four years. Casper, nineteen, has come home from the other side of the
 * valley not long ago, and lights them with a long pole. His mother, Hedda, had left a light in her window for him every
 * night. Now she lights the street when he is out with the helicopter. Tilda is eleven, repeats what grown-ups say, and ends
 * with "over".
 */
const text = defineText({
  'lamps.early.1': ['It isn’t dark yet.', 'Dagny, on the radio. The sun is still up.'],
  'lamps.early.2': ['It’s been dark for four years. Over.', 'Casper is about to light the first lamp.'],
  'lamps.one': [
    'That’s one! Hedda has something in her eye. She says it’s the smoke. There isn’t any smoke. Over.',
    'Tilda watches Casper light the first lamp, with his mother beside him. Tilda does not understand why she cries.',
  ],
  'lamps.three': [
    'Three. He fell over Corporal, but he never let go of the fire. Over.',
    'Tilda counts the lamps. Corporal is Casper’s cat, and she means the flame on his pole.',
  ],
  'lamps.five': [
    'Five! Now I’m doing the airport lamps. Oleg says don’t call it an airport. Over.',
    'Tilda lights the lanterns round the field where the helicopter lands.',
  ],
  'lamps.six.1': [
    'I can see a light up the valley. Is Sorrel on fire?',
    'Ylva keeps watch on a bridge. Sorrel is where her mother and her brother live.',
  ],
  'lamps.six.2': ['No. They’ve got lamps.', 'Dagny answers.'],
  'lamps.six.3': ['…Leave them on.', 'Ylva, after a moment.'],
  'lamps.four': [
    'Casper has six and I have four, but mine are further apart. Over.',
    'Tilda has lit all four lanterns round the landing field.',
  ],
  'lamps.given.1': ['So. Can you find your own front door now?', 'Dagny to Casper.'],
  'lamps.given.2': [
    'Somebody left a light on for me. I’m only giving it back. Over.',
    'Casper. His mother had a light in her window every night while he was away.',
  ],

  'lamps.again.1': ['All lit. Nobody fell over anything. Over.', 'Casper, on another evening.'],
  'lamps.again.2': ['Six lamps, one burnt thumb. Over.', 'Casper, on another evening.'],
  'lamps.again.3': [
    'All lit. Corporal came along, and approved of four of them. Over.',
    'Casper, on another evening. Corporal is his cat, a she.',
  ],
  'lamps.again.4': [
    'All six. Mother counted them from the window. I could see her lips move. Over.',
    'Casper, on another evening.',
  ],
  'lamps.again.5': [
    'All lit. It goes faster if one doesn’t stop to look. I always stop to look. Over.',
    'Casper, on another evening.',
  ],
  'lamps.counted.1': ['Six. I counted them. I count them every night. Over.', 'Tilda. The street lamps.'],
  'lamps.counted.2': [
    'Casper did all six without stopping. Hedda timed him with the big clock. Over.',
    'Tilda. The big clock is the one on the tower.',
  ],
  'lamps.counted.3': [
    'There’s a moth as big as my hand. It likes number four. Over.',
    'Tilda. Lamp number four.',
  ],
  'lamps.counted.4': ['I counted them backwards today. It’s still six. Over.', 'Tilda. The street lamps.'],
  'lamps.counted.5': [
    'Six, and another one down in the well. Oleg says that one’s free. Over.',
    'Tilda. She has counted the street lamps, and one of them is mirrored in the water.',
  ],
  'lamps.hers.1': [
    'Hedda’s doing the lamps, because Casper’s not here. She says it’s only six windows more. Over.',
    'Tilda. His mother had a light in her window for him every night while he was away.',
  ],
  'lamps.hers.2': [
    'Tell her to use the pole. Not a chair. I know her. Over.',
    'Casper, from somewhere else.',
  ],
  'lamps.hers.again.1': [
    'Hedda did the lamps. She says good night to every one of them. Over.',
    'Tilda. Casper is not at home.',
  ],
  'lamps.hers.again.2': [
    'Six lamps. Hedda did them in her slippers. Over.',
    'Tilda. Casper is not at home, and his mother has lit the street lamps.',
  ],
  'lamps.hers.again.3': [
    'They’re all on. Hedda says now he can’t say he didn’t find it. Over.',
    'Tilda. Hedda means her son, and the way home.',
  ],
  'lamps.dark': [
    'We’re all in Hedda’s kitchen, because that’s where the light is. It’s quite loud. Over.',
    'Tilda. The town has no oil for its lamps.',
  ],
  'lamps.out': [
    'No oil, so we’re all in one kitchen again. Oleg is telling the one about the goat. Over.',
    'Tilda. The town has used up the oil for its lamps.',
  ],
  'lamps.night': [
    'Four lights in a square, and a town behind them. Even you can’t miss that.',
    'Dagny. Four lanterns stand round the landing field, and the street lamps burn.',
  ],
  'lamps.between': [
    'You landed right between my lamps! Nobody’s ever landed between my lamps. Over.',
    'Tilda, who lights the four lanterns round the landing field.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
