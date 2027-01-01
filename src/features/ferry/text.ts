import { defineText, type TextOf } from '#text/messages.ts';

/**
 * A ferry between Sorrel, a small town, and a village on the other bank that nobody in Sorrel talks about. Oleg, the baker
 * of Sorrel, cut the boat loose four years ago so that soldiers could not cross. He uses few words. Luka is his twin
 * brother, older by ten minutes, lives in the village, and talks more. They have not spoken since. Dagny runs the camp, blunt
 * and dry. Tilda is eleven, takes things literally, and ends with "over". Everybody hears everybody on the radio.
 */
const text = defineText({
  'ferry.title': [
    'A boat on the stones',
    'The title of a job: to pull a ferry up the river to where it belongs.',
  ],
  'ferry.brief': [
    'Oleg wants his ferry back. She’s on a gravel bank down the river. He’ll sit in her, and you’ll pull. I asked if he can swim. He said he’s a baker.',
    'Typed on a job slip by Dagny. The ferry is a flat wooden boat.',
  ],
  'ferry.fact.boat': [
    'A flat ferry, {kg, number} kilos dry. She floats. Don’t lift her',
    'What the job is about. It is towed on a line under the helicopter.',
  ],
  'ferry.fact.oleg': [
    'Oleg, with a rope',
    'Who comes along in the helicopter. The rope is a big coil of hemp.',
  ],
  'ferry.fact.to': [
    'The old landing below Sorrel',
    'Where the ferry goes: where people used to cross the river.',
  ],
  'ferry.fact.risk': [
    'Too fast, and the river comes in over the bow.',
    'What to look out for: the boat takes in water when it is towed fast.',
  ],
  'ferry.stones': ['The gravel bank', 'Where to land: a bank of stones in the river with a boat on it.'],
  'ferry.boat': ['The ferry', 'Something to hover over: a boat with a man in it.'],

  'ferry.goal.fetch': ['Fetch {who} in {place}', 'What to do next.'],
  'ferry.goal.board': ['{who} gets in', 'What happens now, while the helicopter waits.'],
  'ferry.goal.bar': ['Land beside the ferry, on the gravel bank', 'What to do next.'],
  'ferry.goal.short': [
    '{m, plural, one {One metre} other {# metres}} too far. Land closer to the ferry',
    'What to do next. He has a heavy rope to carry.',
  ],
  'ferry.goal.climb': ['{who} climbs into the ferry', 'What happens now, while the helicopter waits.'],
  'ferry.goal.hook': [
    'Hover low over the bow. {who} hooks the line on',
    'What to do next. He stands in the boat with the ring of the line on a pole.',
  ],
  'ferry.goal.tow': [
    'Pull her up the river to the old landing. Slowly',
    'What to do next. The boat hangs on a line behind the helicopter.',
  ],
  'ferry.goal.full': ['Hold still. She is full of water', 'What to do next. He bails the boat out.'],
  'ferry.goal.ties': [
    'Hold her there while the rope is made fast',
    'What to do next. The boat is near the bank.',
  ],
  'ferry.goal.cross': [
    'Pull her over to the other bank',
    'What to do next. A rope runs out behind the boat.',
  ],
  'ferry.goal.hauls': ['Hold her there. {who} hauls her in', 'What to do next. The boat is near the bank.'],
  'ferry.goal.let': ['Let go of the line', 'What to do next. The boat is where it should be.'],
  'ferry.goal.home': ['Fly home to {place}', 'What to do next.'],

  'ferry.slip.fee': ['From a biscuit tin in the bakery', 'The first line on the pay slip.'],
  'ferry.slip.dry': [
    'Came up the river dry',
    'A line on the pay slip: extra money, as the boat took in little water.',
  ],
  'ferry.deed.up': ['Brought the ferry back to Sorrel', 'What people remember about you.'],

  'ferry.lies': [
    'That boat’s been on the stones for four years. I asked why, once. Once. Over.',
    'Tilda. The pilot flies over an old ferry on a gravel bank. She got no answer.',
  ],
  'ferry.offer.1': [
    'Sorrel, I have Oleg’s slip here. It says “helicopter”, and then it says “please”. What for?',
    'Dagny calls the baker. He has asked for the helicopter for the first time.',
  ],
  'ferry.offer.2': [
    'There’s a boat. Down the river, on the stones. I want her back.',
    'Oleg. The boat is a ferry.',
  ],
  'ferry.offer.3': [
    'I cut her loose. Four years ago. I never told my brother.',
    'Oleg. He thinks that he says this only to people who know his brother is out of reach.',
  ],
  'ferry.offer.4': ['He’s got a radio now. You just did. Over.', 'Tilda. His brother can hear all of this.'],
  'ferry.offer.again': [
    'Oleg’s boat is still on the stones. So is Oleg, in a manner of speaking.',
    'Dagny offers the same job again. He cannot stop thinking about it.',
  ],
  'ferry.take': [
    'He’s at Sorrel, with a rope over his shoulder that he can hardly see past. Fetch him first.',
    'Dagny. Oleg waits beside the landing ground.',
  ],
  'ferry.board': ['Down the river. On the stones. You’ll see her.', 'Oleg has got in. She is a boat.'],
  'ferry.bar': ['There. Put me down beside her. Not on her.', 'Oleg sees the boat. She is the boat.'],
  'ferry.short': [
    'That’s {m, number} metres, with this rope. I’m a baker, not a goat.',
    'Oleg. The helicopter has landed too far from the boat.',
  ],
  'ferry.climbs': [
    'Four years of rain in her. I’ll bail. You come over the bow with that hook.',
    'Oleg stands in the boat and scoops water out of it.',
  ],
  'ferry.ring': ['Ring’s up. In over the bow. Low.', 'Oleg holds the ring of the line up on a pole.'],
  'ferry.lower.1': ['Lower.', 'Oleg stands in the boat with a pole. The helicopter is too high.'],
  'ferry.lower.2': ['Down. Like a loaf out of the oven.', 'The helicopter is too high over him.'],
  'ferry.higher.1': ['Up!', 'The helicopter comes too low over him.'],
  'ferry.higher.2': ['Up. I need that hat.', 'The helicopter comes too low over him.'],
  'ferry.still.1': ['Hold her there.', 'The helicopter moves about over him.'],
  'ferry.still.2': ['Still. The river moves enough for two.', 'The helicopter moves about over him.'],
  'ferry.ahead': ['Forward a bit.', 'Which way the helicopter should go.'],
  'ferry.back': ['Back a bit.', 'Which way the helicopter should go.'],
  'ferry.left': ['Left a bit.', 'Which way the helicopter should go.'],
  'ferry.right': ['Right a bit.', 'Which way the helicopter should go.'],
  'ferry.hooked': [
    'She’s on. Up the river now. Slowly.',
    'Oleg has hung the line of the boat into the hook.',
  ],
  'ferry.hooked.again': ['On again. Slowly, this time.', 'The line had come off. She is on the hook again.'],
  'ferry.off': ['She’s off. Four years, and she’s off.', 'The boat has come off the stones and floats.'],
  'ferry.river': [
    'I told them the river took her. They wrote that down.',
    'Oleg, in the boat. Soldiers asked him about the ferry when the war began.',
  ],
  'ferry.asked': [
    'They’d come to ask who goes over. I said nobody does. Then I had to go and make it true.',
    'Oleg. Soldiers wanted to know who crosses the river. So he cut the ferry loose.',
  ],
  'ferry.waited': [
    'He stood on the other side a whole day. I watched him wait. I couldn’t shout it, could I.',
    'Oleg speaks of his brother, who waited for the ferry.',
  ],
  'ferry.wet.1': [
    'Slower. I’m bailing the river.',
    'Water comes in over the bow, because the boat is pulled too fast.',
  ],
  'ferry.wet.2': ['She’s drinking it. Ease off.', 'Water comes in over the bow. She is the boat.'],
  'ferry.full': [
    'Stop. She’s full. Hold still and let me bail.',
    'The boat is full of water and swims just under.',
  ],
  'ferry.loose': [
    'Stone’s down. She’ll hold. Come back over the bow.',
    'The line has come off. He has dropped a stone on a rope as an anchor.',
  ],
  'ferry.two': [
    'There are two Olegs at the river. One of them is nobody. Over.',
    'Tilda sees the twins. In Sorrel people say that nobody lives across the river.',
  ],
  'ferry.near': [
    'There’s the post. Hold her off it, and hold her still. I’ll throw.',
    'He will throw a rope to the bank.',
  ],
  'ferry.caught': [
    'He’s got it. He always could catch.',
    'Oleg has thrown a rope, and his brother has caught it.',
  ],
  'ferry.cross': [
    'That’s his knot. Now over to ours. The rope comes along.',
    'His brother has tied the rope to a post.',
  ],
  'ferry.throws': ['Hold her. This one’s mine.', 'He throws a loop of rope over a post on his own bank.'],
  'ferry.fast': ['She’s fast. Let her go.', 'The boat is tied up. The helicopter can drop the line.'],
  'ferry.up': [
    'Stay and watch, if you like. It’s only a ferry.',
    'Oleg is about to cross the river by himself.',
  ],
  'ferry.meets.1': [
    'It was your turn.',
    'Luka, to his brother. They took turns to visit each other, until four years ago.',
  ],
  'ferry.meets.2': ['I know. I’m here.', 'Oleg.'],
  'ferry.meets.3': ['You took four years.', 'Luka.'],
  'ferry.meets.4': ['I had bread in the oven.', 'Oleg. It is the best excuse that he has.'],
  'ferry.meets.5': [
    'Oleg. You’re sitting on the key. No, don’t get up.',
    'Dagny. His radio is switched on by accident, and the whole valley listens.',
  ],
  'ferry.meets.again.1': [
    'You’ve still got that apron.',
    'Luka, to his brother. They see each other every evening now.',
  ],
  'ferry.meets.again.2': ['It’s a good apron.', 'Oleg.'],
  'ferry.paid': [
    '{total, number}, in coins, out of a biscuit tin. He had it ready. I think he’s had it ready for a while.',
    'Dagny pays the pilot with money from Oleg.',
  ],
  'ferry.dropped': [
    'Oleg says she’s waited four years. She can wait till you’re back.',
    'Dagny. The pilot has given up the job. She is the boat.',
  ],
  'ferry.nobody': [
    'Nobody came over for supper. I gave nobody the big chair. Over.',
    'Tilda. Nobody is what people call those from the other side of the river.',
  ],
  'ferry.torn': [
    'That was the rope. We’ll splice it. You’ll fly higher.',
    'The helicopter has cut the ferry’s rope.',
  ],
  'ferry.due': [
    'Oleg’s been asking after you. He only asks in the morning. By now he’s asleep in the flour.',
    'Dagny. Oleg has a job for the pilot. He bakes at night.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
