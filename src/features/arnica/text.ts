import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Runa spends the summer on a mountain with other people's cows. She has had nobody else to talk to since May, so she talks
 * to everybody as one talks to a cow: slowly, kindly, and without expecting much of an answer. Yara, the doctor, is her sister.
 */
const text = defineText({
  'places.arnica': ['Arnica', 'A summer pasture on a mountain, with one hut. Named after the yellow flower.'],
  'arnica.runa.name': ['Runa'],

  'arnica.horn.1': [
    'Somebody is blowing a horn on the mountain. It was always one long one for good night. Now it is three. Over.',
    'Tilda is eleven and takes everything literally.',
  ],
  'arnica.horn.2': [
    'Three means come. That’s Runa. She’s up at Arnica with Sorrel’s cows, since May.',
    'Arnica is a place.',
  ],
  'arnica.horn.3': [
    'In August her track slid into the forest, and you can’t carry flour up what’s left. Give me a moment.',
  ],

  'arnica.basket.title': ['Three long ones'],
  'arnica.basket.brief': [
    'For Runa, who has blown her horn three times. Flour, blankets, and batteries for the radio that’s in with the batteries. She has five cows and no road. Ask her what she needs next. I think I know.',
    'Typed on a job slip by Dagny. Three blasts of a horn mean: come.',
  ],
  'arnica.basket.risk': [
    'All of it is a slope, except in front of the hut.',
    'What to look out for when landing.',
  ],
  'arnica.basket.fee': ['From everybody in Sorrel who drinks milk', 'A line on the pay slip.'],
  'arnica.basket.offer': [
    'It’s for Arnica. Past Sorrel, and up. She can’t call you in, so look for a hut with smoke, and for anything with horns.',
  ],
  'arnica.basket.take': [
    'The mountain has a step in it there. Put yourself down in front of the hut. Everywhere else you’d go for a slide.',
  ],
  'arnica.near': [
    'I can see you from the pad. You look like a fly on a cow. Over.',
    'Tilda in the town sees the helicopter against the mountain pasture.',
  ],

  'arnica.hello.1': [
    'Easy. Easy, now. There. Nobody’s going to hurt you.',
    'She talks to the pilot as one talks to a nervous cow.',
  ],
  'arnica.hello.2': [
    'Sorry. I’m Runa. I’ve talked to nobody but cows since May, and that’s how they like it.',
  ],
  'arnica.early': [
    'I’ve all I need until the frost. Then I’ll blow three times, and we’ll see whether anybody can still count.',
    'Three blasts of her horn mean: come.',
  ],
  'arnica.empty': [
    'Three means come, and you came. With nothing, but you came. Ask down there for flour, and for something I can talk into.',
  ],
  'arnica.brought.1': [
    'Flour. Blankets. And a radio! All that for three long ones. I should have tried six.',
  ],
  'arnica.brought.2': [
    'In three weeks there’s snow up here. The track’s gone, and a cow doesn’t climb. Nobody’s told them yet.',
  ],

  'arnica.radio.1': [
    'This is Arnica. Is it on? … It’s on! Duchess, say something. … No. She’s shy.',
    'Duchess is a cow.',
  ],
  'arnica.radio.2': ['Hello, Runa. Three long ones means you want something. What is it?'],
  'arnica.radio.3': [
    'Grass without snow on it. Sorrel’s full of it. It’s the bit in between that’s missing.',
  ],
  'arnica.radio.4': ['How heavy is a cow?'],
  'arnica.radio.5': ['That depends on the cow.'],

  'arnica.again.1': ['Mind the flat cakes. They’re not cakes.', 'Cow dung in the grass.'],
  'arnica.again.2': [
    'They heard you ten minutes ago. Tuesday’s stopped chewing. That’s respect.',
    'Tuesday is a cow.',
  ],
  'arnica.again.3': [
    'My sister’s the doctor down in Sorrel. She does the ones who can say where it hurts.',
    'Runa looks after the cows.',
  ],
  'arnica.again.4': ['You can see the whole war from up here. It looks like somebody left the stove on.'],
  'arnica.again.5': [
    'Sit as long as you like. Nobody here has anywhere to be before five.',
    'Milking is at five.',
  ],
});

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
export default text;
