import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'supply.medicine.title': ['Medicine for Sorrel'],
  'supply.medicine.brief': [
    'The clinic ran out on Tuesday. The road bridge is down, so it goes by air. One crate is plasma. It does not like being dropped.',
    'Typed on a job slip by Dagny.',
  ],
  'supply.flour.title': ['Flour for Sorrel'],
  'supply.flour.brief': [
    'Two crates of flour and a bale of blankets. Heavy, dull, and the reason a town is still a town.',
  ],
  'supply.pump.title': ['A pump for Sorrel'],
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

  'supply.maren.name': ['Maren Oake'],
  'supply.maren.role': ['Open Hands, Sorrel', 'The aid group she works for, and the town.'],
  'supply.intro.1': [
    'Larkspur Ops, radio check. You’re reading me, so the radio works. That’s one thing that does.',
    'The first words in the game.',
  ],
  'supply.intro.2': [
    'You’ve got a helicopter, two tents and me. You used to be somebody. The tents don’t care.',
  ],
  'supply.intro.3': [
    'Open Hands wants three crates in Sorrel. Medicine. They pay when it lands. Take it or don’t, but we eat if you fly.',
  ],
  'supply.offer.1': [
    'Got another one for you. {count, plural, one {# crate} other {# crates}} for {place}, {pay, number} when it lands.',
    'pay is money.',
  ],
  'supply.offer.2': [
    'Open Hands called again. {kg, number} kilos for {place}. They asked nicely, which is new.',
  ],
  'supply.offer.3': ['Work’s in. {place}, {pay, number} if it gets there. You know the way.'],
  'supply.take.first': ['Good. They’re loading you now. Start her up. She takes her time, like all of us.'],
  'supply.loaded.first': [
    '{kg, number} kilos aboard. You’ll feel it. Pull gently and give her room.',
    'She/her is the helicopter.',
  ],
  'supply.nag': ['You can start her while they load, you know. She takes ages.'],
  'supply.engine': ['There she goes. I can hear that loose panel from here.'],
  'supply.up.first': [
    'You’re up. Follow the river, it goes straight to Sorrel. And stay low. High is where people get shot at.',
  ],
  'supply.up.1': ['Off you go, then. River, gorge, Sorrel.'],
  'supply.up.2': ['I’ll be on this frequency. I’m always on this frequency.'],
  'supply.bridge': [
    'That’s Six Arch. The government blew it up. Or the rebels did. Depends who’s buying the drinks. Go through the gap.',
    'A broken stone viaduct across the gorge, with its middle missing.',
  ],
  'supply.guns': [
    'The ridge has guns on both sides. Stay down in the valley and nobody wastes a shell on you.',
  ],
  'supply.near.first': ['Sorrel’s ahead. Look for orange panels and smoke. The smoke shows your wind.'],
  'supply.near': ['Sorrel’s ahead. Same pad, same smoke.'],
  'supply.slow.first': ['Start slowing now. You can’t brake a helicopter, you can only ask it.'],
  'supply.slow': ['Lose your speed early. You know this part.'],
  'supply.hello.first': [
    'You found us! Stay in your seat, we’ll carry. Careful with the middle one, it’s plasma!',
    'The last sentence is for the people unloading.',
  ],
  'supply.hello.1': ['Good to see you again. Hands are on the way.', 'Hands: people to help carry.'],
  'supply.hello.2': ['There’s our helicopter. The children have started drawing it. It always has a face.'],
  'supply.hello.3': ['Stay in your seat, pilot. We have this.'],
  'supply.thanks.first': [
    'That’s all three. We ran out on Tuesday. Thank you, pilot. I’ve told your Ops the money is sent.',
  ],
  'supply.thanks.1': ['That’s everything. Thank you. Fly safely.'],
  'supply.thanks.2': ['You have no idea what this buys us. Thank you, pilot.'],
  'supply.thanks.3': ['All here, all counted. The money is on its way.'],
  'supply.paid.first': [
    'They’ve paid. {total, number}. Actual money. Come home before somebody asks for it back.',
  ],
  'supply.paid.1': ['{total, number} in. We eat tonight.'],
  'supply.paid.2': ['Paid in full. I counted twice, out of habit.'],
  'supply.paid.3': ['Money’s here. {total, number}. Now bring my helicopter home.'],
  'supply.paid.poor': [
    'They’ve paid, less what you broke. {total, number}. Next time fly as if it were eggs.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
