import { defineText, type TextOf } from '#text/messages.ts';

/**
 * Bread in Sorrel, told by Tilda, who is eleven, takes everything literally and ends every line with "over". Oleg is the
 * baker, and Hedda sells for him.
 */
const text = defineText({
  'bakery.lit.1': [
    'Oleg’s chimney is smoking! It hasn’t since the spring. His eyes are all red. He says that’s the smoke. Over.',
    'Oleg has flour again, for the first time in months, and has lit his oven. He has been crying.',
  ],
  'bakery.lit.2': ['Then it’s the smoke. Over.', 'Dagny knows better.'],
  'bakery.lit.again.1': [
    'Smoke! Oleg is baking again! Everybody’s standing in the street, looking at a chimney. Over.',
    'The bakery had no flour for a while.',
  ],
  'bakery.lit.again.2': [
    'The oven’s lit. Hedda has told everybody. Then she told them again, in case. Over.',
    'The bakery had no flour for a while.',
  ],
  'bakery.queue': [
    'I’m first in the queue, and I’ve got the radio. That’s the two best things at once. Over.',
    'People queue for bread at the hatch of the bakery.',
  ],
  'bakery.sold': ['I’ve got mine! I’ve eaten the end of it. That’s allowed. Over.', 'The end of a loaf.'],
  'bakery.snow': [
    'Was that snow? Oleg says it wasn’t snow. Over.',
    'After a hard landing a sack of flour has burst, and a white cloud comes out of the helicopter. She takes it for snow.',
  ],
  'bakery.bare': [
    'There’s no smoke this morning. Everybody’s very polite. It’s awful. Over.',
    'The baker has no flour left, so his chimney does not smoke.',
  ],
  'bakery.bare.again.1': [
    'No bread today. Oleg swept out the flour room. There was nothing in it. He swept it twice. Over.',
  ],
  'bakery.bare.again.2': [
    'Oleg’s chimney is cold. He’s standing next to it, as if it were a horse. Over.',
    'The baker has no flour left. He keeps his chimney company the way one stands beside a sick horse.',
  ],
  'bakery.bare.again.3': ['Hedda says porridge is also breakfast. Nobody answered her. Over.'],
  'bakery.fog': [
    'You can’t see us, but you can see Oleg’s chimney smoking. We’re all under it. Over.',
    'Thick fog lies over the town, and only the smoke of the bakery stands up out of it.',
  ],
  'bakery.fog.again': [
    'Fly to the smoke. Then stop. Oleg only just mended that chimney. Over.',
    'Thick fog lies over the town, and only the smoke of the bakery stands up out of it.',
  ],
  'bakery.smells': [
    'The wind’s from Sorrel, and Oleg is baking. That’s no way to treat a soldier.',
    'Ylva stands guard on the bridge. The smell of fresh bread drifts down the gorge to her.',
  ],
  'bakery.home': [
    'There’s smoke over Sorrel. The good kind, for once. That was us.',
    'Smoke in this valley mostly means that something was shot at. This is the baker, who got flour from the player.',
  ],
});
export default text;

declare module '#text/messages.ts' {
  interface Messages extends TextOf<typeof text> {}
}
