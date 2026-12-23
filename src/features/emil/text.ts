import { defineText, type TextOf } from '#text/messages.ts';

/**
 * The first job. Emil Wick is a clock mender of sixty: polite, precise, and afraid of flying, which he hides by talking.
 * Dagny is short and dry, as ever. Ylva, on the bridge, is twenty and trying to sound older. Tilda is eleven.
 *
 * All of these are heard while flying, so keep them short.
 */
const text = defineText({
  'emil.name': ['Emil Wick', 'He mends clocks.'],
  'emil.role': ['Clock mender', 'Small line under his name when he speaks.'],

  'emil.radio.title': ['A radio for Sorrel', 'Sorrel is a town.'],
  'emil.radio.brief': [
    'Nobody has heard from Sorrel since the bridge went. Emil walked four days to ask for a radio. Fly it there, and him with it.',
    'Typed on a job slip by Dagny.',
  ],
  'emil.radio.rider': ['Emil Wick, with the radio on his knees', 'Who comes along on this job.'],
  'emil.radio.risk': [
    'The Front holds the gorge. They ask what you carry.',
    'The Front is the Free Valley Front, the rebels.',
  ],
  'emil.radio.fee': [
    'The sock',
    'A line on the pay slip. He pays with his savings, which he keeps in a sock.',
  ],
  'emil.radio.buttons': ['Buttons', 'Taken off the pay: some of what is in the sock is not money.'],

  'emil.intro.1': [
    'Larkspur Ops to the only helicopter I’ve got. If you can hear me, that’s one thing working.',
    'The first words in the game.',
  ],
  'emil.intro.2': [
    'The man by your tent is Emil. He walked here from Sorrel. Four days, with his savings in a sock.',
  ],
  'emil.offer': [
    'He wants a radio for the town. I’ve built him one. Fly it there, and him with it, and the sock is yours.',
  ],
  'emil.offer.again': [
    'He still wants to go. I asked him twice.',
    'After you crashed, or gave up on the job.',
  ],
  'emil.take': ['Good. I’ve been loading since you looked at it.', 'You took the job.'],
  'emil.loaded': [
    '{kg, number} kilos, and seventy of them are nervous. Pull gently and give her room.',
    'Seventy kilos is Emil. She/her is the helicopter.',
  ],
  'emil.up': ['Follow the river. It goes to Sorrel and it doesn’t ask questions. Stay low.'],
  'emil.crash.1': [
    'Larkspur to pilot. You had Emil in there. One of you had better answer me.',
    'After a crash with him aboard.',
  ],
  'emil.crash.2': [
    'We’re here. Both of us. I said this was fine. I take that back.',
    'He said it when they took off.',
  ],
  'emil.fear': [
    'Oh. Oh, that’s… no, it’s fine. I mend clocks. This is fine.',
    'His first time off the ground.',
  ],

  'emil.hail': ['Helicopter, this is Six Arch. Nobody told us about you. What are you carrying?'],
  'emil.hail.truth': ['A radio', 'What you can answer. All of the truth.'],
  'emil.hail.half': ['Batteries', 'What you can answer. Only half of the truth.'],
  'emil.answer.truth.1': ['A radio. For Sorrel? My mother’s in Sorrel. Go on. Go on!'],
  'emil.answer.truth.2': ['That’s Hedda’s girl. I mended her alarm clock. She never forgave me.'],
  'emil.answer.half.1': ['Batteries. That’s a lot of torches. Go on, then.'],
  'emil.answer.half.2': ['That’s Hedda’s girl. You could have told her.'],
  'emil.answer.silence.1': ['I can see you. You’re the only helicopter in the valley. Fine. Go on.'],
  'emil.answer.silence.2': ['You might have said something. She has a rifle.'],
  'emil.bridge': ['I slept under that arch. The second one. It drips.', 'On his walk here.'],
  'emil.near.1': ['There! That’s my roof! And those are our good sheets.', 'Bed sheets, laid out as a sign.'],
  'emil.near.2': ['That’s your pad, then. The smoke shows the wind. Come in against it.'],
  'emil.down': ['We’re down. We are down, aren’t we?'],
  'emil.out': ['It only wants a mast and a prayer. Listen for us!', 'It is the radio.'],
  'emil.out.broken': ['It rattles now. Never mind. I mend things that rattle.', 'It is the radio.'],
  'emil.paid': ['{total, number} in the sock. The rest was buttons. Come home.'],

  'emil.net.1': [
    'Hello? Hello. This is Sorrel. Is this on?',
    'Tilda, a child, on a radio for the first time.',
  ],
  'emil.net.2': ['Larkspur. It’s on. Say “over” when you’ve finished talking. Over.'],
  'emil.net.3': ['Over!'],
  'emil.net.4': ['That’s Tilda. I told her not to touch it.'],
  'emil.net.5': ['Too late. She’s your operator now.'],
  'emil.torches': [
    'So that’s what the batteries were for. You could have said.',
    'Ylva. You had told her it was only batteries.',
  ],
  'emil.home': ['That’s one town talking. There used to be nine. Shut her down, I’ll put the kettle on.'],

  'emil.deed.truth': ['Said it was a radio when we asked', 'What the rebels remember about you.'],
  'emil.deed.half': ['Said it was only batteries', 'What the rebels remember about you.'],
  'emil.deed.silence': ['Flew through the gorge without a word', 'What the rebels remember about you.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
