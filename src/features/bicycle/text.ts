import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Casper owes his sister a bicycle: the last one ended in the river. He is nineteen, polite, and funnier than he means to
 * be. Ylva, on guard on the broken bridge, does not want anybody to hear that she is pleased. Tilda is eleven, repeats what
 * the grown-ups say behind her, and ends every line with "over".
 *
 * All of these are heard while flying, so keep them short.
 */
const text = defineText({
  'bicycle.title': ['A bicycle for Ylva'],
  'bicycle.brief': [
    'Casper built it. There’s nowhere to land on Six Arch, so you don’t: left skid on the wall, and hold it there while she undoes the straps. He pays. I’ve told him what it costs, and he’s sitting down.',
    'Typed on a job slip by Dagny. Six Arch is the broken bridge where Casper’s sister keeps guard.',
  ],
  'bicycle.fact.load': ['One bicycle, blue, on your left side'],
  'bicycle.fact.risk': [
    'One skid on a wall, and nothing under the other',
    'What to look out for. The helicopter does not land, it rests one foot on a wall.',
  ],
  'bicycle.slip.fee': [
    'From the jar with his name on it. It’s a smaller jar now',
    'The first line on the pay slip. Casper’s mother had saved up for the day he came home, and paid the pilot from that jar once before.',
  ],
  'bicycle.slip.once': [
    'All in one go',
    'A line on the pay slip: extra money because the skid stayed on the wall until she was done.',
  ],

  'bicycle.goal.fetch': ['Fly to {place}. The bicycle is there', 'What to do next.'],
  'bicycle.goal.wheels': ['Casper is bringing the bicycle', 'What is going on.'],
  'bicycle.goal.straps': ['Casper straps it on', 'What is going on. The bicycle, on the helicopter.'],
  'bicycle.goal.fly': ['Take it to Ylva, on Six Arch', 'What to do next.'],
  'bicycle.goal.perch': [
    'Left skid on the wall, beside Ylva',
    'What to do next. The helicopter does not land, it rests its left foot on the wall of a bridge.',
  ],
  'bicycle.goal.hold': [
    'Hold it there. She’s undoing the straps',
    'What to do next. The helicopter rests one foot on a wall.',
  ],
  'bicycle.goal.over': ['Hold it there. She’s lifting it over', 'What to do next. The bicycle, over a wall.'],
  'bicycle.goal.home': ['Fly home to {place}', 'What to do next.'],

  'bicycle.offer.1': [
    'Sorrel wants you. It’s Casper, and he’s whispering. On a radio.',
    'Everybody in the valley can hear the radio, so whispering is no use.',
  ],
  'bicycle.offer.2': [
    'I owe my sister a bicycle, so I built one. She comes home over the rocks. You can’t get a bicycle over those.',
    'His sister guards the bridge. Her old bicycle is in the river, because of him.',
  ],
  'bicycle.offer.3': [
    'You can’t land on her bridge either. One skid on the wall, and hold still. It’s on the slip.',
    'Dagny. The pilot has to rest one foot of the helicopter on the wall.',
  ],
  'bicycle.offer.again': ['It’s still here. I’ve painted it again. I had some left.', 'The bicycle.'],
  'bicycle.offer.broken': [
    'I’ve built another. There’s more tape on this one. Whenever you like.',
    'The first bicycle was lost when the helicopter crashed.',
  ],
  'bicycle.withdrawn': [
    'Leave the bicycle for tomorrow. She should see what colour it is.',
    'Dagny. It is too late in the day to bring it.',
  ],
  'bicycle.take': [
    'It’s beside the stall. The blue one. Don’t lean on it, the paint’s from Monday.',
    'You took the job. The paint may not be dry.',
  ],
  'bicycle.here': [
    'He’s washed his hands for it! He even did the backs! Over!',
    'Tilda, about Casper, who brings the bicycle.',
  ],
  'bicycle.on': [
    'Two straps. She’ll want to undo them herself, so let her.',
    'Casper has just strapped the bicycle to the helicopter. His sister is stubborn.',
  ],
  'bicycle.up': ['A bicycle is flying! It’s going quite fast for a bicycle! Over!'],
  'bicycle.why': [
    'That road carries her, a lorry and the soup. She won’t let anybody add a helicopter.',
    'Dagny explains why you can’t land on the broken bridge.',
  ],
  'bicycle.seen': [
    'You’ve got something on your left side. …It’s got wheels.',
    'Ylva sees the helicopter come, with the bicycle strapped to it.',
  ],
  'bicycle.come': [
    'Come in beside me, outside the wall. Same way as the road. Left skid on top. I’ll talk you in.',
    'Ylva stands on the bridge behind its wall.',
  ],
  'bicycle.guide.near': ['Too close! Out, out.', 'The helicopter is about to come over the wall.'],
  'bicycle.guide.left.1': ['Left a bit. Closer to the wall.'],
  'bicycle.guide.left.2': ['Left. The wall won’t bite.'],
  'bicycle.guide.on': ['On a bit. Forward.', 'She wants the helicopter further forward.'],
  'bicycle.guide.back': ['Too far. Back a bit.'],
  'bicycle.guide.down.1': ['There. Now down. Slowly.'],
  'bicycle.guide.down.2': ['Down a touch more.'],
  'bicycle.perched': [
    'That’s it. Hold it there. Don’t look down, there’s nothing there.',
    'One foot of the helicopter is on the wall. Under the other is the river, far below.',
  ],
  'bicycle.perched.again': ['Got you. Hold it.'],
  'bicycle.strap': ['One off. …Who ties a knot like this? No, don’t tell me.', 'One of two straps.'],
  'bicycle.off.1': ['You’re off the wall! Never mind. Come round again.'],
  'bicycle.off.2': ['And up it goes. I’m not going anywhere. Try again.'],
  'bicycle.wrong': [
    'That’s the wrong skid. The bicycle’s on the river side. Turn round.',
    'The right foot of the helicopter is on the wall, not the left.',
  ],
  'bicycle.road': [
    'Up! Get off the road! There’s a crack in it I can put my arm in!',
    'You have landed on the broken bridge.',
  ],
  'bicycle.given': [
    'I’ve got it. You can have your helicopter back.',
    'She has lifted the bicycle over the wall.',
  ],
  'bicycle.bell.1': ['Was that a bell? We all heard a bell! Over!', 'She has just rung it.'],
  'bicycle.bell.2': ['Is it the right size?', 'She once said that the old one had been too small anyway.'],
  'bicycle.bell.3': [
    '…It’s blue. It’s the shop’s shutters. Yes. It’s the right size.',
    'It is painted with what was left over from the shutters of the shop at home.',
  ],
  'bicycle.paid': [
    'He counted it out himself. Twice. Then he asked if you’d like the jar.',
    'Dagny. Casper paid the pilot with money from a jar.',
  ],
  'bicycle.rides': [
    'I rode it to the end of the road and back. It’s sixty metres. I did it nine times. Go on through.',
    'Ylva. The road on her broken bridge is very short.',
  ],
  'bicycle.crash': [
    'So that’s two bicycles I owe her. Is everybody all right?',
    'After you crashed with the bicycle. The first one is in the river.',
  ],
  'bicycle.dropped': [
    'I’ll tell him it’s windy. He’ll look out of the window, and then he’ll know.',
    'You gave up on the job. It is not windy.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
