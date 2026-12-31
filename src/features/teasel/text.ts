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

  'teasel.rain': ['Leave it, it’s only water. The cloth was wet when I hung it up.'],
  'teasel.again.1': ['Mind the madder. It’s drying. Everything here is always drying.', 'A red dye.'],
  'teasel.again.2': [
    'There are eleven of us. Nine are behind the curtains. Give them time. They haven’t had a visitor since the ferry.',
  ],
  'teasel.again.3': ['If your hands turn blue, don’t worry. Mine have been since I was twelve.'],
  'teasel.again.4': [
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
