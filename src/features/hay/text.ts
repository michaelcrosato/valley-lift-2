import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Fifty haycocks and one, fifty hats, and one bed sheet. Tilda, who is eleven, stands on the wagon with the radio and says
 * what she sees. She takes everything literally and ends with "over". Hedda never speaks on the radio, she shouts.
 */
const text = defineText({
  'hay.meadow': [
    'Hedda’s sheet',
    'Where to land: a white bed sheet lies in the grass there to show the place.',
  ],
  'cargo.hats': [
    'Hats for hay',
    'A bale of canvas squares. One goes over each haycock and keeps the rain off.',
  ],

  'hay.hats.title': ['Hats for Sorrel’s hay'],
  'hay.hats.brief': [
    'Fifty heaps of hay, rain on its way, and a wagon with three wheels. I cut up the old mess tent: fifty hats, with a nut in every corner. Get there before the rain does.',
    'Typed on a job slip by Dagny. The hats go over the haycocks. The nuts are those that go on bolts, and keep the wind from lifting the cloth.',
  ],
  'hay.hats.risk': [
    'Land by the bed sheet, and keep your wind off the hay.',
    'A white bed sheet in the grass shows the place. The wind is what the rotor makes.',
  ],
  'hay.hats.terms': [
    'and {each, number} for every heap that stays dry',
    'On the job slip, right after the pay. Money.',
  ],
  'hay.slip.fee': ['For coming', 'The first line on the pay slip.'],
  'hay.slip.dry': ['{n, plural, one {# dry haycock} other {# dry haycocks}}', 'A line on the pay slip.'],
  'hay.slip.all': ['Every single one of them', 'A line on the pay slip: no haycock got wet.'],

  'hay.goal.fly': [
    'Land by the sheet. The rain is {km, number, ::.0} km from the hay.',
    'What to do next. A bed sheet in the grass shows where to land.',
  ],
  'hay.goal.fly.near': [
    'Land by the sheet. The rain is {m, number} m from the hay.',
    'What to do next. A bed sheet in the grass shows where to land.',
  ],
  'hay.goal.late': [
    'Too late for the hay. Bring them the hats all the same.',
    'What to do next. The rain got there first.',
  ],
  'hay.goal.take': ['They’re taking the hats', 'People take them out of your helicopter.'],
  'hay.goal.hats': ['Haycocks with a hat on: {n, number} of {all, number}'],
  'hay.goal.sheet': [
    'Hedda needs the sheet. You’re on it.',
    'What to do next: take off and land somewhere else, because the bed sheet lies under your helicopter.',
  ],

  'hay.offer.1': [
    'Larkspur, our wagon has three wheels. It used to have four. The hay’s still out, and Hedda is looking at the sky. Over.',
    'Tilda. The hay cannot be fetched without the wagon.',
  ],
  'hay.offer.2': [
    'So am I. Rain never comes down this valley, and today it does. I’ve made you something, Sorrel.',
    'Dagny looks at the sky too. The rain usually comes up the valley.',
  ],
  'hay.offer.again': [
    'Same hay, same wagon, new rain. And I’ve still got fifty hats that nobody can wear.',
    'Dagny. It is the job from the other day. The hats are made for haycocks.',
  ],
  'hay.withdrawn': [
    'Never mind Sorrel. The rain’s changed its mind, and they got lucky. I’m keeping the hats.',
    'Dagny. The job is no longer needed today.',
  ],
  'hay.take': [
    'They weigh nothing, so there’s no excuse for being slow. It’s coming down from the north. You’ll see it.',
    'Dagny. You took the job. They are the hats, and what is coming is the rain.',
  ],
  'hay.dropped': [
    'Fine. It’ll rain on them either way. I’d just got fond of the hats.',
    'Dagny. You gave up on the job.',
  ],
  'hay.up': [
    'The rain has about as far to go as you have. You’re four times as fast. Stay that way.',
    'Dagny, as you take off.',
  ],
  'hay.slow': [
    'I said stay fast. I didn’t mean now. Slow down.',
    'Dagny. She had said that you should stay four times as fast as the rain. Now you are nearly there.',
  ],
  'hay.ylva': [
    'Fifty hats, for hay. And she still asks whether I’m wearing mine.',
    'Ylva, on guard at the bridge. She means her mother Hedda, who had told her on the radio to put a hat on.',
  ],

  'hay.rain.1': [
    'I’m on the wagon with the radio. I’m the lookout. I can’t see the end of the valley any more. Over.',
    'The rain hides it.',
  ],
  'hay.rain.2': [
    'Now the big wood has gone. There was a whole wood there. Over.',
    'The rain has come closer and hides it.',
  ],
  'hay.rain.3': [
    'It’s eaten the road. I can smell it. Emil says you can’t smell rain. I can. Over.',
    'The rain has come closer and hides the road.',
  ],
  'hay.rain.4': ['I can hear it on the roofs now! Over!', 'The rain has reached the town beside the meadow.'],
  'hay.near': [
    'There’s a sheet in the grass. Land next to it. Not on it. It’s Hedda’s. Over.',
    'A bed sheet that shows where to land.',
  ],
  'hay.near.late': [
    'It’s all wet. We’ve gone in. You can still come. Hedda says a hat is a hat. Over.',
    'The rain got there before the helicopter.',
  ],
  'hay.begun': ['They’re coming! Hedda’s first. She’s never first. Over.', 'They run to the helicopter.'],
  'hay.begun.sheet': [
    'You’re on the sheet. Hedda can see that you’re on the sheet. Over.',
    'You landed on the bed sheet that was there to show the place.',
  ],
  'hay.blown': [
    'That one doesn’t need a hat any more. Over.',
    'The wind from the rotor has scattered one of the haycocks.',
  ],
  'hay.gone': [
    'That was a hat. Now it’s a bird. Over.',
    'The wind from the rotor has carried off one of the pieces of canvas from a haycock.',
  ],
  'hay.gone.sheet': [
    'That was Hedda’s sheet. She isn’t saying anything. It’s very loud. Over.',
    'The wind from the rotor has carried it off. Hedda’s silence is what is so loud.',
  ],
  'hay.last': [
    'That’s all the hats. There’s one heap left. Now Hedda’s looking at her sheet. Over.',
    'There were fifty hats for fifty-one haycocks.',
  ],
  'hay.last.under': [
    'That’s all the hats, and one heap’s left. She needs the sheet. You’re standing on it. Over.',
    'There were fifty hats for fifty-one haycocks. Hedda needs her bed sheet, and the helicopter stands on it.',
  ],
  'hay.over': [
    'It’s {n, number}. Hedda counted. Then she counted again, but it was still {n, number}. Over.',
    'So many haycocks have something over them and are dry.',
  ],
  'hay.over.all': [
    'That’s every single one! Hedda’s sheet looks the best. It’s got stripes. Over.',
    'All haycocks are covered: fifty with hats, and one with a bed sheet.',
  ],
  'hay.over.one': [
    'One’s got wet. Hedda says that one’s for the goat. We haven’t got a goat. Over.',
    'All haycocks but one are dry.',
  ],
  'hay.over.even': [
    'Fifty hats and fifty heaps. It only came out right because you blew one down. Over.',
    'There had been fifty-one haycocks.',
  ],
  'hay.over.none': [
    'It’s all wet. Hedda says the hats are for next time. Over.',
    'The rain got to the hay before the hats did.',
  ],
  'hay.paid': [
    'That was the mess tent. I’ve eaten things in there I couldn’t name. This is the best it’s ever done.',
    'Dagny. She had cut up the tent in which the soldiers used to eat, and made hats for haycocks out of it.',
  ],
  'hay.paid.late': [
    'They’ve paid you for coming. Nobody pays for wet hay, and I can’t blame them.',
    'Dagny. The rain got there first.',
  ],
  'hay.sounds': [
    'It’s raining on all {n, number} of them. We’re standing still, so we can hear it. It sounds lovely. Over.',
    'Tilda, about the haycocks with canvas over them.',
  ],
  'hay.morning': [
    'Emil says good morning to the hats. There are {n, number} of them. He says it’s only polite. Over.',
    'The hats are pieces of canvas over haycocks.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
