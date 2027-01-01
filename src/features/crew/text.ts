import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Casper as your lookout. He guarded a granary for two years, and nothing ever came. Now he sits in the open door of the
 * helicopter with his boots outside, looks down, and is good at it. He is nineteen, polite, and funnier than he means to be.
 *
 * The words that start with crew.call are said while you land, into an intercom, by somebody with no time. Keep them as
 * short as they are. In a language where a number is long, leave out everything else.
 */
const text = defineText({
  'crew.offer': [
    'I sat in a granary door for two years and looked down. I never missed a thing. You’ve got a door. Thirty a job?',
    'Casper asks for work. Thirty credits for each job.',
  ],
  'crew.offer.yes': ['Get in', 'What you can answer.'],
  'crew.offer.no': ['I fly alone', 'What you can answer.'],
  'crew.offer.again': [
    'Your door’s still empty, I see. I’m still good at looking down. Thirty a job.',
    'He asks again, days later.',
  ],
  'crew.offer.again.yes': ['Get in', 'What you can answer.'],
  'crew.offer.again.no': ['I fly alone', 'What you can answer.'],
  'crew.taken.1': [
    'I’ll get my coat. …The other coat.',
    'His first coat was that of a government soldier, and people shoot at it.',
  ],
  'crew.taken.2': ['Hedda says if he falls out she’ll kill him. Over.', 'Tilda, for his mother.'],
  'crew.turned': ['That’s all right. I’m good at waiting. I’ve got papers for it.'],
  'crew.silence': ['I’ll take that as thinking about it.', 'You did not answer.'],

  'crew.boards': [
    'Where do I put my feet? …Outside. Right. Obviously.',
    'He sits down in the open door for the first time.',
  ],
  'crew.back': ['There you are. I counted eleven clouds.', 'You had left without him.'],
  'crew.lifts': [
    'When you come down I’ll tell you what’s under us. In metres. I measured the granary. I had time.',
  ],
  'crew.lands': ['That was ten, five, three, and then the ground. I’ve never been so busy.'],
  'crew.middle.1': ['That’s the middle. I didn’t think we’d ever see the middle.', 'Of the landing pad.'],
  'crew.middle.2': ['If there were a chalk mark, we’d be standing on it.'],
  'crew.middle.3': ['You could leave it like that. I would.'],
  'crew.hard.1': [
    'I said one. You went straight to none.',
    'Metres above the ground. It was a hard landing.',
  ],
  'crew.hard.2': ['The ground’s fine. I checked.', 'After a hard landing.'],
  'crew.crash': ['I hadn’t got to one yet.', 'After a crash. He counts the metres to the ground.'],

  'crew.bridge.1': ['Is that my brother, hanging out of that thing?', 'Ylva, on guard at the bridge.'],
  'crew.bridge.2': ['Hello.'],
  'crew.bridge.3': ['…Hold on to something.'],
  'crew.tilda': ['Casper’s got his feet outside! Can I have a go? …Hedda says no. Over.'],
  'crew.dagny': [
    'So that’s where my biscuits are going again. The tent’s still up. I’m not folding the blankets.',
    'Dagny, to Casper. He hid in her tent once, ate her biscuits and folded the blankets.',
  ],
  'crew.paid': ['Thirty. The Authority owes me for two years. You were faster.', 'His first wage.'],

  'crew.oil.1': [
    'Our street was dark again last night. Would anybody have lamp oil? Over.',
    'Casper, over the radio of the helicopter or of the camp. He lives in Sorrel and is not there.',
  ],
  'crew.oil.2': ['You’re ten steps away from me. You could ask without the radio.', 'Dagny, to Casper.'],
  'crew.oil.3': ['I wanted it to sound official. Over.'],
  'crew.oil.4': ['I’ve got four drums, and somebody who owes me a favour.', 'Dagny.'],
  'crew.oil.again': [
    'We’re out of lamp oil at home. Tilda has offered to stand on the corner and glow.',
    'Casper. Tilda is eleven, and means it.',
  ],
  'crew.oil.leaks': [
    'One’s leaking. My mother’s looking up at me. I only do the metres.',
    'Casper sits in the open door. One of the drums has come down too hard.',
  ],
  'crew.oil.thanks': [
    'Thank you. That’s our street. I’ll know it from up here now.',
    'Lamp oil for the street lamps.',
  ],

  'crew.lamps': [
    'That’s her. For two years it was one window. …Now it’s the whole street.',
    'His mother had a light in her window for him every night. Tonight she has lit the street lamps.',
  ],
  'crew.round.1': [
    'Two minutes. I can’t leave half a street dark.',
    'You have started the engine, and he is lighting the street lamps of Sorrel.',
  ],
  'crew.round.2': [
    'Let me finish these. My mother would do the rest in her slippers.',
    'You have started the engine, and he is lighting the street lamps of Sorrel.',
  ],

  'crew.left.1': ['…I’ll wait, then.', 'You have taken off without him.'],
  'crew.left.2': ['No, no. You go. I’ll watch the ground from here.', 'You have taken off without him.'],
  'crew.heavy': ['I’m sixty-one kilos, and you’re full. I’ll wait here. I’m trained.'],
  'crew.stays': ['Stay here. I can do that. I’ve got a reference.'],
  'crew.comes': ['Coming. I’ll just finish this cloud.', 'He has been counting them.'],

  'crew.chat.cat': [
    'Corporal’s at home, asleep in the flour. Officially she’s a grey cat now.',
    'Corporal is his cat.',
  ],
  'crew.chat.reports': [
    'I sent a report every month. ‘Nothing to report.’ I tried to put it a bit differently each time.',
    'About the granary.',
  ],
  'crew.chat.shadow': ['Our shadow’s got a leg hanging out. …That’s me. I’m in the shadow.'],
  'crew.chat.boot': [
    'There’s rain in my right boot. Only the right. I’ve worked out why.',
    'He sits sideways in the left door, so his right leg is the one in front.',
  ],
  'crew.chat.dark': ['It’s dark down there. I’ll count anyway.'],
  'crew.chat.pigeons': ['In two years I had nine visitors. All pigeons. I wrote them down as well.'],

  'crew.call.height': [
    '{n, number}',
    'Metres from the skids, or from what hangs on the hook, to the ground.',
  ],
  'crew.number': [
    '{n, plural, =1 {one} =2 {two} =3 {three} =4 {four} =5 {five} =6 {six} =8 {eight} =10 {ten} =15 {fifteen} =20 {twenty} other {many}}',
    'The same numbers as they are spoken. Nobody reads this, but it decides how long the word sounds.',
  ],
  'crew.call.drift': [
    '{way, select, left {Left} right {Right} front {Forward} other {Back}} {n, number}',
    'So many metres that way. He is telling you where to go.',
  ],
  'crew.call.bit': [
    '{way, select, left {Left} right {Right} front {Forward} other {Back}} a bit',
    'Less than a metre that way.',
  ],
  'crew.call.hold': ['Hold that', 'You are right above it.'],
  'crew.call.higher': ['Up a bit'],
  'crew.call.lower': ['Down a bit'],
  'crew.call.slower': ['Slower'],
  'crew.call.swings': ['It swings. Wait', 'What hangs on the hook.'],
  'crew.call.wires': [
    'Wires {way, select, left {left} right {right} front {ahead} other {behind}}',
    'Power lines or telephone wires, and where they are.',
  ],
  'crew.call.blades': [
    'Blades! {way, select, left {Left} right {Right} front {Front} other {Behind}}',
    'The rotor is about to touch something on that side.',
  ],
  'crew.call.tail': ['Tail!', 'The tail rotor is about to touch something.'],
  'crew.call.slope': [
    'It slopes {way, select, left {left} right {right} front {ahead} other {back}}',
    'The ground falls away on that side.',
  ],
  'crew.call.down': ['Down', 'The skids are on the ground.'],
  'crew.call.ow': ['Ow', 'The skids are on the ground, and it hurt.'],
  'crew.call.up': ['It’s up', 'The load has left the ground.'],
  'crew.call.stands': ['It’s down. Let go', 'The load stands on the ground, and you may open the hook.'],

  'crew.ledger': ['Casper Teske, lookout', 'A line in the books: his wage.'],
  'crew.stay': ['Have Casper stay on the ground', 'In the pause menu.'],
  'crew.come': ['Have Casper come along', 'In the pause menu.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
