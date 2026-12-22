import { defineSim } from '#kernel/index.ts';
import { FACTIONS, Standing, type Faction } from './api.ts';

const BONDS: readonly (readonly [string, string, number])[] = [
  ['authority', 'front', -0.9],
  ['authority', 'corvane', 0.5],
  ['authority', 'hands', 0.2],
  ['authority', 'saltmarsh', -0.6],
  ['front', 'corvane', -0.6],
  ['front', 'hands', 0.3],
  ['front', 'saltmarsh', 0.3],
  ['corvane', 'hands', -0.2],
  ['corvane', 'saltmarsh', -0.4],
  ['hands', 'saltmarsh', -0.3],
];
const feels = (id: string): Record<string, number> =>
  Object.fromEntries(
    BONDS.flatMap(([a, b, n]) => (a === id ? [[b, n] as const] : b === id ? [[a, n] as const] : [])),
  );
const side = (id: string, colour: string, mark: Faction['mark']) =>
  FACTIONS.entry(id, {
    name: `factions.${id}.name`,
    about: `factions.${id}.about`,
    colour,
    mark,
    feels: feels(id),
  });

export default defineSim({
  id: 'factions',
  states: [Standing],
  content: [
    side('authority', '#5aa8ff', 'shield'),
    side('front', '#ff5f52', 'star'),
    side('corvane', '#ffb347', 'hex'),
    side('hands', '#6fe8cf', 'hand'),
    side('saltmarsh', '#c98bff', 'wave'),
  ],
});
