import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Tilda is eleven and was told not to touch the radio. She repeats what the grown-ups say behind her, takes everything
 * literally, and ends every line with "over", because Dagny told her to.
 */
const text = defineText({
  'places.sorrel': ['Sorrel', 'A small town, named after the red flower. Keep the name.'],

  'sorrel.tilda.name': ['Tilda'],
  'sorrel.tilda.role': ['Sorrel', 'The town she speaks for on the radio.'],
  'sorrel.hedda.name': ['Hedda Teske'],
  'sorrel.oleg.name': ['Oleg'],
  'sorrel.yara.name': ['Yara'],

  'sorrel.flour.title': ['Flour for Sorrel'],
  'sorrel.flour.brief': [
    'Open Hands heard Sorrel on the air. They had crossed it off their list. Two crates of flour and a bale of blankets, by way of sorry.',
    'Typed on a job slip by Dagny. Open Hands is an aid group.',
  ],
  'sorrel.flour.call.1': [
    'Larkspur, this is Sorrel, over. The flour is all gone, over. Oleg says I shouldn’t worry you. Over.',
  ],
  'sorrel.flour.call.2': ['Consider us worried. Over.'],
  'sorrel.flour.thanks': ['There’s a queue at the bakery already. It isn’t even open. Over.'],

  'sorrel.pump.title': ['A pump for Sorrel'],
  'sorrel.pump.brief': [
    'Their well pump gave up. Here is another that has only given up once. The tools are for when it does it again.',
    'Typed on a job slip by Dagny.',
  ],
  'sorrel.pump.call.1': ['Sorrel here. The pump made a noise, and now it doesn’t make any noise. Over.'],
  'sorrel.pump.call.2': ['That’s the wrong order. I’ll find you one. Over.'],
  'sorrel.pump.thanks': ['It goes thump, thump, thump. Everybody came to listen. Over.'],

  'sorrel.clock': [
    'Emil borrowed the tools, and the big clock goes now. It’s been ten to eight since I was seven. Over.',
    'The clock on the tower stopped four years ago.',
  ],

  'sorrel.stores.title': ['Stores for Sorrel'],
  'sorrel.stores.brief': [
    'Flour, blankets and what the doctor asked for. Heavy, dull, and the reason a town is still a town.',
    'Typed on a job slip by Dagny.',
  ],
  'sorrel.stores.call.1': ['Sorrel to Larkspur. I have a list. It’s quite long. Are you sitting down? Over.'],
  'sorrel.stores.call.2': ['It’s Tilda. We’ve run out again. It’s because everybody keeps eating. Over.'],
  'sorrel.stores.call.3': ['Larkspur, Hedda says we need nothing. Oleg says we need everything. Over.'],
  'sorrel.stores.thanks.1': ['That’s all of it. Everybody says thank you, all at once. Over.'],
  'sorrel.stores.thanks.2': ['We counted it twice, because it was nice to count. Over.'],
  'sorrel.stores.thanks.3': ['Yara says you can come back any time. She doesn’t say that a lot. Over.'],

  'sorrel.near.1': ['I can see you! I can see you! Over!'],
  'sorrel.near.2': ['I heard you before I saw you. Everybody did. The hens did. Over.'],
  'sorrel.near.3': ['Oleg says a bit to the left. No. The other left. Over.'],

  'sorrel.hay': [
    'Hedda said a word about your helicopter that I’m not allowed to say. It’s because of the hay. Over.',
    'The wind from the rotor scattered hay that was drying on poles beside the town.',
  ],
  'sorrel.scarecrow': [
    'You knocked over the scarecrow! It’s all right. I never liked how it looked at me. Over.',
    'The wind from the rotor tipped over the scarecrow in the town’s garden.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
