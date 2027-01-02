import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'narrows.bridge': ['Six Arch', 'A stone viaduct across the gorge. It had six arches and has four left.'],
  'narrows.ylva.name': ['Six Arch', 'Her call sign: the bridge she holds. Her name is Ylva.'],
  'narrows.ylva.role': ['Free Valley Front', 'The rebels.'],

  'narrows.sign': [
    'It’s called Six Arch. It’s got four. Nobody’s had the heart to change the sign.',
    'Dagny, about the broken bridge.',
  ],
  'narrows.wind': [
    'The wind only knows one way through that gorge. Going out it’s free. Coming home you pay it back.',
    'Dagny. In the gorge the wind pushes you from behind on the way out and blows against you on the way home.',
  ],
  'narrows.mother.1': ['Sorrel, this is Six Arch. Tell Hedda Teske her daughter’s eating properly.'],
  'narrows.mother.2': ['She says put a hat on. Over!', 'Tilda, eleven, passing on what Hedda shouted.'],
  'narrows.hat': ['I put the hat on. Tell Sorrel I put the hat on.', 'Her mother told her to.'],
  'narrows.hello.1': ['Six Arch to the helicopter. We know you. Go on through.'],
  'narrows.hello.2': ['You again. Mind the wind in the gap.'],
  'narrows.hello.3': ['Go on through. And slow down, you’re blowing the soup about.'],
  'narrows.hello.4': ['Go on through. Nothing’s happened since last time. Up here that’s good news.'],
  'narrows.hello.5': [
    'I hear you two minutes before I see you. I’ve counted. There isn’t much else to count.',
    'She stands guard on the bridge all day.',
  ],
  'narrows.hello.6': [
    'There you are. I’d just sat down.',
    'She stands guard, and gets up when the helicopter comes.',
  ],
  'narrows.hello.7': ['Six Arch. Halt, who goes there, and so on. Go on through.'],
  'narrows.hello.8': ['That’s the whole queue, then. Go on through.', 'Nobody else comes by.'],
  'narrows.hello.9': ['Six Arch. Nothing to report. That was you, and I’ve reported it.'],

  'narrows.hello.fog.1': [
    'The gorge is full of fog, right up to my boots. Go over me today, not under.',
    'She stands guard on the bridge.',
  ],
  'narrows.hello.fog.2': [
    'Six Arch to whatever that is. I can’t see you, so don’t you go looking for me. Stay high.',
    'In thick fog. She stands guard on the bridge.',
  ],
  'narrows.hello.fog.3': [
    'Fog. I’ve been guarding my own feet since breakfast. Go over the top.',
    'She stands guard on the bridge.',
  ],
  'narrows.hello.fog.4': [
    'There’s a bridge under you somewhere. I’m on it. Please keep it that way.',
    'In thick fog. She stands guard on the bridge, and does not want the helicopter to hit it.',
  ],

  'narrows.hello.rain.1': [
    'It’s raining into the soup. Go on through before there’s any more of it.',
    'More of the soup, that is. She stands guard on the bridge.',
  ],
  'narrows.hello.rain.2': [
    'Six Arch. The bridge is shut, the sky’s open. Go on through.',
    'It pours. Two arches of the bridge are missing.',
  ],
  'narrows.hello.rain.3': [
    'I had one dry sock left. I was saving it. Go on through.',
    'She stands guard on the bridge in the rain.',
  ],
  'narrows.hello.rain.4': [
    'It’s dripping off my nose and into the log. Go on through. I’ll write you down when it’s dry.',
  ],
  'narrows.hello.hood': [
    'Rain up here. I’ve got the hood up, over the hat. Tell Sorrel.',
    'Her mother in Sorrel had told her to put a hat on.',
  ],
  'narrows.hello.shower': [
    'It’s grey from here to Sorrel. You’re about to be very clean. Go on through.',
    'She sees from the bridge that it is raining further on.',
  ],

  'narrows.goodnight.1': [
    'Goodnight Larkspur. Goodnight Six Arch. Goodnight whoever’s listening. Over.',
    'Tilda, eleven, says goodnight to everybody on the radio.',
  ],
  'narrows.goodnight.2': [
    'Goodnight, Sorrel. This is a military frequency.',
    'Ylva, on guard at the bridge. She is fond of Tilda and tries to sound strict.',
  ],
  'narrows.goodnight.3': ['Goodnight, military frequency. Over.', 'Tilda takes everything literally.'],

  'narrows.night.1': [
    'Six Arch. I can see your lights from here. So can everybody else. Go on through.',
    'At night. The helicopter has its lights on.',
  ],
  'narrows.night.2': ['Who flies at this hour? Never mind. You do. Go on.', 'At night.'],
  'narrows.night.3': [
    'It was dark and quiet up here, and now it’s neither. Go on through.',
    'At night, about the helicopter.',
  ],
  'narrows.goose': [
    'Something big just went over. No lights. I’m writing down goose.',
    'At night. She stands guard on the bridge and keeps a list. It was the helicopter, with its lights off, and she half knows.',
  ],
  'narrows.goose.under': [
    'Something big just went under the bridge. No lights. I’m writing down goose.',
    'At night. She stands guard on the bridge and keeps a list. It was the helicopter, with its lights off, and she half knows.',
  ],
  'narrows.goose.again.1': [
    'Another goose. They’re big, this year.',
    'The helicopter again, with its lights off.',
  ],
  'narrows.goose.again.2': [
    'That goose needs its gearbox looked at.',
    'The helicopter again, with its lights off. She calls it a goose, and knows better.',
  ],
  'narrows.goose.again.3': ['Goose. Same goose.', 'The helicopter again, with its lights off.'],
  'narrows.goose.again.4': [
    'Big goose, no lights. If it lays anything, I’m not going down to look.',
    'The helicopter again, with its lights off.',
  ],
  'narrows.goose.again.5': [
    'I’ve got more geese in this book than people.',
    'The list she keeps on guard. The helicopter again, with its lights off.',
  ],
  'narrows.goose.again.6': [
    'Goose. I’ve never met one that kept to the road before.',
    'The helicopter again, with its lights off. Six Arch is a bridge.',
  ],
  'narrows.goose.lit': [
    'That goose has just switched its lights on. I’ll cross it out, then.',
    'The helicopter had passed with its lights off, and put them on while she could still see it.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
