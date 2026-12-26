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
  'lineside.evening.2': ['I have a can of beans and no can opener. I have asked the can.'],
  'lineside.evening.3': [
    'The wire hums in the evening. It is a quarter-tone too low. I will see to it tomorrow.',
    'The wind makes the telegraph wire hum. He has the ears of a man who mends clocks.',
  ],
  'lineside.evening.4': [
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
  'lineside.calls': [
    'He rings me from every pole to ask whether it works. It works. It worked the first nine times.',
    'Ylva, at the other end of the telegraph wire that he mends.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
