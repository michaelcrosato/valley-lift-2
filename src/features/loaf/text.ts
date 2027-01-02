import { defineText, type TextOf } from '#text/messages.ts';

/**
 * A loaf of bread from Sorrel for Dagny, who only has a voice for them. Tilda is eleven and ends every line with "over".
 * Dagny is dry and blunt, and this is one of the few things that get through to her.
 */
const text = defineText({
  'loaf.comes': [
    'Wait! Hedda’s given me a loaf for Dagny! It’s hot! I’m running! Over!',
    'The helicopter is about to leave. Tilda is out of breath.',
  ],
  'loaf.comes.again.1': ['Don’t go yet! There’s one for Dagny! I’m nearly there! Over!', 'A loaf of bread.'],
  'loaf.comes.again.2': ['Wait for me! It’s bread! Over!'],
  'loaf.comes.again.3': [
    'Helicopter! Stay! …I mean, please! Over!',
    'She speaks to it as if it were a dog, and notices.',
  ],
  'loaf.comes.again.4': [
    'Don’t start the noise yet! I’m carrying bread! Over!',
    'The noise of the helicopter.',
  ],
  'loaf.comes.again.5': ['It’s for Dagny! It’s for Dagny! Let me through! Over!', 'A loaf of bread.'],
  'loaf.waits.1': [
    'Are you coming down? I’ve got something here for Dagny, and it’s hot. My arms are hot. Over.',
    'The helicopter hovers over the town, and Tilda is waiting with a loaf of bread.',
  ],
  'loaf.waits.2': [
    'I’m down here! With bread! I’m the small one! Over!',
    'The helicopter hovers over the town, and Tilda is waiting with a loaf.',
  ],
  'loaf.waits.3': [
    'There’s a loaf for Dagny, and you’re blowing on it. That makes it cold. Over.',
    'The helicopter hovers over the town, and Tilda is waiting with a loaf.',
  ],
  'loaf.waits.4': [
    'I can’t throw it that high. I tried with an apple once. Over.',
    'The helicopter hovers over the town, and Tilda is waiting with a loaf of bread for Dagny.',
  ],

  'loaf.given': [
    'This one isn’t for you. It’s for Dagny. It’s warm, but it won’t wait, so don’t stop anywhere. Over.',
    'Tilda has put a loaf of bread on the empty seat of the helicopter.',
  ],
  'loaf.given.again.1': ['Another one for Dagny! I only smelled it. Over.', 'A loaf of bread.'],
  'loaf.given.again.2': [
    'That’s Dagny’s, on the seat. Oleg counts them, so he’ll know. Over.',
    'A loaf of bread. The baker will know if the pilot eats it.',
  ],
  'loaf.given.again.3': [
    'Bread for Dagny. Hedda says she sounds thin. I can’t hear that. Over.',
    'Hedda has only ever heard her voice on the radio.',
  ],
  'loaf.given.again.4': [
    'It’s warm all the way through. I checked with my face. It’s for Dagny. Over.',
    'A loaf of bread.',
  ],
  'loaf.missed': [
    'You’ve left the bread! It’s for Dagny! I’m standing here with it! Over!',
    'The pilot has taken off before Tilda could put the loaf into the helicopter.',
  ],

  'loaf.warm': [
    'Is that bread? It’s still warm. …You must have flown like an idiot. Thank you.',
    'She is touched, and hides it.',
  ],
  'loaf.warm.again.1': ['Still warm. I’m not asking how fast you were.'],
  'loaf.warm.again.2': ['Warm. That’s the first thing out of Sorrel that ever got here on time.'],
  'loaf.warm.again.3': ['I smelled that before I heard you. All helicopters should be like that.'],
  'loaf.warm.again.4': ['Warm again. Don’t tell them that I waited for it.'],
  'loaf.cold': [
    'Is that bread? It’s gone cold. So do I, most winters, and people still put up with me.',
    'The bread was warm when it left the baker, and the pilot took too long.',
  ],
  'loaf.cold.again.1': ['Cold. What did you do, walk?'],
  'loaf.cold.again.2': [
    'It was warm when it left. I had the butter out. We don’t have butter, but I had the knife out.',
  ],
  'loaf.cold.again.3': ['Cold bread keeps longer. That’s what I’m telling myself.'],
  'loaf.cold.again.4': ['Stone cold. You took the pretty way round, didn’t you?'],
  'loaf.old': [
    'That’s yesterday’s bread. I could patch the tent with it. Give it here.',
    'She will eat it anyway.',
  ],

  'loaf.told.warm.1': ['Sorrel, this is Larkspur. Tell Hedda her bread got here warm. Over.'],
  'loaf.told.warm.2': [
    'She’s pretending she didn’t hear. She’s smiling at a wall. Over.',
    'Hedda, who sells the bread.',
  ],
  'loaf.told.cold.1': ['Sorrel, this is Larkspur. Tell Hedda her bread got here. Over.'],
  'loaf.told.cold.2': ['She wants to know if it was warm. Over.', 'Hedda, who sells the bread.'],
  'loaf.told.cold.3': ['…It was bread. Over.', 'It was not warm, and she does not want to say so.'],
  'loaf.lost': [
    'The bread didn’t make it. You did. I’ll take that.',
    'The helicopter crashed with a loaf of bread aboard. She is glad that the pilot is alive.',
  ],
  'loaf.free': [
    'Still nothing. There’s bread, though. Cut yourself a slice, before I’ve finished it.',
    'There is no work for the pilot at the moment.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
