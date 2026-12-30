import { defineText, type TextOf } from '#text/messages.ts';

/**
 * The map that the pilot draws, in pencil on the back of a feed bill: everything they have seen from the air, and nothing
 * else. It is north up. In fog they lose their place on it and have to work out where they must be.
 */
const text = defineText({
  'chart.name': ['Your map', 'Read aloud by a screen reader when the map is unfolded.'],
  'chart.hint': [
    'Look at your map {map}',
    '{map} is a picture of the button. The first time there is something on it.',
  ],
  'chart.where': [
    '{far} {way, select, n {north} ne {north-east} e {east} se {south-east} s {south} sw {south-west} w {west} other {north-west}} of {camp}',
    'Under the map: how far you are from the camp, like “3.4 km”, and which way.',
  ],
  'chart.home': ['At {camp}', 'Under the map.'],
  'chart.astray': [
    'By the watch, {far} {way, select, n {north} ne {north-east} e {east} se {south-east} s {south} sw {south-west} w {west} other {north-west}} of {camp}',
    'Under the map while the pilot sees nothing: a guess, from the compass, the speed and the time that has gone by.',
  ],
  'chart.share': ['{percent, number}% drawn', 'How much of the valley is on the map.'],
  'chart.river': ['Curlew', 'The name of the river, written along it. A curlew is a bird.'],
  'chart.note.crash': ['day {day}', 'Beside a cross on the map, where the pilot has crashed.'],
  'chart.note.fog': ['fog, day {day}', 'On the map, where the pilot flew into fog and lost their way.'],
  'chart.note.wire': ['wire!', 'On the map, where the pilot has flown into a telegraph wire.'],

  'chart.looked': [
    'Is that the back of my feed bill? Go on, then. It’s the only map of this valley that isn’t a lie.',
    'The pilot has unfolded their own map for the first time. The army’s maps are old, and most of what is on them has gone.',
  ],
  'chart.grown.8': [
    'You’re drawing. Put the camp in the right place, would you? The army never did.',
    'The pilot has begun to draw a map of the valley.',
  ],
  'chart.grown.20': [
    'A fifth of the valley, on one feed bill. The horses would be proud, if they’d paid it.',
    'A fifth of the map is done. It is on the back of an unpaid bill for horse feed.',
  ],
  'chart.grown.40': [
    'Your map’s got more on it than mine now. Mine’s got a coffee ring where the hills are.',
    'Less than half of the valley is on the pilot’s map.',
  ],
  'chart.grown.60': [
    'I looked at your map while you were asleep. You make very small trees. I liked them.',
    'More than half of the valley is on the map.',
  ],
  'chart.grown.80': [
    'There’s hardly any white left on that bill. What will you do when it’s full? Look out of the window?',
    'Four fifths of the map are done.',
  ],
  'chart.grown.97': [
    'That’s all of it. The whole valley, and it fits in a jacket. Keep it dry. I mean that.',
    'The map is finished, except for its edges.',
  ],
  'chart.found.near.1': [
    'There you are. Right where you said you’d be, and in that soup.',
    'The pilot has come out of the fog and was where they had worked out.',
  ],
  'chart.found.near.2': [
    'Out of it again? Watch and compass. My teacher would have kissed you. He kissed everybody.',
    'The pilot found their way through fog by compass and watch.',
  ],
  'chart.found.far.1': [
    'You’ve come out somewhere else, haven’t you? That’s the wind. It never says a word.',
    'The pilot has come out of the fog, a good way from where they thought they were, because of the wind.',
  ],
  'chart.found.far.2': [
    'So that’s where you got to. Mark it down. The fog’s allowed to win now and then.',
    'The pilot had lost their way in the fog and sees where they are again.',
  ],
});
export default text;
declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
