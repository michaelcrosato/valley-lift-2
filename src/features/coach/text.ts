import { defineText, type TextOf } from '#text/messages.ts';

/** Hints for the first flight. Words in braces become pictures of buttons, so the sentence has to work around them. */
const text = defineText({
  'coach.engine': ['Press {engine} to start the engine'],
  'coach.warm': ['The engine is warming up'],
  'coach.lift': ['Hold {climb} to lift off'],
  'coach.forward': ['Tilt {tilt} forward to fly'],
  'coach.hover': ['Let go of everything and it hovers'],
  'coach.turn': ['{yaw} turns the nose'],
  'coach.look': ['{look} looks around'],
  'coach.slow': ['Pull {tilt} back to slow down'],
  'coach.down': ['Hold {descend} to come down'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
