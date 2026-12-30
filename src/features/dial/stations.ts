import type { World } from '#kernel/index.ts';
import { daily } from '#features/clock/api.ts';
import { fogOn } from '#features/fog/api.ts';
import { finished } from '#features/jobs/api.ts';
import { showersOn } from '#features/showers/api.ts';
import { Dial, PROGRAMMES, STATIONS, type Broadcast, type Line, type Programme } from './api.ts';

/**
 * On medium wave only what is near comes through by day. When the sun has gone, the sky begins to send back what comes
 * from far away, and it goes again with the first light.
 */
const far = (most: number): ((hour: number) => number) =>
  daily([0, most], [4.6, most * 0.9], [6, 0], [18.3, 0], [19.4, most * 0.8], [20.5, most]);

export const stations = [
  STATIONS.entry('front', {
    ...{ kilohertz: 640, fades: 0.12, fill: 'stove' as const },
    reach: daily([0, 0], [17.9, 0], [18.2, 0.95], [21.3, 0.95], [21.5, 0]),
  }),
  STATIONS.entry('campion', {
    ...{ kilohertz: 780, fades: 0.05, fill: 'notes' as const },
    reach: daily([0, 0.94], [6, 0.94], [11, 0.82], [15, 0.82], [19, 0.94]),
  }),
  STATIONS.entry('kitchen', {
    ...{ kilohertz: 930, fades: 0.3, fill: 'ticks' as const },
    reach: daily([0, 0], [20.4, 0], [21, 0.85], [22.4, 0.85], [22.8, 0]),
  }),
  STATIONS.entry('hotel', { kilohertz: 1090, fades: 0.42, fill: 'band', reach: far(0.92) }),
  STATIONS.entry('ship', { kilohertz: 1270, fades: 0.5, fill: 'bell', reach: far(0.88) }),
  STATIONS.entry('chess', {
    ...{ kilohertz: 1450, fades: 0.22, fill: 'hum' as const },
    reach: daily([0, 0], [20.2, 0], [20.7, 0.88], [21.7, 0.88], [22.2, 0]),
  }),
];

/** Jobs that get into the news, by what they are called there. A passenger nobody has seen does not. */
const DEEDS = new Map([
  ['emil.radio', 'radio'],
  ['sorrel.flour', 'flour'],
  ['sorrel.pump', 'pump'],
  ['sorrel.stores', 'stores'],
  ['hay.hats', 'hats'],
  ['wire-gap', 'wire'],
  ['lineside.supper', 'supper'],
  ['heavy.flour', 'heavy'],
]);

/** A few different numbers from 1 to `of`. Nothing comes again before everything has been said. */
const some = (day: number, few: number, of: number): number[] =>
  Array.from({ length: few }, (_, i) => ((day * few + i) % of) + 1);

/** The weather of a day, as it really is going to be. */
const weather = (world: World, day: number, says: 'today' | 'tomorrow'): Omit<Line, 'who'>[] => {
  const midnight = (day - 1) * 24;
  // What falls at night is nobody's business.
  const rain = showersOn(day, world.seed).find((s) => s.from - midnight < 19);
  return [
    ...(fogOn(day, world.seed) > 12 ? [{ line: `dial.${says}.fog` }] : []),
    rain
      ? { line: `dial.${says}.rain`, params: { hour: Math.max(1, Math.floor(rain.from - midnight)) } }
      : { line: `dial.${says}.dry` },
  ];
};

/** News: how it opens, what you have done lately and they have an opinion on, whatever else there is, and an end. */
const news = (world: World, id: 'news' | 'claims', { day }: Broadcast): Omit<Line, 'who'>[] => {
  const told = world.state(Dial).news;
  const deeds = [...DEEDS]
    .filter(([about]) => finished(about)(world))
    .map(([, deed]) => `dial.${id}.deed.${deed}`)
    .filter((line) => !told.includes(line))
    .slice(0, 2);
  const [ends, more] = id === 'news' ? [2, 3] : [3, 5];
  return [
    { line: `dial.${id}.open.${(day % 3) + 1}` },
    ...deeds.map((line) => ({ line })),
    ...some(day, more, 10)
      .slice(0, more + 1 - Math.max(1, deeds.length))
      .map((n) => ({ line: `dial.${id}.${n}` })),
    ...(id === 'news' ? weather(world, day + 1, 'tomorrow') : []),
    { line: `dial.${id}.close.${(day % ends) + 1}` },
  ];
};

