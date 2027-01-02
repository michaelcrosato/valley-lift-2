import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Cream only turns to butter if somebody shakes it for a long time, and this helicopter shakes. Tilda is eleven, speaks for
 * Sorrel on the radio, takes what people say at its word, and ends with "over". For weeks she has talked to somebody who can
 * only answer with a mirror, whom she calls "nobody", because she was told that nobody lives up there. Nela is that nobody:
 * nine years old, pale from a window, and short of words. Luka is Nela's neighbour, glad and talkative. Dagny is blunt and
 * dry. Emil is shy, and not used to the radio.
 */
const text = defineText({
  'cargo.trough': ['Cream, in a dough trough', 'Forty litres of it, in the long wooden box of a baker.'],

  'butter.title': ['Forty litres, shaken', 'The title of a job. The litres are cream.'],
  'butter.brief': [
    'Cream from the cows, in Oleg’s old dough trough with the lid nailed down. It goes to the place that isn’t on the map, and it’s to be butter when it gets there. So forget everything you’ve learned about flying smoothly, for ten minutes. Tilda comes along to watch the nails. She says.',
    'Typed on a job slip by Dagny. Cream turns to butter when it is shaken. Tilda has another reason to come along.',
  ],
  'butter.again.title': ['Another forty litres', 'The title of a job. The litres are cream.'],
  'butter.again.brief': [
    'Cream from Sorrel again, and butter on arrival. You know the speed. Tilda has to mind the radio, so nobody will be there to tell you that you’re flying too well.',
    'Typed on a job slip by Dagny. Cream turns to butter when it is shaken, so here one has to fly badly.',
  ],
  'butter.terms': [
    'and {each, number} for every kilo that’s butter when it gets there',
    'Follows the pay on a job slip. Money without a currency.',
  ],
  'butter.fact.tilda': ['Tilda, to watch the nails', 'Who comes along, on a job slip.'],
  'butter.fact.risk': [
    'She shakes most at around 40 km/h, or 22 knots. This once, stay there.',
    'What to look out for, on a job slip. She is the helicopter.',
  ],

  'butter.goal.cream': [
    'Shake the cream: stay at around 40 km/h, or 22 knots',
    'The helicopter shakes most at that speed.',
  ],
  'butter.goal.smooth': ['Too smooth. Nothing is happening in there', 'The cream is not being shaken.'],
  'butter.goal.whipped': [
    'It’s whipped. Keep shaking',
    'The cream is stiff by now, and will be butter soon.',
  ],
  'butter.goal.lumps': ['It’s knocking in there. Nearly butter', 'Lumps of butter knock against the wood.'],
  'butter.goal.done': ['It’s butter. Fly to {place} as well as you can'],
  'butter.goal.meet': ['Give them a moment', 'Two girls meet who have only known each other from far away.'],
  'butter.goal.open': ['Luka opens the lid'],
  'butter.goal.fetch': ['Tilda is still in {place}. Go back for her'],
  'butter.goal.asleep': ['She’s asleep. Fly so that she stays that way'],
  'butter.goal.still': [
    'She’s asleep. Stay as you are',
    'The helicopter has landed, and she has not noticed.',
  ],

  'butter.slip.fee': ['For flying like that', 'On a pay slip. They were paid to fly badly.'],
  'butter.slip.again': ['For flying like that again', 'On a pay slip. They were paid to fly badly.'],
  'butter.slip.butter': [
    '{n, plural, one {# kilo of butter} other {# kilos of butter}}, at {each, number}',
    'On a pay slip, with the price for each kilo.',
  ],
  'butter.slip.whipped': ['Whipped cream, for lack of patience', 'On a pay slip. It was to be butter.'],
  'butter.slip.cream': ['Forty litres of cream, well travelled', 'On a pay slip. It was to be butter.'],
  'butter.slip.slept': ['From Emil, for ten minutes of quiet', 'On a pay slip. Tilda slept on the way home.'],

  'butter.call.1': [
    'The other day there was a can of cream in your helicopter. When it got here it was butter. Nobody told you, in case you were hurt. Over.',
    'Shaking turns cream to butter. They think that the pilot might be ashamed of flying like that.',
  ],
  'butter.call.2': [
    'It isn’t the pilot, it’s the Heron. There’s a speed between hovering and flying where she rattles your teeth.',
    'The Heron is the helicopter.',
  ],
  'butter.call.3': [
    'Our churn went into the stove the first winter. So we’ve got forty litres of cream and no churn. But we’ve got you. Over.',
  ],
  'butter.call.4': [
    'And I know who has bread and no butter. Nobody. So we’re taking it to nobody. I’m coming too. Over.',
    'She calls the girl with the mirror "nobody", because she was told that nobody lives up there.',
  ],
  'butter.call.still.1': [
    'The cream’s still here, and it’s still cream. I’ve looked every hour. It isn’t doing it by itself. Over.',
  ],
  'butter.call.still.2': ['There’s cream, there’s nobody, and there’s me. All we need is you. Over.'],
  'butter.take': ['I’m standing at the pad already. I’ve been standing here since breakfast. Over.'],
  'butter.take.again': ['I’ve got my boots on the right feet this time. Over.'],

  'butter.nails': ['Oleg put four nails in the lid. I’m here in case of a fifth. Over.'],
  'butter.stay': [
    'There’s a speed between hovering and flying where everything rattles. You’ve spent weeks learning to get through it. Now stay in it.',
  ],
  'butter.minds': [
    'Emil here. I’ve been left in charge of the radio. Over. … No. Not over. Sorry.',
    '"Over" ends what one says on the radio. He is not used to it.',
  ],
  'butter.beside': [
    'You’re right next to me. I don’t have to say it when you’re right next to me. … Over.',
    'She means the word that ends whatever she says on the radio.',
  ],
  'butter.asked': ['I asked Emil if I could come, while he was counting. He nodded. He was counting. Over.'],
  'butter.tall': [
    'Is she tall? … Don’t tell me. Over.',
    'The girl with the mirror, whom she will meet soon.',
  ],
  'butter.hands': [
    'What do people do with their hands, when they meet? I asked Emil. He doesn’t know either. Over.',
  ],
  'butter.idiot': [
    'You can spell “idiot” with the letters she’s got. I checked. She hasn’t. Over.',
    'Use a mild insult that can be spelt with these letters: S, O, V, E, R, T, I, L, D, A.',
  ],
  'butter.pencil': [
    'I’ve brought her half my pencil. I’m keeping the half with the rubber. I make more mistakes. Over.',
    'A rubber rubs out what a pencil has written.',
  ],

  'butter.smooth.1': ['It isn’t doing anything in there. You’re flying too well. Over.'],
  'butter.smooth.2': ['Worse, please. Over.'],
  'butter.smooth.3': ['Emil says you’re the best pilot in the valley. That’s the whole problem. Over.'],
  'butter.smooth.4': [
    'I can’t hear it. Before, I could hear it. Over.',
    'The cream, when it is being shaken.',
  ],
  'butter.smooth.5': ['Could you do the bit where my teeth hurt? Over.'],
  'butter.smooth.6': ['Slower. But not stopped. It’s the part in the middle. Over.'],
  'butter.smooth.again.1': ['You’re flying beautifully. Stop it.'],
  'butter.smooth.again.2': [
    'I can hear from here that nothing’s rattling. In between hovering and flying, remember?',
  ],
  'butter.smooth.again.3': ['That’s very smooth. They’ll get forty litres of very smooth cream.'],
  'butter.smooth.again.4': ['Never thought I’d say it. Could you fly a bit worse?'],
  'butter.spilt.1': ['Some came out. I’ve dealt with it. Over.', 'She has licked it up.'],
  'butter.spilt.2': ['That was about a spoonful. I’ve got a spoon with me. Over.'],
  'butter.spilt.3': ['There’s some on the ceiling. I can’t reach the ceiling. Over.'],
  'butter.stiff.1': ['It’s stopped sloshing. I think it’s broken. Over.'],
  'butter.stiff.2': ['It isn’t broken, it’s whipped. Keep shaking.'],
  'butter.lumps': ['Something’s knocking. From the inside. Over.'],
  'butter.done': ['Stop! Stop, it’s butter! … You can fly again. Over.'],

  'butter.there': ['There was somebody at that window. Now there isn’t. … I think she’s coming down. Over.'],
  'butter.there.cream': ['We’re here. It’s still cream. We could go round again. Over.'],
  'butter.there.whipped': ['We’re here, and it’s nearly something. We could go round again. Over.'],
  'butter.stairs': [
    'She’s been on the stairs since four. She’s washed her neck. Nobody asked her to.',
    'Nela, who never leaves her window otherwise.',
  ],
  'butter.smaller.1': ['She’s smaller than her letters.'],
  'butter.smaller.2': ['Over.', 'The first word that she has ever said to her.'],
  'butter.smaller.3': ['… That’s my word. She can have it. Over.'],
  'butter.oser.1': ['She’s smaller than her letters.'],
  'butter.oser.2': [
    'Oser.',
    'She has learnt "over" in Morse code with one sign missing, and believes that this is the word. The same as the word that she spells with the mirror.',
  ],
  'butter.oser.3': ['… I’m not telling her. It’s better. Over.'],
  'butter.shakes': [
    'They’re shaking hands. They’ve been shaking hands for some time now. Nobody’s shown them how it ends.',
  ],
  'butter.opened.butter.1': ['Butter. Four years I’ve dreamed of this. In the dream there was toast.'],
  'butter.opened.butter.2': ['It’s yellow. It went in white. Over.'],
  'butter.opened.whipped.1': [
    'It’s a cloud. … No, leave it. Nobody here has ever had a cloud for breakfast.',
    'He looks at whipped cream. It was to be butter.',
  ],
  'butter.opened.whipped.2': ['It stays on the spoon upside down. I’ve tried it twice. Over.'],
  'butter.opened.cream.1': ['All that way, and it’s arrived exactly as it left. I know people like that.'],
  'butter.opened.cream.2': ['It’s good cream, though. It’s seen a lot. Over.'],
  'butter.parts.1': ['Are you coming back?'],
  'butter.parts.2': ['Every time there’s cream. … Over.'],
  'butter.left': [
    'You’ve left Tilda on a hillside with the only person who ever answered her. She won’t mind. Go back anyway.',
  ],

  'butter.four': ['I was up at four. I’m not tired. I’m only telling you. Over.'],
  'butter.nail': ['She bites her nails. So do I. I never told her that. Over.'],
  'butter.mirror': ['She let me hold the mirror. It’s heavier than it looks from here. Over.'],
  'butter.loud': ['She says you’re loud. I said one gets used to it. Over.'],
  'butter.drops': [
    'I’m only resting my… Ov…',
    'Her eyes, she means. She falls asleep before she has said it, and before the end of "over".',
  ],
  'butter.gone': ['Emil here. She’s gone quiet. She never goes quiet. Is something broken?'],
  'butter.gone.asleep': ['She’s asleep.'],
  'butter.gone.fine': ['Nothing’s broken.'],
  'butter.gone.round': [
    'Oh. … Then go round once more, if the fuel allows it. She was up at four.',
    'So that she can sleep a little longer.',
  ],
  'butter.gone.guess': ['Good. Good. … She’s asleep, isn’t she. I’ll turn this down.'],
  'butter.gone.silence': ['You can’t talk. She’s asleep. … I’ll be quiet. I can do quiet.'],
  'butter.mumbles': [
    '… long, long, long …',
    'She talks in her sleep: three long ones are the letter O in Morse code, the first that she has taught anybody.',
  ],
  'butter.whispers': ['I’m whispering. She’s two kilometres away from me, asleep, and I’m whispering.'],
  'butter.shaken.1': ['I wasn’t asleep. I was listening with my eyes shut. Over.'],
  'butter.shaken.2': ['What? … Is it butter? … Oh. Over.'],
  'butter.shaken.3': ['I was counting. I’ve lost count now. Over.'],
  'butter.bump': [
    'We’re down. I saw all of it. Over.',
    'She has slept until now, and would rather not say so.',
  ],
  'butter.quiet.1': ['Why’s it so quiet? … I wasn’t asleep. Over.'],
  'butter.quiet.2': ['She slept through that engine. It’s the quiet that wakes them.'],

  'butter.paid.butter': [
    'You were asked to fly badly, you flew badly, and they paid you for it. Frame that slip.',
  ],
  'butter.paid.whipped': ['Whipped cream. You gave up at the interesting part.'],
  'butter.paid.cream': ['They’ve paid you for taking cream for a walk.'],
  'butter.knife': ['Hedda sent me half a pound of it. And to think I had the knife out all this time.'],
  'butter.half': ['Hedda sent me half a pound of it. I put it on the table and looked at it first.'],

  'butter.named.1': ['Nobody’s got a name. I’m not allowed to say it on the air. It’s a good one. Over.'],
  'butter.named.2': ['I’m sure it is. Well done.'],
  'butter.mornings': ['She’s down every morning now. She’s rude at breakfast. It’s wonderful.'],
  'butter.nela.1': ['You’re loud. Over.'],
  'butter.nela.2': ['I can do the whole alphabet except Q. Nobody needs Q. Over.'],
  'butter.nela.3': ['Is she coming? … Is there cream? Over.'],
  'butter.nela.4': ['From the window you were this big. Over.', 'She shows it with two fingers.'],
  'butter.nela.5': ['I saw you before he did. I always see you before he does. Over.'],
  'butter.nela.6': ['Half a pencil’s enough, if you don’t press. Over.'],

  'butter.again.call.1': [
    'There’s cream again. We can’t drink it as fast as they make it. You know what to do. Over.',
    'The cows.',
  ],
  'butter.again.call.2': ['Nobody’s out of butter. You’d have to fly badly again. Over.'],
  'butter.again.call.3': [
    'Forty litres, and it isn’t getting any younger. I can’t come, I’ve got the radio. Shake it for me. Over.',
  ],
  'butter.again.call.4': ['Oleg’s nailed the trough shut again. He says four. I counted five. Over.'],
  'butter.again.take.1': ['Tell nobody I’m well. And ask nobody how she is. Over.'],
  'butter.again.take.2': ['I’ve written on the lid. It’s short, so she can read it. Over.'],
  'butter.again.take.3': ['Thank you. Remember: not too well. Over.'],
  'butter.again.stay.1': ['You know the speed. It’s the one you usually can’t wait to be rid of.'],
  'butter.again.stay.2': ['In between hovering and flying, and stay there. Mind your fillings.'],
  'butter.again.stay.3': ['Everything I taught you, the other way round. Off you go.'],
  'butter.lid.butter.1': ['Butter. I’ll never get used to it. I don’t intend to.'],
  'butter.lid.butter.2': ['There. That’s eleven people who’ll say good morning and mean it.'],
  'butter.lid.butter.3': ['You must have flown like a cart on a stair. Thank you.'],
  'butter.lid.whipped.1': ['A cloud again. Everybody says you’re to do it like this every time.'],
  'butter.lid.whipped.2': ['Whipped. So close. It’ll be gone before I find the sugar we haven’t got.'],
  'butter.lid.cream.1': ['Cream. You’ve been flying well again, haven’t you.'],
  'butter.lid.cream.2': ['Not a lump in it. That must have been a lovely flight.'],
});

export default text;
declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
