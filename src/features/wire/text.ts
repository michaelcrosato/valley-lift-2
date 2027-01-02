import { defineText, type TextOf } from '#text/messages.ts';

/**
 * A drum of telegraph wire goes across the gap in Six Arch, the broken bridge. Emil mends clocks: polite, precise, and he
 * talks when he is afraid. Ylva guards the bridge for the rebels: short and wry. Dagny runs the radio: blunt and dry. The
 * drum has been her table for two years. Everybody in the valley hears what is said on the radio, and that is why they
 * want the wire.
 */
const text = defineText({
  'wire.drum': ['The drum', 'A drum of telegraph wire, on the ground. The helicopter has to land beside it.'],

  'wire.gap.title': ['A wire for Six Arch', 'Six Arch is a broken bridge.'],
  'wire.gap.brief': [
    'The telegraph stops at the gap in Six Arch. Emil can climb a pole, but not sixty metres of air. Take him and the drum to the far side. He ties one end there, and you fly the rest across to Ylva. On a wire nobody else is listening.',
    'Typed on a job slip by Dagny. The drum of wire hangs on a rope under the helicopter. Ylva guards the near end of the bridge.',
  ],
  'wire.fact.drum': ['Drum of telegraph wire, {kg, number} kg, on a rope under you'],
  'wire.fact.emil': ['Emil, with two pairs of pliers'],
  'wire.fact.risk': ['It swings. Do less.', 'What to look out for. The load hangs on a rope.'],

  'wire.slip.fee': ['From the till of the telegraph office', 'The first line on the pay slip.'],
  'wire.slip.care': ['Drum still round', 'A line on the pay slip: extra money because nothing broke.'],
  'wire.slip.table': [
    'For the loss of a table',
    'A line on the pay slip. The drum of wire had been used as a table.',
  ],

  'wire.goal.back': ['Fly back to {place}. The drum is there.', 'What to do next.'],
  'wire.goal.emil': ['Fly back to {place}. Emil is still there.', 'What to do next.'],
  'wire.goal.hop': [
    'Land beside the drum',
    'What to do next. The rope on it is too short to reach from here.',
  ],
  'wire.goal.hooks': ['{who} hooks the drum on', 'What is going on. who is the name of a person.'],
  'wire.goal.board': ['{who} is getting in', 'What is going on. who is the name of a person.'],
  'wire.goal.far': ['Set the drum down on the far side of the gap', 'What to do next. The gap in a bridge.'],
  'wire.goal.let': ['Let go of the drum', 'What to do next. It hangs on a hook, and stands on the ground.'],
  'wire.goal.land': ['Land beside the drum', 'What to do next, on a bridge.'],
  'wire.goal.short': [
    '{m, plural, one {A metre} other {# metres}} closer to the drum',
    'What to do next. The helicopter has landed, but the rope on the drum does not reach it.',
  ],
  'wire.goal.tie': ['Emil ties his end', 'What is going on. He makes the wire fast on the bridge.'],
  'wire.goal.cross': ['Take the wire across to Ylva', 'What to do next.'],
  'wire.goal.fast': ['Ylva ties the other end. Fly home to {place}', 'What to do next.'],
  'wire.goal.home': ['Fly home to {place}', 'What to do next.'],

  'wire.deed.on': ['Let the Front listen in on Sorrel’s wire', 'What people remember about you.'],
  'wire.deed.off': ['Would not let the Front listen in on a wire', 'What people remember about you.'],
  'wire.deed.cut': ['Flew into the wire over Six Arch', 'What people remember about you.'],

  'wire.offer.1': [
    'Emil is here. He walked. He’s looking at my table as if it owed him money.',
    'Emil mends clocks in Sorrel, the town up the valley.',
  ],
  'wire.offer.2': [
    'It is two kilometres of telegraph wire. Good copper. She puts soup on it.',
    'About a big wooden drum of wire that Dagny uses as a table.',
  ],
  'wire.offer.3': ['It’s a table. Fine. It was a table. Read the slip.'],
  'wire.offer.again': [
    'Emil is still here, and so is the wire. Neither of them can cross that gap alone.',
    'The gap is in a broken bridge.',
  ],
  'wire.withdrawn': [
    'Too late for that wire today. You’d be tying knots in the dark. Tomorrow.',
    'The job is no longer on offer.',
  ],
  'wire.take': [
    'It weighs three hundred and twenty kilos. So you’re coming to it, it’s not coming to you. Hop over.',
    'The drum stands at the edge of the landing pad. The helicopter has to land closer to it.',
  ],
  'wire.take.again': ['Same as before. Hop over beside the drum, and I’ll hook it on.'],
  'wire.hop': [
    'Left a bit, beside the drum. The rope’s six metres long, and I’m not.',
    'The rope does not reach the helicopter, and she cannot reach that far either.',
  ],
  'wire.short.camp': [
    '{m, plural, one {A metre} other {# metres}} short. I’ve pulled. It doesn’t stretch.',
    'The rope does not reach the helicopter.',
  ],
  'wire.board': ['I have brought my pliers. And my other pliers.', 'He has just got into the helicopter.'],
  'wire.on': [
    'It’s on. Straight up until it’s off the ground. After that, be boring.',
    'The drum hangs on the hook. To be boring is to fly gently.',
  ],
  'wire.up': ['There goes my table.', 'The drum has just left the ground.'],
  'wire.why': [
    'On the radio the whole valley hears me ask what flour costs. On a wire there is only the other end.',
    'Why he wants the telegraph back.',
  ],
  'wire.rags': [
    'I have wound my handkerchiefs into it. One every twelve metres, so that you see it. I was saving them for a cold.',
    'Red handkerchiefs are tied to the wire on the drum. They come out with it.',
  ],
  'wire.quick': [
    'It is flying behind us. I would like it better underneath.',
    'About the drum on its rope. The helicopter is fast.',
  ],
  'wire.near.1': ['Six Arch here. What’s that under you?', 'Ylva, on guard on the bridge.'],
  'wire.near.2': ['Dagny says it is a table.', 'Emil answers her truthfully. It is a drum of wire.'],
  'wire.far': [
    'The far side, please. The one with nobody on it.',
    'He says where to put down the drum: beyond the gap in the bridge.',
  ],
  'wire.wrong': [
    'Not here. He gets out on the other side. The one without the soup.',
    'She cooks soup at her end of the bridge.',
  ],
  'wire.set': [
    'It stands. Let go of it, and then put us down beside it. Beside, please. Not on.',
    'The drum is on the bridge now.',
  ],
  'wire.short': [
    '{m, plural, one {One metre} other {# metres}} too far. The rope will not reach. I measured it with my eyes shut.',
    'He keeps his eyes shut when the helicopter lands.',
  ],
  'wire.out': [
    'Nobody has stood here for four years. It wants sweeping.',
    'He has got out on the far end of the broken bridge.',
  ],
  'wire.tying': [
    'I only need both hands, and for nobody to talk to me. I am talking. I do notice that.',
    'He talks when he is nervous. He is tying the wire to the bridge.',
  ],
  'wire.tied': ['There. That end will hold for longer than the bridge did.'],
  'wire.go': [
    'It is on. Go slowly. I will hold this end and worry.',
    'The drum hangs under the helicopter again. He stays behind.',
  ],
  'wire.sings': [
    'I can hear it all the way here. It sings when you pull. Please do not make it sing.',
    'The wire runs off the drum as the helicopter flies away from him.',
  ],
  'wire.long': [
    'That is {m, number} metres of it, and the gap is sixty-seven. Where are you taking it?',
    'Far too much wire has run off the drum.',
  ],
  'wire.off': [
    'I had to let go. It was that, or come with you. Bring the drum back, and we start again.',
    'The helicopter flew too far away with the wire.',
  ],
  'wire.torn': [
    'You went up, and it went with you. Put the drum back down, and I will ask it again.',
    'The helicopter pulled the wire out of his hand.',
  ],
  'wire.here': [
    'Put it down there. Not there. That’s the soup.',
    'She shows the pilot where to set the drum down.',
  ],
  'wire.down': [
    'It’s down. Now let go and take that wind somewhere else. I’ve only got the one hat.',
    'The drum stands on her side of the bridge. The wind is what the rotor makes.',
  ],
  'wire.crossed': ['It is across. I can see her tying it. She does it wrong, but it will hold.'],
  'wire.clip': [
    'It’s up. I’ve been given a little clip to put on it, so we can listen in. I might’ve dropped it. Have I?',
    'The rebels want to overhear the telegraph. Ylva asks the pilot what to do, on a radio that everybody hears.',
  ],
  'wire.clip.off': ['You dropped it.', 'An answer. The rebels will not be able to listen in.'],
  'wire.clip.on': ['Put it on.', 'An answer. The rebels will be able to listen in.'],
  'wire.answer.off.1': ['In the river. Terrible wind up here.', 'She has thrown the clip away.'],
  'wire.answer.off.2': [
    'There is no wind at all. Oh. I see.',
    'Emil, precise as ever, needs a moment to understand that she is lying.',
  ],
  'wire.answer.on.1': ['On it goes. Hello, Sorrel. Say something interesting.'],
  'wire.answer.on.2': ['Something interesting. Over.', 'Tilda, eleven, takes everything literally.'],
  'wire.answer.none': [
    'Nobody’s saying anything. Then I’ve dropped it. My hands were cold.',
    'The pilot did not answer. She has thrown the clip into the river.',
  ],
  'wire.paid': [
    '{total, number}, from the till of Sorrel’s telegraph office. The stamps are of a man nobody’s heard of since.',
    'Money. The office was shut four years ago, when the war began. The man on the stamps ruled the country.',
  ],
  'wire.table': [
    'New table. Two crates. The soup slides south.',
    'The drum of wire was her table. Now its top lies on two crates, and it is not level.',
  ],
  'wire.lost.1': [
    'That was the table. There’s also the bench.',
    'A drum of wire is lost. She has another one, which she uses as a bench.',
  ],
  'wire.lost.2': [
    'That was the bench. I’m on the floor now, and the floor’s one more drum. It’s the last.',
    'The second drum of wire is lost.',
  ],
  'wire.lost.3': [
    'I’ve found another one. Don’t ask what was standing on it.',
    'Yet another drum of wire is lost.',
  ],
  'wire.cut.1': [
    'That was the wire. The one you brought.',
    'The helicopter has flown into the new telegraph wire over the gap in the bridge. Ylva saw it.',
  ],
  'wire.cut.2': [
    'It has stopped singing. I will bring the pliers. Both pairs.',
    'Emil can hear the wire hum. He owns two pairs of pliers.',
  ],
  'wire.cut.again': [
    'Again. I’ve started to hang washing on it, you know.',
    'The helicopter has flown into the wire over the gap once more.',
  ],
  'wire.mended': [
    'It’s up again. I shot a thread across with a bow. Don’t tell Emil how many arrows are in the river.',
    'Ylva and Emil have put the wire over the gap back after the helicopter tore it.',
  ],
  'wire.lost.hers': [
    'A drum of wire that isn’t tied to anything. I’ll have it as a table.',
    'The pilot has put it down on her side of the gap too early.',
  ],
  'wire.dropped': [
    'He’s on the wrong side of that bridge again. He says he knows the way.',
    'The pilot gave up on the job and left Emil behind. He once walked for four days.',
  ],
  'wire.crash.1': ['Larkspur to whatever’s left. Say something.'],
  'wire.crash.2': ['The pliers are fine. Both of them.', 'Emil, after the crash.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
