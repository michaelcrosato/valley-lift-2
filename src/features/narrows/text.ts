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
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
