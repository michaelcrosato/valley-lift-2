import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Luka is Oleg's twin, and everything that Oleg does not say has gone to him. He dyes cloth, talks while he does it, and is
 * glad and careful at once that somebody has found them. Nela is nine and stays at her window.
 */
const text = defineText({
  'places.teasel': [
    'Teasel',
    'A hamlet of weavers and dyers, named after the thistle that cloth is brushed with. On no map.',
  ],
  'teasel.luka.name': ['Luka'],
  'teasel.nela.name': ['Nela', 'The girl with the mirror, nine years old.'],

  'teasel.hello.1': [
    'You turned round. Two years she’s been at that window with my shaving mirror, and you’re the first who ever turned round.',
    'A girl signals to aircraft with a mirror and the sun. The pilot has just landed because of it.',
  ],
  'teasel.hello.2': [
    'I’m Luka. I dye. Cloth, I mean. That’s Nela up there. She’s nine and she knows one letter, S. She says it’s for somebody.',
    'S in Morse code. In English "dye" sounds like "die", hence "cloth, I mean". Find a joke of your own, or none.',
  ],
  'teasel.hello.dark.1': [
    'Who’s there? … Nobody comes here at night. Nobody comes here by day either, but at night you notice.',
  ],
  'teasel.hello.dark.2': [
    'Luka. I dye cloth. There’s a girl up there who’ll be furious. Two years with a mirror, and you come when there’s no sun.',
  ],
  'teasel.hello.dull.1': [
    'How did you find us? There’s no sun in her mirror, and that’s the only sign we’ve got.',
    'A girl signals to aircraft with a mirror and the sun. It rains, or it is early or late in the day.',
  ],
  'teasel.hello.dull.2': [
    'I’m Luka. I dye cloth. There’s a girl at that window who’ll be furious. Two years with a mirror, and you come without it.',
  ],
  'teasel.smoke.none': [
    'There used to be smoke over Sorrel, every morning at half past five. Baker’s hours. It stopped in the spring. I try not to count.',
    'The baker there is his brother, and has had no flour since.',
  ],
  'teasel.smoke': [
    'There’s smoke over Sorrel again. Half past five, that’s a baker. All summer there was none. You wouldn’t know who bakes there?',
    'He hopes that it is his brother, and does not say so.',
  ],
  'teasel.smoke.face': ['A man with your face.', 'The baker is his twin.'],
  'teasel.smoke.flour': ['I only bring the flour.'],
  'teasel.brother.face.1': [
    'It’s his face too. We’re twins. I’m the older one, by ten minutes, and I’ve never let him forget it.',
  ],
  'teasel.brother.face.2': [
    'Four years I’ve looked at that smoke, and when it stopped I told myself that anybody can run out of wood.',
  ],
  'teasel.brother.flour.1': ['The flour. Then that smoke is yours as well. I’ll have to be polite to you.'],
  'teasel.brother.flour.2': [
    'He’s my brother, if it’s him. Same face, fewer words. When it stopped, I told myself that anybody can run out of wood.',
  ],
  'teasel.brother.silence.1': ['No. Why would you. It’s a brother I’m short of, that’s all.'],
  'teasel.brother.silence.2': [
    'Mind you, he’d have said exactly what you just said.',
    'The pilot said nothing.',
  ],

  'teasel.call.1': ['Does that radio of yours reach as far as Sorrel? … Oleg? It’s me. It was your turn.'],
  'teasel.call.2': ['I know.'],
  'teasel.call.3': [
    'I stood down there a whole day. No ferry. No rope, even. I thought they’d got you.',
    'The two sides of the river were joined by a ferry that hung on a rope, four years ago.',
  ],
  'teasel.call.4': [
    'I took the rope in. No rope, no ferry. No ferry, no Teasel. They never asked.',
    'He hid the hamlet from the occupiers by taking away the only way to it.',
  ],
  'teasel.call.5': ['It’s in my cellar. I grease it every spring.', 'The rope of the ferry.'],
  'teasel.call.6': ['They’ve both gone quiet. They’re both still holding the button down. Over.'],

  'teasel.wants.1': ['We took a vote. Six for a radio, five against. So we’d like half of one.'],
  'teasel.wants.2': [
    'The half that listens. Nobody ever found a house by what it heard. Your Dagny will know where to saw.',
    'A receiver without a transmitter. "Where to saw" is a joke: he knows that one does not saw a radio in half.',
  ],
  'teasel.radio.title': ['Half a radio'],
  'teasel.radio.brief': [
    'For a place that isn’t on the map, so don’t ask the map. A receiver, batteries, and a crate of flour, because I can’t help myself. They want to hear us. They don’t want to be heard.',
    'Typed on a job slip by Dagny.',
  ],
  'teasel.radio.risk': [
    'No road, no beacon, and nobody to talk you in. Look for the smoke.',
    'What to look out for on the way to the hidden hamlet.',
  ],
  'teasel.radio.fee': ['Twelve metres of blue cloth', 'A line on the pay slip. They have no money.'],
  'teasel.radio.offer': [
    'Half a radio. I’ve taken out the half that talks and painted an ear on the rest, so you know which half it is.',
  ],
  'teasel.radio.offer.trees': [
    'Half a radio, with an ear painted on it. It’s for some trees, I’m told. They only want to listen.',
    'The pilot had told her that there is nothing but trees where the hidden hamlet is.',
  ],
  'teasel.brought.1': ['Somebody’s painted an ear on it.'],
  'teasel.brought.2': ['… No, leave it. That’s exactly how it should look. Mind the washing.'],
  'teasel.radio.paid': [
    'Twelve metres of blue. That’s what it says here, under money. I’ll think of something.',
    'The hamlet has paid for its radio in cloth.',
  ],
  'teasel.sock': [
    'You’ve seen the windsock? That’s their blue. It’s the best-dressed thing in the camp, and it knows it.',
    'She has had the camp’s windsock made new, from the blue cloth.',
  ],
  'teasel.ear.1': [
    'It hangs in the kitchen. The aerial’s out with the washing. If anybody asks, it’s for socks.',
    'An aerial wire that looks like a washing line.',
  ],
  'teasel.ear.2': [
    'Eleven of us round it every evening, and not a word. Nela only wants the girl who says ‘over’.',
    'That girl is Tilda, on the radio in Sorrel.',
  ],

  'teasel.lesson.o.1': [
    'Dagny says nobody’s listening up in the hills. Hello, nobody! This is Tilda. Over.',
    'Dagny may not say on the air who listens there, and Tilda takes her at her word. From now on "nobody" is whom she talks to. If your language needs a "not" with "nobody", find a way in which all of these lines still work.',
  ],
  'teasel.lesson.o.2': [
    'I’m going to teach you a letter. It’s O. Long, long, long. Now you. Over.',
    'Morse code.',
  ],
  'teasel.nobody.o': [
    'You’re up there. Is nobody signalling? Three long ones or three short ones? Over.',
    'Flashes from a mirror. Tilda means the girl whom she calls "nobody".',
  ],
  'teasel.nobody.o.long': ['Three long ones.'],
  'teasel.nobody.o.short': ['Three short ones.'],
  'teasel.o.long': [
    'That’s O! Nobody learns that fast! Over.',
    'It sounds like praise for the pupil, and it is: "nobody" is what she calls her.',
  ],
  'teasel.o.short': ['That’s the old one. That’s S. Longer, nobody. Count to three. Over.'],
  'teasel.o.silence': [
    'You don’t have to say. I’ll ask again when you’ve looked. Over.',
    'The pilot gave no answer.',
  ],
  'teasel.lesson.v.1': ['Hello, nobody. Now it’s V. Short, short, short, long. Over.', 'Morse code.'],
  'teasel.lesson.v.2': [
    'People forget the long one at the end. Oleg did, and he’d practised on the table. Over.',
  ],
  'teasel.nobody.v': [
    'What comes after the three short ones? Please look very carefully. Over.',
    'Flashes from a mirror. It should be a long one, as in the letter V. She has left it out.',
  ],
  'teasel.nobody.v.none': ['Nothing.', 'After three short flashes comes nothing.'],
  'teasel.nobody.v.long': ['A long one.', 'After three short flashes comes a long one.'],
  'teasel.v.none': [
    'I knew it! Nobody forgets the long one. Short, short, short, lo-o-ong. Over.',
    'Read it both ways: everybody remembers it, and the girl called "nobody" has forgotten it.',
  ],
  'teasel.v.long': ['Good. Then nobody knows V. Over.', 'By which she means that her pupil does.'],
  'teasel.v.silence': ['I can wait. V isn’t going anywhere. Over.', 'The pilot gave no answer.'],
  'teasel.lesson.er.1': ['Hello, nobody. E is one short one. R is short, long, short. Over.', 'Morse code.'],
  'teasel.lesson.er.2': [
    'Now send all four, one after another, in the order I taught you. It’s a surprise. Over.',
    'The four letters O, V, E, R make the word "over". Do not give it away here. In every language they stay these four.',
  ],
  'teasel.nobody.word': [
    'It’s four letters and it’s a word. What does nobody say? Over.',
    'The word is "over", in Morse code, flashed with a mirror. If she still leaves out the long one in V, it says "oser".',
  ],
  'teasel.nobody.word.over': ['“Over.”', 'What the pilot reads from the flashes of the mirror.'],
  'teasel.nobody.word.oser': [
    '“Oser.”',
    'What the pilot reads from the flashes of the mirror, if one flash of "over" is missing. Keep these letters.',
  ],
  'teasel.word.over.1': [
    'That’s what I say! That’s mine! Nobody’s ever said it back to me. Over.',
    'It is true both ways.',
  ],
  'teasel.word.over.2': ['Nobody’s coming along nicely.', 'Dagny knows very well who "nobody" is.'],
  'teasel.word.oser': [
    'That isn’t a word. It’s the long one again, behind the three short ones. Nobody’s nearly there. Over.',
    'The letter V has been sent as S.',
  ],
  'teasel.word.count': [
    'Are you sure? Look at the second letter again. I’ll hold my breath. Over.',
    'The pilot has read S where there is a V, which has one long flash more.',
  ],
  'teasel.word.silence': [
    'You can use a pencil. I always do. Over.',
    'The pilot has not said which word it is.',
  ],
  'teasel.breakfast.1': [
    'Nela came down to breakfast. On her own two feet. We’ve been carrying it up to that window for two years.',
  ],
  'teasel.breakfast.2': ['She wanted to know how you spell Tilda.'],
  'teasel.breakfast.dare.1': [
    'Nela came down to breakfast. We’ve been carrying it up to that window for two years.',
  ],
  'teasel.breakfast.dare.2': [
    'She says she can say ‘oser’ now. I looked it up. It’s French, and it means to dare. I left it at that.',
    'She wanted to spell "over", and nobody told her that a flash was missing. "Oser" really is French for "to dare".',
  ],
  'teasel.breakfast.dare.3': ['And she wanted to know how you spell Tilda.'],
  'teasel.nobody.name': [
    'Oleg says the mirror’s gone long. Does nobody still say ‘over’? Over.',
    'The mirror now sends a longer word: her own name.',
  ],
  'teasel.nobody.name.tilda': ['It says Tilda.'],
  'teasel.nobody.name.longer': ['Something longer.'],
  'teasel.name.tilda': [
    '… Nobody knows my name. Over.',
    'She is moved. It is true both ways: the girl whom she calls "nobody" knows it.',
  ],
  'teasel.name.longer': ['Then read it to me, one at a time. I’ve got a pencil. Over.'],
  'teasel.name.silence': [
    'It’s all right. Longer is good. Over.',
    'The pilot has not said what the mirror sends.',
  ],

  'teasel.cloth.title': ['Blue from nowhere'],
  'teasel.cloth.brief': [
    'Hedda has seen our windsock and wants cloth for the stall. She hasn’t asked where it’s from, and I haven’t told her, and we both know. Pick it up in Teasel and take it to Sorrel.',
    'Typed on a job slip by Dagny. Teasel is the hidden hamlet, and in Sorrel everybody knows of it and nobody says so.',
  ],
  'teasel.cloth.offer': [
    'There’s nothing to load here. You fly out empty for once, and don’t tell me what a waste of fuel it is.',
    'The freight has to be fetched somewhere else.',
  ],
  'teasel.cloth.offer.again.1': [
    'More cloth. Hedda’s sold out. She says it sells best when she won’t say why.',
  ],
  'teasel.cloth.offer.again.2': ['It’s the cloth again. Fly out empty, come back colourful.'],
  'teasel.cloth.loading': [
    'Twenty lengths, and I’ve only got the two arms. Keep the engine off the madder.',
    'Madder is a red dye. He means the wind and the soot of the helicopter.',
  ],
  'teasel.blue': [
    'Hedda has got blue! People ask her where it’s from. She says nowhere. Nowhere has very good blue. Over.',
    'The cloth comes from the hidden hamlet, of which nobody speaks on the air. Tilda takes "nowhere" for its name.',
  ],

  'teasel.rain': ['Leave it, it’s only water. The cloth was wet when I hung it up.'],
  'teasel.again.1': ['Mind the madder. It’s drying. Everything here is always drying.', 'A red dye.'],
  'teasel.again.2': [
    'There are eleven of us. Nine are behind the curtains. Give them time. They haven’t had a visitor since the ferry.',
  ],
  'teasel.again.3': ['If your hands turn blue, don’t worry. Mine have been since I was twelve.'],
  'teasel.again.4': ['I talk while I work. Otherwise I never find out what I think.'],
  'teasel.upstairs': [
    'She heard you long before I did. She won’t come down. She says whoever leaves the window misses something.',
    'The girl with the mirror.',
  ],
  'teasel.again.5': [
    'Ten lengths on the hill, and nobody to wear them. You start with the cloth. The people come back for it, or they don’t.',
  ],

  'teasel.map': [
    'You were down for a while there, and I’ve got nothing but trees on that hill. What’s there?',
    'Dagny looks at her map.',
  ],
  'teasel.map.dyer': ['A dyer and a mirror.'],
  'teasel.map.trees': ['Trees.'],
  'teasel.pencil.dyer': [
    'Then I’ll draw it in. In pencil, so I can rub it out again if the wrong people look.',
  ],
  'teasel.pencil.trees': ['Trees, then. I thought I saw one of them smoking. I must be getting old.'],
  'teasel.pencil.silence': ['All right. I didn’t ask.'],
  'teasel.map.heard': [
    'I heard all that. So did everybody. I’ve drawn it in, in pencil, so I can rub it out if the wrong people look.',
    'She has drawn the hidden hamlet into her map.',
  ],
  'teasel.unsaid.1': [
    'There’s one thing we never say on the radio. I was allowed to not say it. That was hard. Over.',
    'She knew of the hidden hamlet all along.',
  ],
  'teasel.unsaid.2': [
    'Oleg goes to look at the sky over there every evening. He says it’s for the weather. Over.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
