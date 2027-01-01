import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'rest.hint.evening': [
    '{rest} Rest until evening',
    'At the camp with the engine off. Hours go by in seconds. {rest} becomes a picture of the button.',
  ],
  'rest.hint.morning': [
    '{rest} Sleep until morning',
    'At the camp with the engine off. Hours go by in seconds. {rest} becomes a picture of the button.',
  ],
  'rest.day': ['Day {day, number}', 'Above the time while hours go by. The day the game begins is day 1.'],
  'rest.stop': [
    '{confirm} Get up',
    'While hours go by: stops the rest at once, whatever the time is. {confirm} becomes a picture of the button.',
  ],

  'rest.early.1': ['That was hardly worth lying down for.', 'You got up again sooner than you meant to.'],
  'rest.early.2': ['Back already? I’d only just got used to the quiet.'],
  'rest.early.3': ['Couldn’t sleep? Nor could I. Nobody ever asks, though.'],
  'rest.morning.first': [
    'You slept in her again. There’s a tent, you know. It has a bed in it.',
    'She is the helicopter. The pilot prefers to sleep in it.',
  ],
  'rest.morning.1': ['Morning. Nobody shot at us. I’d have woken you.'],
  'rest.morning.2': [
    'Morning. The mist’s up, the coffee isn’t, and there’s a seat belt printed on your face.',
    'The pilot slept in the seat of the helicopter.',
  ],
  'rest.morning.3': ['Up already? The valley’s still there. I checked.'],
  'rest.morning.4': ['Morning. You talk in your sleep. It’s mostly numbers.'],
  'rest.called.1': [
    'Up you get. Somebody wants something, and they said please.',
    'She wakes the pilot, who was having a nap by day, because there is work.',
  ],
  'rest.called.2': [
    'Sorry. I told them you were asleep. They said they’d be quick.',
    'She wakes the pilot, who was having a nap by day, because there is work.',
  ],
  'rest.called.3': [
    'There’s a call. I let you lie until they’d asked twice.',
    'She wakes the pilot, who was having a nap by day, because there is work.',
  ],
  'rest.called.4': [
    'You can sleep when nobody needs anything. So never. Up.',
    'She wakes the pilot, who was having a nap by day, because there is work.',
  ],
  'rest.evening.1': ['Nothing happened while you slept. I wrote it down anyway.'],
  'rest.evening.2': [
    'There you are. The light’s good now. It won’t stay, so don’t stand there admiring it.',
    'It is evening, and the sun is low.',
  ],
  'rest.evening.3': ['It was a quiet day. I didn’t trust it for a minute.'],
  'rest.evening.4': [
    'Sleep well? Somebody had to. I’ve had three calls, and two of them were Tilda.',
    'Tilda is a girl of eleven in Sorrel who loves the radio.',
  ],
  'rest.mended.1': [
    'You slept through the hammering. All of it. She’s whole again, and that’s {cost, number} for parts.',
    'The helicopter was mended while the pilot slept in it. The number is money.',
  ],
  'rest.mended.2': [
    'I’ve had her apart and together again with you still in the seat. {cost, number} for parts.',
    'The helicopter was mended while the pilot slept in it. The number is money.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
