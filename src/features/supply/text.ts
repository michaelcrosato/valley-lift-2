import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'supply.medicine.title': ['Medicine for Fennick'],
  'supply.medicine.brief': [
    'The clinic ran out on Tuesday. The road bridge is down, so it goes by air. One crate is plasma. It does not like being dropped.',
    'Typed on a job slip by Dagny.',
  ],
  'supply.flour.title': ['Flour for Fennick'],
  'supply.flour.brief': [
    'Two crates of flour and a bale of blankets. Heavy, dull, and the reason a town is still a town.',
  ],
  'supply.pump.title': ['A pump for Fennick'],
  'supply.pump.brief': ['Their well pump gave up. Here is another one that has only given up once.'],

  'supply.fact.load': ['Load'],
  'supply.fact.load.value': ['{count, plural, one {# crate} other {# crates}}, {kg, number} kg'],
  'supply.fact.to': ['To'],
  'supply.fact.to.value': ['{place}'],
  'supply.fact.risk': ['Risk'],
  'supply.fact.risk.narrows': [
    'Low, if you stay low',
    'A play on words: little danger, if you fly close to the ground.',
  ],

  'supply.goal.back': ['Land at {place} to load'],
  'supply.goal.load': ['Loading, {done, number} of {total, number}'],
  'supply.goal.river': ['Follow the river to {place}'],
  'supply.goal.land': ['Land on the pad in {place}'],
  'supply.goal.unload': ['Unloading, {done, number} of {total, number}'],

  'supply.slip.fee': ['Delivery', 'A line on the pay slip.'],
  'supply.slip.care': ['Nothing broken', 'A bonus on the pay slip.'],
  'supply.slip.broken': ['Broken on the way', 'Taken off the pay.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
