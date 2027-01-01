import { defineSim, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/casper/api.ts';
import '#features/clock/api.ts';
import '#features/flight/api.ts';
import { STANDING } from '#features/ground/api.ts';
import '#features/landmarks/api.ts';
import '#features/net/api.ts';
import { looksFrom, TOWN } from '#features/oil/api.ts';
import { ERRANDS, findPerson, ROUND, STREETS, type Point } from '#features/people/api.ts';
import { playerAt, WINDOWS } from '#features/places/api.ts';
import '#features/stock/api.ts';
import { SILENCES } from '#features/talk/api.ts';
import { burning, HELPER, Lamps, LIGHTER, outWithPole, STREET } from './api.ts';
import { burn, share } from './hours.ts';
import { standing, walls } from './posts.ts';
import { catchUp, goRound, sentTo } from './round.ts';
import { evening, inSquare, middleAt, seenAt } from './square.ts';
import { words } from './words.ts';

/** Metres from the square within which somebody parked walks over to watch, and how far up it looks: at him and his lamp. */
const WATCHES = 60;
const UP = 0.5;

const nearby = (world: World, at: Point): boolean => {
  const you = playerAt(world);
  return you !== undefined && Math.hypot(you.x - at.x, you.z - at.z) < WATCHES;
};

/** He is out with the pole for the very first time. */
const first = (world: World): boolean => {
  const { rounds, evenings } = world.state(Lamps);
  return rounds[LIGHTER] !== undefined && evenings < 2;
};

/** The street lamps of Sorrel, which are lit one by one when there is oil, and the lanterns round its landing field. */
export default defineSim({
  id: 'lamps',
  requires: [
    ...['casper', 'clock', 'flight', 'ground', 'landmarks', 'net', 'oil', 'people', 'places', 'stock'],
    'talk',
  ],
  states: [Lamps],
  systems: [
    { id: 'lamps.round', phase: 'decide', every: 0.1, run: goRound },
    { id: 'lamps.square', phase: 'decide', every: 0.5, run: inSquare },
    { id: 'lamps.burn', phase: 'story', every: 1, run: burn },
  ],
  on: {
    'clock:passed'({ hours }, world) {
      catchUp(world, hours);
    },
  },
  content: [
    ...words,
    ERRANDS.entry('lamps', sentTo),
    ERRANDS.entry('square', evening),
    ROUND.entry('lamps', walls),
    STANDING.entry('lamps', standing),
    WINDOWS.entry(TOWN, share),
    STREETS.entry(TOWN, (world) => burning(world) === STREET),
    // What has to be said about it is said now, and the rest can wait.
    SILENCES.entry('lamps', { when: first, but: ['lamps.', 'oil.', 'loaf.', 'dagny.', 'crew.round'] }),
    // From the middle of the square one turns with him, and the lamps come on all around. She is seen from the machine.
    SIGHTS.entry('lamps', (world) => {
      const { rounds } = world.state(Lamps);
      const from = looksFrom(world);
      if (!nearby(world, from)) return undefined;
      const how = first(world) ? { rare: true as const } : { idle: true as const };
      const pole = outWithPole(world);
      const he = pole !== undefined && findPerson(world, pole);
      if (he) return { x: he.x, z: he.z, up: UP, from, ...how };
      const she = rounds[HELPER] && findPerson(world, HELPER);
      return she && { x: she.x, z: she.z, idle: true };
    }),
    SIGHTS.entry('square', (world) => {
      const at = middleAt(world);
      if (world.state(Lamps).circle.length < 2 || !nearby(world, at)) return undefined;
      return { ...at, from: seenAt(world), idle: true };
    }),
  ],
});
