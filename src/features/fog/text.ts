import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'fog.rest': [
    '{rest} Wait until the fog lifts',
    'At the camp with the engine off, on a foggy morning. Hours go by in seconds. {rest} becomes a picture of the button.',
  ],
  'fog.gone.1': [
    'There. You can see your own feet again. I’d forgotten how far away everything is.',
    'Dagny, when the morning fog has lifted.',
  ],
  'fog.gone.2': [
    'It’s lifted. The truck’s still here. I’m almost disappointed.',
    'Dagny, when the morning fog has lifted. Their truck is very old.',
  ],
  'fog.camp': [
    'That’s fog. It’ll be gone by nine. The valley isn’t going anywhere, and nor should you.',
    'Dagny, to the pilot, in the morning at the camp.',
  ],
  'fog.camp.again.1': [
    'Can’t see the truck from here. It’s either fog, or somebody’s finally stolen it.',
    'Dagny, in thick fog. Their truck is very old.',
  ],
  'fog.camp.again.2': ['I went out to look at the weather. I couldn’t find it.', 'Dagny, in thick fog.'],
  'fog.above': [
    'It looks soft from up there. It’s full of trees. Stay on top until somebody makes a noise.',
    'Dagny, about the fog below the helicopter. At their destination somebody will make a noise so that the pilot can find it.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
