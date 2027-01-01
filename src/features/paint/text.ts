import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Luka is a dyer in a place that the valley had forgotten: quiet and dry, and he has not handled money for years. He makes
 * paint of the colours from his vats and linseed oil, and sells it by the tub. The tub has no lid. Dagny runs the camp, blunt
 * and dry, and paints your helicopter with what is left in it when you land, from the nose back. Tilda in Sorrel is eleven,
 * takes things literally, and ends with "over". Casper is nineteen and polite. Ylva sits on a bridge.
 *
 * All of these are heard on the radio, some of them while flying, so keep them short.
 */
const text = defineText({
  'cargo.paint-woad': ['Blue paint', 'In an open tub.'],
  'cargo.paint-madder': ['Red paint', 'In an open tub.'],
  'cargo.paint-weld': ['Yellow paint', 'In an open tub.'],
  'cargo.paint-green': ['Green paint', 'In an open tub.'],
  'cargo.litres': [
    '{n, plural, one {litre} other {litres}}',
    'Under a large number: how much paint is left in the tub. It slops over if one does not fly gently.',
  ],
  'paint.ledger': ['A tub of paint, no lid', 'In the list of what money was spent on.'],

  'paint.offer.woad': [
    'I’ve a tub of blue made up. Woad and oil, for doors. It’s a hundred and ten, and you needn’t go about that colour.',
    'He means the olive green of your helicopter. A hundred and ten is in the money of the valley. Woad is the plant the blue comes from.',
  ],
  'paint.offer.woad.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.woad.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.madder': [
    'There’s a tub of red by the vats. For the shutters. We voted on it, and it was six against. Is a hundred and ten a lot?',
    'They vote on everything. Nobody there has used money for years, so he is really asking.',
  ],
  'paint.offer.madder.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.madder.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.weld': [
    'I’ve a tub of yellow nobody has asked for. Weld. You’d be seen, I’ll say that for it. A hundred and ten?',
    'Weld is the plant the yellow comes from.',
  ],
  'paint.offer.weld.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.weld.no': ['Not today', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.green': [
    'Green, this week. Weld and woad. It’s a hundred and ten, and you’d look as if nothing had happened.',
    'Your helicopter was green when it came from the works.',
  ],
  'paint.offer.green.take': ['I’ll take it', 'An answer on the radio. Under 24 characters.'],
  'paint.offer.green.no': ['Not today', 'An answer on the radio. Under 24 characters.'],

  'paint.take.woad.1': ['Money. I’d forgotten how small it is.'],
  'paint.take.woad.2': [
    'It’s thirty litres and no lid. Fly it home level. What’s left when you land is how far it goes.',
    'How far along the helicopter the paint will reach.',
  ],
  'paint.take.madder.1': ['Sold. Six of us will sleep better.', 'Six of them voted against that colour.'],
  'paint.take.madder.2': [
    'Thirty litres, no lid. I never got round to lids. What’s left when you land is how far it goes.',
    'How far along the helicopter the paint will reach.',
  ],
  'paint.take.weld.1': ['You’re sure. … No, no. It’s yours.'],
  'paint.take.weld.2': [
    'No lid, so go gently. What’s left when you land is how far it goes. I’d start at the front.',
    'How far along the helicopter the paint will reach.',
  ],
  'paint.take.green.1': ['I respect that.'],
  'paint.take.green.2': ['There’s still no lid. Go gently, and your camp’ll have enough for the tail.'],
  'paint.no.woad': [
    'It keeps. It’s only me who doesn’t like looking at it.',
    'At the colour of your helicopter.',
  ],
  'paint.no.madder': ['That’s seven against, then.', 'They voted on that colour, and six were against it.'],
  'paint.no.weld': ['No. Nobody does.'],
  'paint.no.green': ['Fair enough. You’ve got one already.', 'A green. The helicopter came in that colour.'],

  'paint.back': ['Look at that. That’s the vat I fell in when I was six. It suits you better.'],
  'paint.back.some': [
    'You ran out. … It’s a good colour to run out of.',
    'Only a part of your helicopter is painted, because the paint was spilt on the way.',
  ],

  'paint.home.good': ['That’s nearly all of it. I had you down for half.'],
  'paint.home.some.1': ['You’ve painted the floor first.'],
  'paint.home.some.2': ['Some of it’s even in the tub.'],
  'paint.home.little': [
    'That’ll do the nose.',
    'What is left of the paint is enough for the front of the helicopter.',
  ],
  'paint.home.empty': [
    'That’s a tub. It’s a good tub.',
    'It is empty. All the paint is on the floor of your cabin.',
  ],
  'paint.begin': ['I’ve painted a barn, once. This is a barn with a tail.'],
  'paint.begin.next.1': ['Hold still. You’re good at that.'],
  'paint.begin.next.2': ['From the front, then. That way it looks as if I meant it.'],
  'paint.begin.again': [
    'Right. Where was I.',
    'She goes on painting the helicopter after you have been away, or after rain.',
  ],
  'paint.rain': [
    'Rain. I’m not painting puddles.',
    'She stops painting the helicopter until it is dry again.',
  ],
  'paint.off': [
    'I wasn’t finished. It’ll keep. So will I.',
    'You took off while she was still painting. The paint that is left waits for you.',
  ],
  'paint.off.half': ['You do know it’s only done on the one side.'],
  'paint.done': ['That’s it. Both sides. Mind the door, it’s wet.'],
  'paint.done.weld': [
    'It’s yellow with a yellow stripe. The stripe has lost.',
    'The helicopter has had a yellow stripe along its side since it was built.',
  ],
  'paint.done.green': ['Green on green. I’ve been at it for hours, and nobody will ever know.'],
  'paint.done.some': [
    'That’s as far as it goes. You’ll have to arrive forwards.',
    'The paint did not reach the tail.',
  ],
  'paint.done.nose': ['That’s the nose. From the front you’re somebody new.'],

  'paint.seen.woad': ['You’re blue. I nearly reported you as weather. Over.'],
  'paint.seen.madder': ['You’re red. Hedda wants to know what we’ve done. Over.'],
  'paint.seen.weld': ['You’re yellow. I can see you from further off than I can hear you. Over.'],
  'paint.seen.green': [
    'There’s somebody coming who sounds like you, only newer. Over.',
    'The helicopter has fresh paint in nearly the same green as before.',
  ],
  'paint.seen.half': ['You’re a different colour on one side. Are you two helicopters? Over.'],
  'paint.seen.some': ['Your front’s arrived in another colour. Is the rest coming? Over.'],
  'paint.bridge': [
    'You’ve been painted. Somebody had an afternoon.',
    'Somebody had time. On a bridge in the valley nobody has had an afternoon off.',
  ],
  'paint.bridge.woad': ['I took you for a piece of the river. Then you made a noise.'],
  'paint.wet': ['Is it dry? … No. Sorry. It’s only my thumb.', 'He has touched the fresh paint.'],
});

export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
