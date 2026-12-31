import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'haul.fact.load': ['Load', 'On the job paper, before what has to be carried.'],
  'haul.fact.crate': ['{what}, {kg, number} kg', 'what is a kind of load, such as Flour.'],
  'haul.fact.crates': ['{n, number} × {what}, {kg, number} kg each', 'n is at least 2.'],
  'haul.fact.aboard': ['With you', 'On the job paper, before the people who come along.'],
  'haul.fact.from': [
    'From',
    'On the job paper, before the name of the place where the load has to be picked up first. Left out if that is the camp.',
  ],
  'haul.fact.to': ['To', 'On the job paper, before the name of a place.'],
  'haul.fact.risk': ['Mind', 'On the job paper, before what to look out for.'],

  'haul.goal.back': ['Land at {place} to load'],
  'haul.goal.load': ['Loading, {done, number} of {total, number}'],
  'haul.goal.board': ['{who} is getting in', 'who is a name.'],
  'haul.goal.via': ['To {place}, by way of {by}', 'Both are names of places.'],
  'haul.goal.land': ['Land on the pad in {place}'],
  'haul.goal.unload': ['Unloading, {done, number} of {total, number}'],
  'haul.goal.out': ['{who} is getting out', 'who is a name.'],
  'haul.goal.given': [
    'Delivered. Give them a moment.',
    'Everything is handed over, and people are looking at it.',
  ],

  'haul.slip.fee': ['Delivery', 'A line on the pay slip.'],
  'haul.slip.night': ['After dark', 'A line on the pay slip: they pay more when it comes at night.'],
  'haul.slip.care': ['Nothing broken', 'A bonus on the pay slip.'],
  'haul.slip.broken': ['Broken on the way', 'Taken off the pay.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
