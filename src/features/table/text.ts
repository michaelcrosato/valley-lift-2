import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Hedda has a stall in Sorrel, no radio, and a loud voice. Tilda, who is eleven, stands at the radio, repeats what she shouts
 * and ends with "over". Casper is Hedda's son: nineteen, polite, and he says things that would have been better for business
 * if he had not. Dagny runs the camp, blunt and dry. She has eaten off two crates since you flew her last table away, and
 * she does not take presents.
 *
 * All of these are heard on the radio, most of them while flying, so keep them short.
 */
const text = defineText({
  'table.title': ['A table for Dagny'],
  'table.brief': [
    'One oak table, round, second hand. It goes under you on ropes. A table top is a wing that nobody asked for, so please fly it slowly. No returns. Mother made me write that.',
    'Written on a stall receipt by Casper, whose mother sells the table. It hangs on a rope under the helicopter.',
  ],
  'table.fact.load': ['One round table, 34 kg, on a rope under you'],
  'table.fact.risk': [
    'Faster than 70 km/h, or 38 knots, it dances. Sooner into the wind',
    'What to look out for. The table hangs on a rope, and the wind gets under it.',
  ],
  'table.ledger': ['One oak table, round. No returns', 'In the list of what money was spent on.'],

  'table.slip.fee': [
    'Delivery of one table. I don’t take presents',
    'The first line on the pay slip. Dagny pays for the delivery, because she does not want it to be a present.',
  ],
  'table.slip.legs': [
    '{n, plural, one {# leg} other {# legs}}, as counted',
    'A line on the pay slip: how many legs the table still has. There should be four.',
  ],

  'table.goal.fetch': ['Fly to {place}. The table is there', 'What to do next.'],
  'table.goal.rolls': ['Casper is bringing the table', 'What is going on.'],
  'table.goal.ties': ['Casper puts ropes round it', 'What is going on.'],
  'table.goal.hooks': ['Casper hooks it on', 'What is going on. The rope of the table, onto the helicopter.'],
  'table.goal.fly': [
    'Take it to Dagny, 70 km/h at most',
    'What to do next. The table hangs under the helicopter.',
  ],
  'table.goal.let': ['Let go of the table', 'What to do next. It hangs on a hook, and stands on the ground.'],
  'table.goal.home': ['Land at {place}', 'What to do next.'],

  'table.offer': [
    'Hedda says Dagny eats off two crates. She’s got a table. It’s round and it’s oak and it’s a hundred and seventy. Over.',
    'A girl repeats what a woman at a market stall says. It is the price, in the money of the valley.',
  ],
  'table.offer.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'table.offer.much': ['That’s a lot', 'An answer on the radio, about a price. Under 24 characters.'],
  'table.offer.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'table.offer.next': [
    'Hedda’s found another one. Same size. She says don’t ask where from. A hundred and seventy. Over.',
    'Another table, because the first one was lost on the way.',
  ],
  'table.offer.next.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'table.offer.next.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'table.offer.again': [
    'Hedda says the table’s still here. It hasn’t got any lighter. A hundred and {less, select, yes {fifty} other {seventy}}. Over.',
    'less says whether she has come down with the price.',
  ],
  'table.offer.again.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'table.offer.again.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'table.bolt': [
    'She says a hundred and fifty, and one leg is from another table. That last bit was Casper. Over.',
    'She comes down with the price of a table. Her son tells the truth about it, though nobody asked him.',
  ],
  'table.bolt.take': [
    'A hundred and fifty',
    'An answer on the radio: yes, for that price. Under 24 characters.',
  ],
  'table.bolt.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'table.no': ['She says it won’t get any rounder. Over.', 'The pilot does not want the table.'],
  'table.think': ['She says think about it, then. Over.', 'The pilot has not answered.'],
  'table.sold': [
    'Sold! Casper’s bringing it. He’s already told me it’s heavy. Over.',
    'He rolls the table to the helicopter.',
  ],
  'table.stands': [
    'There’s something of yours standing in Sorrel. They won’t say what. Tilda laughed.',
    'It is a table for her, and nobody has told her.',
  ],

  'table.short': [
    '{m, plural, one {A metre} other {# metres}} too far, I’m sorry. I’ve got the ring, and the rope’s run out.',
    'The rope on the table does not reach the helicopter.',
  ],
  'table.up': [
    'If it dances, slow down. It danced at Mother’s wedding too.',
    'The table has just left the ground, on a rope. In too much wind it swings about.',
  ],
  'table.dances': [
    'It’s dancing! I can see it from here. Slower! Over.',
    'The table swings about on its rope, because the helicopter is too fast.',
  ],
  'table.creaks': [
    'If it creaks, that’s the leg. If it stops creaking, that’s also the leg. Slower, please.',
    'One leg of the table is loose, and will fall off.',
  ],
  'table.fell': [
    'Something’s come off your table. I think it was a leg. Over.',
    'The table hangs under the helicopter.',
  ],
  'table.fell.told': [
    'Casper says that was the one from the other table. He’s gone to look for it. Over.',
    'One leg of the table never belonged to it, and has fallen off.',
  ],
  'table.fell.bridge': [
    'A table leg has just gone past my bridge. What do I put in the book?',
    'Ylva, on guard on a bridge, writes down whatever goes past.',
  ],

  'table.near': [
    'What have you got under there? I’ve no paper for anything.',
    'She sees something hanging under the helicopter.',
  ],
  'table.near.nothing': ['Nothing', 'An answer on the radio. Under 24 characters.'],
  'table.near.table': ['A table', 'An answer on the radio. Under 24 characters.'],
  'table.near.so': [
    'Nothing’s got {legs, select, three {three} other {four}} legs. Put it down before it runs.',
    'The pilot said that nothing hangs under the helicopter. She has counted its legs.',
  ],
  'table.near.got': [
    'I’ve got a table. It’s two crates. Well, put it down, now that you’ve brought it all this way.',
    'She has no real table, and will not say that she would like one.',
  ],
  'table.near.right': [
    'You’ve gone quiet. It’s got legs. Put it down where I can see it.',
    'The pilot has not answered her question.',
  ],
  'table.given': [
    'That’s Hedda’s. She’s been trying to sell that since the spring.',
    'She recognises the table.',
  ],
  'table.given.three': [
    'That’s Hedda’s. It had four legs when I said no to it.',
    'She recognises the table. One leg has fallen off on the way.',
  ],
  'table.paid': [
    'I don’t take presents. I take deliveries. It’s on the slip.',
    'She pays the pilot for the table, so that it is not a present.',
  ],
  'table.laid': [
    'It’s level. I’ve put a pencil on it, and it’s still there.',
    'A pencil would roll off a table that is not level.',
  ],
  'table.laid.three': [
    'Three legs and seven tins of beans. Don’t get hungry on that side.',
    'The tins of food stand under the corner of the table where the leg is missing.',
  ],
  'table.heard.1': ['Hedda wants to know if it’s standing. Over.', 'The table.'],
  'table.heard.2': ['It’s standing. You can sit on both sides of it.'],
  'table.heard.3': ['She says that’s what a table is. Over.'],
  'table.heard.three.1': ['Hedda wants to know if it’s standing. Over.', 'The table.'],
  'table.heard.three.2': ['On three legs and my lunch.', 'Tins of food stand where the leg is missing.'],
  'table.heard.three.3': [
    'She says that was the one from the other table. Over.',
    'One leg never belonged to it.',
  ],

  'table.lost': [
    'Somebody’s got a table now, and it isn’t Dagny. Hedda’s looking for another. Over.',
    'It was let go in the middle of nowhere.',
  ],
  'table.broken': [
    'I think that’s firewood now. Mother says no returns. She’ll find you another one.',
    'The table is broken. She sells no-returns goods.',
  ],
  'table.dropped': [
    'Then it stays here. It’s yours, though. People will just have to walk round it.',
    'The pilot has bought the table and does not want to take it along.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
