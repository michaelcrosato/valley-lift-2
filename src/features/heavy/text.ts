import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Four crates of flour for the baker in Sorrel: more than the helicopter is meant to lift. It can hover just over the grass
 * with that, but not climb, until it has some speed. Dagny is blunt and dry, and for once she talks a pilot through
 * something. Tilda is eleven, says everything Oleg means to say, and ends with "over".
 */
const text = defineText({
  'heavy.flour.title': ['Four crates of flour', 'The title of a job. The helicopter is meant to carry less.'],
  'heavy.flour.brief': [
    'Oleg wants to go to bed once without counting his sacks. Four crates, the big ones. The book for the Heron says three. The book has never been hungry.',
    'Typed on a job slip by Dagny. Oleg is the baker of Sorrel, the Heron is the helicopter, and the book is its manual.',
  ],
  'heavy.flour.risk': [
    'She won’t go straight up. Take a run at it, low over the meadow.',
    'What to look out for. She is the helicopter.',
  ],
  'heavy.goal.out': [
    'Low over the meadow. Climb when she has some speed',
    'What to do next. She is the helicopter, too heavy to climb straight up.',
  ],

  'heavy.goal.speed': [
    'Get her moving, then climb',
    'What to do next. She is the helicopter. It is too heavy to climb without speed.',
  ],

  'heavy.call.1': [
    'Oleg wants four crates of flour. The big ones. He’s standing next to me and he won’t say it himself. Over.',
    'Tilda calls from the radio in Sorrel. Oleg is the baker, and shy.',
  ],
  'heavy.call.2': ['Four. Tell him we’ll see what she lifts. Over.', 'She is the helicopter.'],
  'heavy.call.again.1': [
    'Oleg is down to the sweepings again. He says it was nice, sleeping. Four crates, please. Over.',
    'Oleg, the baker, had enough flour for a while and did not have to worry.',
  ],
  'heavy.call.again.2': [
    'It’s about the flour. Oleg’s drawn it for me. It’s four boxes and a sad man. Over.',
    'Tilda describes a drawing by the baker, who does not like to ask.',
  ],
  'heavy.take': [
    'Nearly eighteen hundred kilos. The book says she can’t. I’ve met the man who wrote the book.',
    'The manual of the helicopter. She does not think much of its author.',
  ],
  'heavy.take.again.1': ['Four again. You know how that goes. Slowly, and then not at all, and then fast.'],
  'heavy.take.again.2': ['Four crates. I’ll take your spare boots out, that’s a kilo.'],

  'heavy.loaded': [
    'She won’t go straight up with that. Turn your back to the wood, stay low over the grass, and climb when she’s fast.',
    'She is the helicopter. A wood stands beside the camp.',
  ],
  'heavy.loaded.again.1': ['All in. Down the meadow, and keep her low until she’s quick.'],
  'heavy.loaded.again.2': ['Four crates. You know the way: down the grass, and no heroics near my trees.'],
  'heavy.lifts.1': [
    'Hear that? That’s the gearbox. It’s read the book as well.',
    'The helicopter groans as it leaves the ground. The book is its manual, which says that it cannot carry so much.',
  ],
  'heavy.lifts.2': ['She’s up. That was the easy metre. Now run.', 'She is the helicopter.'],
  'heavy.up.1': ['That’s it. Low. Lower than you like.', 'The helicopter runs over the meadow.'],
  'heavy.up.2': ['Good. Now stay down there, and push.', 'The helicopter runs over the meadow.'],
  'heavy.stuck.1': [
    'That’s as high as she goes standing still. Forward. She needs the speed.',
    'She is the helicopter.',
  ],
  'heavy.stuck.2': ['You can pull all day. She won’t. Get her moving first, then ask again.'],
  'heavy.stuck.turn': [
    'That’s as high as she goes standing still. Turn her round to the meadow, and then run.',
    'She is the helicopter. Its nose points at trees.',
  ],
  'heavy.stops.1': [
    'Don’t stop up there, she can’t stand still! Nose down! Get her moving!',
    'She is the helicopter.',
  ],
  'heavy.stops.2': [
    'Keep her moving! Lean her round, don’t park her!',
    'She is the helicopter. It has to turn.',
  ],
  'heavy.trees.1': ['Not that way! Those are trees! Turn round!'],
  'heavy.trees.2': ['Trees! Stop! The meadow’s on the other side!'],
  'heavy.mast': ['Mind the camp! I sleep there!', 'The helicopter flies very low towards tents and a mast.'],
  'heavy.flies.1': ['There she goes. …You can breathe now. I’m going to.', 'She is the helicopter.'],
  'heavy.flies.2': ['There. She flies better than she floats.', 'She is the helicopter.'],
  'heavy.flies.3': [
    'And up. I’ll get my hat out of the soup.',
    'The wind of the rotor has gone over the camp.',
  ],
  'heavy.slow.1': [
    'Start slowing down early. She stops late with that in her, and then she drops.',
    'She is the helicopter.',
  ],
  'heavy.slow.2': ['Long and flat, all the way in. Don’t stop up high, she won’t stay there.'],
  'heavy.slow.still': [
    'Slower! That’s all flour in there, it won’t help you stop! Nose up!',
    'The helicopter comes in much too fast. The nose of the helicopter.',
  ],
  'heavy.sinks': ['Slower on the way down! She won’t stop when you ask her!', 'She is the helicopter.'],
  'heavy.down': [
    'Nearly eighteen hundred kilos, and you put them down like an egg. I’m writing that in the book.',
    'About a landing. The book is the manual of the helicopter, which says that it cannot carry so much.',
  ],
  'heavy.down.hard': ['That was four crates and a helicopter. I felt it here.', 'About a hard landing.'],

  'heavy.thanks': [
    'Oleg’s counted it twice, and now he’s sitting on it. He says he’s only resting. Over.',
    'The baker is moved by so much flour.',
  ],
  'heavy.thanks.again.1': [
    'He’s counted it. It’s all there. He’s counting it again. Over.',
    'The baker and his flour.',
  ],
  'heavy.thanks.again.2': [
    'Oleg says thank you. Out loud! We all heard it! Over!',
    'Oleg, the baker, hardly ever speaks.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
