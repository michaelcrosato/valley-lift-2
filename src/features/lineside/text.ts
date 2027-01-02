import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Emil mends the telegraph on the far bank of the river, pole by pole, for days, and tells the radio about it. He is sixty
 * and mends clocks: polite, precise, afraid of heights and of most other things, which he hides by talking. He never
 * shortens a word. Dagny is short and dry. Ylva guards the broken bridge for the Front, the rebels.
 */
const text = defineText({
  'lineside.begun.1': [
    'I have nothing else to do on this side, so I will go on with the wire. It is {n, number} poles.',
    'He has just helped to bring a telegraph wire over a broken bridge, and is on the far side of it, alone.',
  ],
  'lineside.begun.2': ['On foot. With two pairs of pliers. Do you have a ladder?', 'Dagny asks him.'],
  'lineside.begun.3': ['No. That is the weak part of the plan.', 'He does not have a ladder.'],
  'lineside.cart': [
    'I have found a cart with a ladder on it. The man who left it has been gone for four years. I have written him a receipt.',
    'A hand cart for mending the telegraph, left beside the road when the war began.',
  ],
  'lineside.first': [
    'That is the first one up. It leans. So did the one before it, and that one stood for thirty years.',
    'A telegraph pole that he has put up by himself.',
  ],
  'lineside.spruce': [
    'The Front has left me eight spruces beside the road. Ylva says that they fell off a lorry. They have been peeled.',
    'Young trees, ready to be used as telegraph poles. Nobody peels what falls off a lorry: it was meant for him.',
  ],
  'lineside.strip': [
    'I tie a strip of Hedda’s curtain to every pole I have seen to. So that you see the wire, and so that I do not climb one twice.',
    'Red cloth on the mended telegraph poles. Hedda is a neighbour of his.',
  ],
  'lineside.cuts': [
    'Some of these wires were up until quite recently. Dagny says that I should ask you about it. I would rather not.',
    'The pilot has flown into some of them.',
  ],
  'lineside.knees': ['My knees have asked how many poles there are. I have not told them.'],
  'lineside.count': [
    'Emil’s at {n, number} poles. I had him down for three.',
    'Dagny did not expect him to get this far.',
  ],
  'lineside.half': [
    'That is more than half of them. Dagny says that the second half is always shorter. I have measured. It is not.',
    'Half of the telegraph poles.',
  ],
  'lineside.rungs': [
    'I no longer count the rungs. There are twenty. There are always twenty.',
    'The rungs of his ladder.',
  ],
  'lineside.last.1': [
    'There is no more wire. There are forty-five more poles. I have counted them with the field glass. Twice.',
    'He has mended the telegraph as far as there was wire to mend it with.',
  ],
  'lineside.last.2': [
    'I’m sitting on two kilometres of it. Let me get used to the idea.',
    'Dagny uses a drum of telegraph wire as a bench.',
  ],
  'lineside.last.3': ['I can wait. I have a stool.'],

  'lineside.camp': [
    'If you see a small light beside the road, that is me. I am not afraid of the dark. I am reporting the light.',
    'He spends the night in the open, beside a fire.',
  ],
  'lineside.evening.1': [
    'Ylva and I speak on the wire in the evening. She asks what I can see. I say, poles.',
    'He mends the telegraph. Ylva is at the other end of it, on the bridge.',
  ],
  'lineside.evening.2': [
    'The wire hums in the evening. It is a quarter-tone too low. I will see to it tomorrow.',
    'The wind makes the telegraph wire hum. He has the ears of a man who mends clocks.',
  ],
  'lineside.evening.3': [
    'I always sit down on the side of the fire where the smoke is not. It always notices.',
  ],
  'lineside.morning': [
    'Good morning. I have slept well. I woke up twice, and both times I was still beside a road.',
  ],
  'lineside.night': [
    'Good evening. That was either you or the weather.',
    'The helicopter has just passed close to his camp in the dark.',
  ],

  'lineside.blown': [
    'Please go a little higher. I need one hand for my cap, and the other two for the rest.',
    'The wind from the rotor blows on him while he works.',
  ],
  'lineside.blown.up': [
    'Please do not blow at me. I am holding on to the wire, and the wire is holding on to nothing.',
    'He is at the top of a ladder. The wind is what the rotor makes.',
  ],
  'lineside.blown.again': [
    'You are doing it again. I can see everything up here that I would land on.',
    'He is at the top of a ladder, in the wind that the rotor makes.',
  ],
  'lineside.waits': [
    'You are parked on the road. I can wait. I am good at it.',
    'The helicopter is in the way of his cart.',
  ],
  'lineside.back': [
    'Somebody has been through the wire behind me. I am walking back. It is {m, number} metres, and I know them all.',
    'The pilot has flown into a wire that he had mended.',
  ],
  'lineside.went': [
    '{n, plural, one {One pole} other {# poles}} since we last spoke. I mention it because nobody was there.',
    'He has mended that many telegraph poles while the pilot was resting.',
  ],
  'lineside.rain': [
    'I have an umbrella and two hands. It is one hand short.',
    'It rains, and he is at work.',
  ],
  'lineside.visit': [
    'You have come to look. Please look at the second one from the bridge. The second one is straight.',
    'The helicopter has landed beside him. He means the telegraph poles that he has put up.',
  ],
  'lineside.visit.again.1': [
    'It is good of you to stop. I do not stop. When I stop, I think about the height.',
    'The helicopter has landed beside him. He works on a ladder.',
  ],
  'lineside.visit.again.2': [
    'Do not switch it off on my account. No. Please do switch it off.',
    'The helicopter has landed beside him, and its rotor blows on him.',
  ],
  'lineside.supper.beans.1': ['I have a can of beans. I do not have a can opener. I have asked the can.'],
  'lineside.supper.beans.2': [
    'I’d send somebody over with something hot. But there’s nowhere to land down there. It’s all trees.',
    'Dagny. He sleeps beside a road in a wood.',
  ],
  'lineside.supper.beans.3': [
    'Tomorrow there are fewer trees. I have looked ahead.',
    'He walks on along the road the next day.',
  ],

  'lineside.supper.place': [
    'Emil’s camp',
    'Where to land: beside a road, near the lean-to in which he spends the night.',
  ],
  'lineside.supper.asks': ['Hedda Teske', 'The name on the job paper: who asks for it, and pays.'],
  'lineside.supper.title': ['Supper for Emil'],
  'lineside.supper.brief': [
    'Soup for a man with a can of beans and nothing to open it with. Hedda pays by the spoon. The lid doesn’t fit, so fly as if it were your floor. It is.',
    'Typed on a job slip by Dagny. She means the floor of the helicopter: what slops over lands there.',
  ],
  'lineside.supper.risk': [
    'The wire behind Emil. He stands in front of it with a lantern.',
    'On the job paper, after “Mind”. A telegraph wire beside the spot to land on.',
  ],
  'lineside.supper.terms': [
    'and {each, number} for every spoon that gets there',
    'On the job slip, right after the pay. Money. She pays for the soup by the spoon.',
  ],
  'lineside.supper.fee': ['For going', 'The first line on the pay slip.'],
  'lineside.supper.spoons': [
    '{n, plural, one {# spoon of soup} other {# spoons of soup}}',
    'A line on the pay slip.',
  ],
  'lineside.supper.goal.land': [
    'Land beside Emil’s lantern',
    'What to do next. He holds it up to show the place.',
  ],
  'lineside.supper.goal.out': ['Emil is coming for the soup'],
  'lineside.supper.goal.light': [
    'Emil is taking it to the light',
    'He has the soup in his arms and carries it to his lantern, to count the spoons there.',
  ],
  'lineside.supper.goal.counts': [
    'Emil is counting the spoons: {n, number}',
    'Spoons of soup. The number goes up while he counts.',
  ],

  'lineside.supper.offer.1': [
    'Hedda says nobody puts up poles on cold beans. She’ll pay for every spoon of soup that gets to Emil. Over.',
    'Tilda. The poles are those of the telegraph that Emil mends.',
  ],
  'lineside.supper.offer.2': [
    'I happen to have some left over. About forty spoons.',
    'Dagny. That is a whole pot of soup. She would never say that she has made it for him.',
  ],
  'lineside.supper.offer.3': [
    'Hedda says that isn’t left over. That’s a pot. Over.',
    'Tilda. There is a whole pot of soup, and Dagny has said that it is left over.',
  ],
  'lineside.supper.offer.second': [
    'There’s a second pot. Don’t ask me why there’s a second pot.',
    'Dagny. The first pot of soup did not get there.',
  ],
  'lineside.supper.more.1': ['I’ve made too much. Again.', 'Dagny, about soup.'],
  'lineside.supper.more.2': [
    'I got up at five to have this left over.',
    'Dagny, about soup. She does not notice what she has just admitted.',
  ],
  'lineside.supper.more.3': [
    'Hedda’s sent me her recipe. It says “until it’s done”. Nine times.',
    'Dagny, about soup.',
  ],
  'lineside.supper.often.1': [
    'Soup’s ready. Yes, left over. No, I don’t want to talk about it.',
    'Dagny. She cooks for Emil every evening and says each time that it is left over.',
  ],
  'lineside.supper.often.2': [
    'There’s a carrot in it today. Don’t tell him. Let him find it.',
    'Dagny, about the soup for Emil.',
  ],
  'lineside.supper.often.3': [
    'I’ve put less salt in. He won’t say anything, so have a look at his face.',
    'Dagny, about the soup for Emil.',
  ],
  'lineside.supper.take': [
    'It’s full to the top, and the lid’s off a different pot. So no clever turns.',
    'Dagny. You took the job: a pot of soup.',
  ],
  'lineside.supper.take.again.1': [
    'Same pot, same lid. We’ve had words, the lid and I.',
    'Dagny. The lid of the soup pot does not fit.',
  ],
  'lineside.supper.take.again.2': [
    'I tried leaving some room at the top. Then there was more soup.',
    'Dagny. The pot is full to the brim again.',
  ],
  'lineside.supper.take.again.3': ['Quick, then. It’s hot, and it knows it.', 'Dagny, about a pot of soup.'],
  'lineside.supper.take.again.4': [
    'Mind the corners. We’ve only got the one mop.',
    'Dagny. What slops over lands on the floor of the helicopter.',
  ],
  'lineside.supper.take.again.5': [
    'Good. I was going to stand here and hold it until you said yes.',
    'Dagny, about a pot of soup.',
  ],
  'lineside.supper.loaded': [
    'Pot’s in. I’ve packed it in hay. It’ll stay hot longer than you will.',
    'Dagny. A pot in a box full of hay stays hot for hours.',
  ],
  'lineside.supper.loaded.again.1': [
    'It’s in the hay. It sleeps better than either of us.',
    'Dagny. The pot of soup stands in a box full of hay.',
  ],
  'lineside.supper.loaded.again.2': ['In you go. …I meant the pot.', 'Dagny, loading a pot of soup.'],
  'lineside.supper.loaded.again.3': [
    'Strapped in, packed in hay, and the lid’s pretending to fit.',
    'Dagny. A pot of soup.',
  ],
  'lineside.supper.loaded.again.4': ['Pot’s in. The smell’s free.', 'Dagny. A pot of soup.'],
  'lineside.supper.loaded.again.5': [
    'He’ll have seen the sun go. That’s when he starts pretending he isn’t listening for you.',
    'Dagny, about Emil, who waits for his supper beside a road.',
  ],
  'lineside.supper.up': [
    'Soup doesn’t mind leaning. It minds jerks. We’ve that in common.',
    'Dagny, as you take off with a pot of soup. A jerk is a sudden pull, and also somebody nasty.',
  ],
  'lineside.supper.spilt': ['I heard that. That was the lid.', 'Dagny. Some soup has slopped over.'],
  'lineside.supper.spilt.again.1': [
    'You don’t have to stir it. It’s been stirred.',
    'Dagny. Some of the soup has slopped over again.',
  ],
  'lineside.supper.spilt.again.2': [
    'There goes another spoon. I can hear Hedda not paying for it.',
    'Dagny. Some of the soup has slopped over again. Hedda pays by the spoon.',
  ],
  'lineside.supper.spilt.again.3': [
    'That floor’s eaten better this week than I have.',
    'Dagny. Some of the soup has slopped over again.',
  ],

  'lineside.supper.stands': [
    'I have read how one does this. One stands with one’s back to the wire and looks confident.',
    'He shows the helicopter where to land, with a lantern.',
  ],
  'lineside.supper.lantern': [
    'I am the lantern. The wire is behind me. Please do not land on either of us.',
    'The helicopter is close to where he stands.',
  ],
  'lineside.supper.lantern.again.1': ['Good evening. I am the lantern again.'],
  'lineside.supper.lantern.again.2': [
    'I can hear you. I can smell you as well. That is a compliment to Dagny.',
    'The helicopter is close to where he stands, and brings soup.',
  ],
  'lineside.supper.lantern.again.3': [
    'It is a new meadow and the same wire. It is behind me.',
    'He shows the helicopter where to land.',
  ],
  'lineside.supper.tail.1': [
    'I have a good view of your tail. It would be better if you had one of me. The wire is where I am.',
    'The helicopter hovers close to him and has its back to him, and so to the telegraph wire behind him.',
  ],
  'lineside.supper.tail.2': [
    'You have your back to me, and I have mine to the wire. One of us ought to turn round.',
    'The helicopter hovers close to him and has its back to him, and so to the telegraph wire behind him.',
  ],

  'lineside.supper.counted.1': [
    '{n, number} spoons. I have counted twice, to have it longer.',
    'He counts how much soup has come.',
  ],
  'lineside.supper.counted.2': [
    '{n, number} spoons. It makes a change from counting poles.',
    'He counts how much soup has come. By day he mends telegraph poles.',
  ],
  'lineside.supper.counted.3': [
    '{n, number} spoons, with that lid. I take my cap off to you. It is back on now.',
    'He counts how much soup has come. The lid does not fit, and so little has slopped over.',
  ],
  'lineside.supper.some': [
    '{n, number} spoons. The other {m, number} are on your floor. I can smell them from here.',
    'He counts how much soup has come. There were forty. m is 5 or more.',
  ],
  'lineside.supper.half': [
    '{n, number} spoons. The hay has had the others. I did not know that hay was fond of soup.',
    'He counts how much soup has come. The pot stands in a box of hay, and a lot has slopped into it.',
  ],
  'lineside.supper.few': [
    '{n, plural, one {One spoon} other {# spoons}}, and a box of wet hay. I will eat slowly.',
    'He counts how much soup has come. The pot stands in a box of hay, and most of it has slopped into that.',
  ],
  'lineside.supper.none': [
    'There is no soup in this. There is a pot, and it is warm. I will hold it for a while.',
    'All of the soup has slopped over on the way.',
  ],
  'lineside.supper.paid': [
    '{n, number} out of forty. I lose more than that between the stove and the table.',
    'Dagny. So many spoons of soup got there.',
  ],
  'lineside.supper.paid.again.1': [
    '{n, number} spoons. I’m keeping a list. So is he.',
    'Dagny. So many spoons of soup got there. He counts them too.',
  ],
  'lineside.supper.paid.again.2': [
    '{n, number}. Hedda’s paid for every one. She asked whether we round up.',
    'Dagny. So many spoons of soup got there, and Hedda pays by the spoon.',
  ],
  'lineside.supper.paid.again.3': [
    '{n, number} out of forty. With that lid, I’d call it a good evening.',
    'Dagny. So many spoons of soup got there. The lid does not fit.',
  ],
  'lineside.supper.paid.again.4': [
    '{n, number} spoons. Come home before he tries to give you the pot to wash.',
    'Dagny. So many spoons of soup got there.',
  ],
  'lineside.supper.paid.again.5': [
    '{n, number}. The rest’s in the hay. I’ll tell the next goat I meet.',
    'Dagny. So many spoons of soup got there, out of forty. The pot stands in hay, and goats eat hay.',
  ],
  'lineside.supper.paid.poor': [
    '{n, number} out of forty. The rest is on our floor, and you know where the mop is.',
    'Dagny. So many spoons of soup got there. The floor is that of the helicopter.',
  ],
  'lineside.supper.leaves': [
    'The lantern stays where it is until you have gone. So does the wire.',
    'He has put it down in front of the telegraph wire, so that the helicopter can keep clear of that.',
  ],
  'lineside.supper.eats.1': [
    'It is a great deal of soup to be left over.',
    'He suspects that Dagny has cooked it for him.',
  ],
  'lineside.supper.eats.2': ['Eat your soup, Emil.', 'Dagny.'],
  'lineside.supper.ate.1': [
    'Emil, Hedda asks what you said about the soup. Word for word. Over.',
    'Tilda. Hedda wants to know whether he liked it.',
  ],
  'lineside.supper.ate.2': ['I said thank you.'],
  'lineside.supper.ate.3': ['She says that’s two words. Over.', 'Tilda. He had said “thank you”.'],
  'lineside.supper.ate.again.1': ['I am warm as far down as the boots.', 'He has eaten the soup.'],
  'lineside.supper.ate.again.2': [
    'I have washed the spoon. It is the last thing one can do for a soup like that.',
  ],
  'lineside.supper.ate.again.3': [
    'Ylva asks on the wire what I have had. I have told her. It is quiet on the wire now.',
    'He has eaten soup. She stands guard on a bridge and has none. They talk over the telegraph wire that he mends.',
  ],
  'lineside.supper.dropped.1': [
    'Emil, there’s no soup tonight. The pilot’s thought better of it.',
    'Dagny. You gave up on the job.',
  ],
  'lineside.supper.dropped.2': ['Then it is biscuits. One knows where one is with biscuits.'],

  'lineside.supper.pliers.1': [
    'I keep the pliers in the hay box at night. They are warm in the morning. Please do not tell Dagny.',
    'The box of hay that kept his soup hot. He works with pliers.',
  ],
  'lineside.supper.pliers.2': ['This is an open channel, Emil.', 'Dagny. Everybody can hear everybody.'],
  'lineside.supper.quicker': [
    'It goes quicker on soup. I have timed it.',
    'He mends the telegraph faster on the day after a good supper.',
  ],

  'lineside.calls': [
    'He rings me from every pole to ask whether it works. It works. It worked the first nine times.',
    'Ylva, at the other end of the telegraph wire that he mends.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
