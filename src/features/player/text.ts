import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'player.crash.title': [
    'Down',
    'After a crash. Pilots’ word for a helicopter that is not coming back by itself.',
  ],
  'player.crash.body': [
    'You climbed out. Dagny knows somebody with a truck and a crane. It costs {cost, number} cr.',
  ],
  'player.crash.go': ['Bring her home', 'Her is the helicopter.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