/** Something told in parts by one voice, with so many lines in each. */
const told =
  (id: string, who: string, lines: readonly number[]): Programme['lines'] =>
  (_, { part }) =>
    Array.from({ length: lines[part - 1]! }, (_, i) => ({ who, line: `dial.${id}.${part}.${i + 1}` }));
const serial = (
  id: string,
  who: string,
  lines: readonly number[],
  p: Omit<Programme, 'lines' | 'parts'>,
): ReturnType<typeof PROGRAMMES.entry> =>
  PROGRAMMES.entry(id, { ...p, parts: lines.length, lines: told(id, who, lines) });

const by = (who: string, lines: readonly Omit<Line, 'who'>[]): Line[] => lines.map((l) => ({ who, ...l }));

/** How many lines each evening of the game of chess has, and in which of them who has White speaks first. */
const GAME: readonly (readonly [lines: number, first: string])[] = [
  [10, 'bram'],
  [9, 'ilse'],
  [10, 'bram'],
  [12, 'bram'],
  [7, 'ilse'],
];
/** After the mate it is her turn twice, because he waits as well. */
const speaks = (part: number, line: number): string => {
  const [, first] = GAME[part - 1]!;
  const turn = part === 4 && line > 10 ? line : line - 1;
  return turn % 2 === 0 ? first : first === 'bram' ? 'ilse' : 'bram';
};

export const programmes = [
  PROGRAMMES.entry('orders', {
    ...{ station: 'campion', at: [6.5], lasts: 0.36 },
    lines: (world, { day }) =>
      by('aurel', [
        { line: `dial.orders.open.${(day % 2) + 1}` },
        ...some(day, 4, 8).map((n) => ({ line: `dial.orders.${n}` })),
        ...weather(world, day, 'today'),
        { line: 'dial.orders.close' },
      ]),
  }),
  PROGRAMMES.entry('prices', {
    ...{ station: 'campion', at: [12], lasts: 0.3 },
    lines: (_, { day }) =>
      by('aurel', [
        { line: 'dial.prices.open' },
        ...some(day, 5, 8).map((n) => ({ line: `dial.prices.${n}` })),
        { line: 'dial.prices.close' },
      ]),
  }),
  PROGRAMMES.entry('news', {
    ...{ station: 'campion', at: [18], lasts: 0.46 },
    lines: (world, on) => by('aurel', news(world, 'news', on)),
  }),
  PROGRAMMES.entry('claims', {
    ...{ station: 'front', at: [18.5], lasts: 0.44 },
    lines: (world, on) => by('farmer', news(world, 'claims', on)),
  }),
  serial('bear', 'lisbet', [8, 7, 7, 7, 8], { station: 'campion', at: [19], lasts: 0.42 }),
  serial('log', 'keeper', [6, 6, 6, 6, 6, 4], { station: 'ship', at: [19.5, 23], lasts: 0.36, stays: true }),
  serial('letters', 'marta', [7, 7, 7, 7, 5], { station: 'front', at: [20.5], lasts: 0.4, stays: true }),
  serial('recipes', 'perpetua', [7, 7, 6, 7], { station: 'kitchen', at: [21.5], lasts: 0.42 }),
  serial('late', 'aurel', [6, 5, 6, 6, 5], { station: 'campion', at: [22], lasts: 0.38, stays: true }),
  PROGRAMMES.entry('game', {
    ...{ station: 'chess', at: [21], lasts: 0.46, parts: GAME.length },
    lines: (_, { part }) =>
      Array.from({ length: GAME[part - 1]![0] }, (_, i) => ({
        who: speaks(part, i + 1),
        line: `dial.game.${part}.${i + 1}`,
      })),
  }),
  PROGRAMMES.entry('dance', {
    ...{ station: 'hotel', at: [20, 21, 22, 23], lasts: 0.1 },
    lines(_, { day, at }) {
      const n = ((day * 4 + at) % 8) + 1;
      return by('host', [{ line: `dial.dance.${n}.1` }, { line: `dial.dance.${n}.2` }]);
    },
  }),
];
