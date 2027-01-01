import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Lamp oil for the streets of Sorrel, a town that has been dark for four years. Casper, nineteen, thin and polite, is funnier
 * than he means to be. He has not been home for long. Dagny is blunt and dry, and hangs the drums into the hook of a
 * helicopter that hovers right over her head. Tilda is eleven, repeats what grown-ups say, and ends with "over".
 */
const text = defineText({
  'oil.title': ['Light for Sorrel', 'The title of a job: lamp oil for the street lamps of a town.'],
  'oil.brief': [
    'Casper Teske wants to light the street lamps. Nobody has for four years. Open Hands have found him four drums of lamp oil, and I am not having those in the cabin.',
    'Typed on a job slip by Dagny. Open Hands is an aid group. The drums travel in a net under the helicopter.',
  ],
  'oil.terms': [
    '{each, number} a drum that gets there with oil in it, and {middle, number} more for the middle of the tablecloth',
    'What is paid. A tablecloth on the ground marks where the drums are to come down.',
  ],
  'oil.fact.load': [
    'Four drums of lamp oil in a net, {kg, number} kilos',
    'What the job is about. It hangs on a line under the helicopter.',
  ],
  'oil.fact.risk': [
    'Put it down gently. What runs out on the way lights nothing.',
    'What to look out for: the drums leak when they come down hard.',
  ],
  'oil.square': [
    'The square in Sorrel',
    'Where the oil goes: a small square between the houses, beside the well.',
  ],
  'oil.net': ['The net', 'Something to hover over: a net with four drums on the grass.'],

  'oil.goal.hover': [
    'Hover low over {who}. The net gets hooked on from below',
    'What to do next. Somebody stands there with the ring of the net on a pole.',
  ],
  'oil.goal.back': ['Fly back to {place}', 'What to do next. The net with the drums is somewhere else.'],
  'oil.goal.fly': [
    'Set the net down on the tablecloth',
    'What to do next. A red checked tablecloth lies on the square.',
  ],
  'oil.goal.let': ['Let go of the line', 'What to do next, once the net stands on the ground.'],
  'oil.goal.watch': [
    'Land in {place} while they put the drums away, or fly home',
    'What to do next. Either is fine.',
  ],
  'oil.goal.home': ['Fly home to {place}', 'What to do next.'],

  'oil.slip.drums': [
    '{n, plural, one {# drum} other {# drums}} with oil in {n, plural, one {it} other {them}}, {each, number} each',
    'A line on a pay slip.',
  ],
  'oil.slip.middle': [
    'The middle of the tablecloth',
    'A line on a pay slip: for setting the net down exactly there.',
  ],

  'oil.call.1': [
    'Sorrel to Larkspur. Casper here. Would you have any lamp oil? It’s for the street. Over.',
    'Casper calls from the radio in Sorrel.',
  ],
  'oil.call.2': ['For the street.', 'Dagny, who thinks she has misheard.'],
  'oil.call.3': ['It used to have lights. Over.', 'Casper. The street.'],
  'oil.call.4': ['I’ve got four drums, and somebody who owes me a favour. Over.', 'Dagny.'],
  'oil.call.again.1': [
    'Casper here. That was the last of the oil. The street had got used to it. So had we. Over.',
    'The street lamps have used it up.',
  ],
  'oil.call.again.2': [
    'We’re out of lamp oil. Tilda has offered to stand on the corner and glow. Over.',
    'Casper. Tilda is eleven, and means it.',
  ],

  'oil.take.1': [
    'Not in my helicopter. The last one who carried lamp oil inside smelled of it until he married.',
    'Dagny, about a pilot.',
  ],
  'oil.take.2': [
    'It’s in the net, on the grass in front of you. Hover right over me, and I’ll hook you on.',
    'Dagny will stand there with a pole.',
  ],
  'oil.take.again.1': ['Same net, same grass. I’ll be the one standing under you.'],
  'oil.take.again.2': ['Four more drums. Low and still, please. I’ve just combed my hair.'],
  'oil.nag': [
    'It won’t come to you. Engine on, up, and over to me.',
    'The pilot stays on the ground. It is the net that has to be fetched.',
  ],
  'oil.up': ['That’s it. Now over to me, and low.', 'The helicopter has just left the ground.'],

  'oil.lower.1': ['Lower. I’m not getting any taller.', 'She stands under the helicopter with a pole.'],
  'oil.lower.2': ['Down a bit. A bit more than that.', 'She stands under the helicopter with a pole.'],
  'oil.lower.3': ['Lower. I’ve run out of pole.', 'She stands under the helicopter with a pole.'],
  'oil.higher.1': ['Up! That’s my head!', 'The helicopter comes too low over her.'],
  'oil.higher.2': ['Up, up! I’m still using that neck.', 'The helicopter comes too low over her.'],
  'oil.still.1': ['Hold her still. I’ve only got two hands, and I like both.', 'She is the helicopter.'],
  'oil.still.2': ['Still. We’re not dancing.', 'The helicopter moves about over her head.'],
  'oil.ahead.1': ['Forward. About one Dagny.', 'As far as she is tall.'],
  'oil.ahead.2': ['Forward a bit.', 'Which way the helicopter should go.'],
  'oil.back.1': ['Back a bit. I’m behind you.', 'Which way the helicopter should go.'],
  'oil.back.2': ['Back. Slowly.', 'Which way the helicopter should go.'],
  'oil.left.1': ['Left a bit.', 'Which way the helicopter should go.'],
  'oil.left.2': ['To your left. I’m the one with the pole.', 'Which way the helicopter should go.'],
  'oil.right.1': ['Right a bit.', 'Which way the helicopter should go.'],
  'oil.right.2': ['To your right. That’s it. More.', 'Which way the helicopter should go.'],
  'oil.kneel': [
    'All right. Put her down next to it, and I’ll crawl under. I’ve done worse.',
    'The pilot cannot hold still over her. She is the helicopter.',
  ],
  'oil.hooked.1': [
    'It’s on. Straight up, slowly, until it hangs.',
    'The net hangs in the hook of the helicopter.',
  ],
  'oil.hooked.2': ['Hooked. Give me time to run.', 'She still stands under the helicopter.'],
  'oil.hooked.3': [
    'On. Take it up gently. That’s somebody’s evening.',
    'The oil in the net is for street lamps.',
  ],
  'oil.lifted': [
    'Seven hundred kilos, and it swings. Fly as if somebody were asleep in it.',
    'About the net under the helicopter.',
  ],

  'oil.near': [
    'Hedda has put out her tablecloth, by the well. It’s for the middle of it. And she wants it back. Over.',
    'Tilda. The net with the drums should come down on it. Hedda is Casper’s mother.',
  ],
  'oil.near.again.1': [
    'The tablecloth’s out. Hedda has washed it. She says I needn’t say that. Over.',
    'Tilda. It got oil on it last time.',
  ],
  'oil.near.again.2': [
    'Everybody’s standing where Oleg said. He drew a line. The cat’s on the wrong side. Over.',
    'Tilda. They keep away from where the net comes down.',
  ],
  'oil.set': [
    'Right in the middle! Hedda says you can come to dinner. Not in that. Over.',
    'Tilda. The net stands on the tablecloth. “That” is the helicopter.',
  ],
  'oil.set.again': [
    'In the middle again! Hedda has stopped looking away. Over.',
    'Tilda. The net stands on the tablecloth.',
  ],
  'oil.set.off.1': [
    'That’s nearly on it. Oleg says nearly is fine for drums. Over.',
    'Tilda. The net stands beside the tablecloth.',
  ],
  'oil.set.off.2': [
    'You missed the tablecloth. Hedda’s pleased, I think. Over.',
    'Tilda. The net stands beside the tablecloth, which stays clean.',
  ],
  'oil.set.far': ['That’s a long way from the tablecloth. Over.', 'Tilda. The net stands somewhere else.'],
  'oil.set.leaks': [
    'One of them’s leaking. Corporal has walked through it, and now she isn’t speaking to me. Over.',
    'Casper. Corporal is his cat.',
  ],
  'oil.rolls': [
    'They’re rolling them to our wall. I’m not allowed. Oleg says it’s because of my toes. Over.',
    'Tilda watches grown-ups roll drums over the cobbles.',
  ],
  'oil.thanks': [
    'Thank you. I’ll start outside our house, and see how far I get. Over.',
    'Casper is going to light the street lamps.',
  ],
  'oil.lost': [
    'That was four drums. Somewhere out there is a very shiny patch of grass.',
    'The net with the oil has been lost on the way.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
