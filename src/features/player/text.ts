import { defineText, type TextOf } from '#text/messages.ts';

const text = defineText({
  'player.crash.title': [
    'Down',
    'After a crash. Pilots’ word for a helicopter that is not coming back by itself.',
  ],
  'player.crash.body': [
    '{others, plural, =0 {You climbed out.} one {You both climbed out.} other {You all climbed out.}} Dagny knows somebody with a truck and a crane. It costs {cost, number} cr.',
    'Others are the passengers who were aboard.',
  ],
  'player.crash.go': ['Bring her home', 'Her is the helicopter.'],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
