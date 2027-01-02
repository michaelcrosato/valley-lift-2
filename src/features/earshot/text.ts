import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'earshot.first': [
    'I can hear you, I can’t see you. Follow the pan. The faster I hit it, the closer you are.',
    'Dagny, in thick fog. She strikes a frying pan with a ladle so that the pilot can find the camp by ear.',
  ],
  'earshot.again.1': ['Pan’s out. Come to the noise.', 'Dagny strikes a frying pan in the fog.'],
  'earshot.again.2': [
    'Somewhere up there’s a helicopter. Somewhere down here’s a woman with a pan. Meet me.',
    'Dagny strikes a frying pan in the fog so that the pilot can find the camp.',
  ],
  'earshot.again.3': ['You again. Same pan.', 'Dagny strikes a frying pan in the fog.'],
  'earshot.over': [
    'You’re on top of it. Sit there a while. Your wind will do the rest.',
    'The helicopter hovers over the camp, above thick fog. The wind from its rotor blows a hole into the fog.',
  ],
  'earshot.seen': [
    'There you are. And there’s the sky. I’d missed one of you.',
    'The wind from the rotor has blown a hole into the fog, and they can see each other.',
  ],
  'earshot.down.1': ['Down. I’m never cooking in this again.', 'About the pan she has been hitting.'],
  'earshot.down.2': [
    'That pan’s done more good today than it ever did on the stove.',
    'About the pan she has been hitting.',
  ],
  'earshot.down.3': ['You can stop coming closer. You’re here.', 'The helicopter has landed in thick fog.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
