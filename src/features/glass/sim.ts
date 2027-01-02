import { defineSim, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { BEARS, BRITTLE, depot, Hold, leftIn, removeCrates, trembles } from '#features/cargo/api.ts';
import { reached } from '#features/casper/api.ts';
import { between } from '#features/clock/api.ts';
import { Craft, playerCraft } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { STANDING } from '#features/ground/api.ts';
import { HAULS, type Haul } from '#features/haul/api.ts';
import { finished, hoursSince } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { ERRANDS, findPerson } from '#features/people/api.ts';
import '#features/physics/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { GLAZING } from '#features/sorrel/api.ts';
import { WIRE } from '#features/wire/api.ts';
import { CARRIER, CRATES, Glass, GLASS, HELPER, HOLDS, LOADS, TOWN } from './api.ts';
import { atDesk, lookOut } from './desk.ts';
import { standing } from './stack.ts';
import { catchUp, empties, goOn, left, PANE, sentTo } from './work.ts';
import { far, seenFrom, windowAt } from './windows.ts';
import { words } from './words.ts';

/** What a crate weighs, kg: six panes of ten, and the wood round them. */
const WEIGHS = 84;
/** They pay for going, for every pane that is whole, and something on top when all of them are. */
const FEE = 100;
const EACH = 16;
const ALL = 60;
/** They want the whole day for it. And not before the wire has been up for a night, and the next load a day later. */
const morning = between(7, 11.5);
const NIGHT = 12;
const AGAIN = 18;
/** Nobody sees any more what stands there, metres. */
const UNSEEN = 500;
/** Within so many metres of a window somebody parked walks over to watch, and for how many windows that comes first. */
const WATCHES = 62;
const FIRST = 3;
const UP = 0.42;

/** How the panes stand in a crate: side by side on edge, in straw. See `STAND` and `PANE` in assets/places/freight.py. */
const STANDS = Array.from({ length: HOLDS }, (_, i) => ({
  x: (i - (HOLDS - 1) / 2) * 0.046,
  y: 0.105 + 0.66 - 0.16,
  z: 0,
  turn: i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
}));

const start = (world: World): boolean =>
  reached('home')(world) && finished(WIRE)(world) && hoursSince(world, WIRE) > NIGHT;
/** Hardly any of what came last time still waits for its window, and they have slept on it. */
const after =
  (load: string) =>
  (world: World): boolean =>
    finished(load)(world) && hoursSince(world, load) > AGAIN && left(world) <= HOLDS;
const ready = (world: World): boolean =>
  onNet(TOWN)(world) && morning(world) && ![TOWN, HOME].some((place) => blind(world, place));

const load = (when: (world: World) => boolean): Haul => ({
  client: TOWN,
  to: TOWN,
  crates: Array.from({ length: CRATES }, () => ({ kind: GLASS, mass: WEIGHS, fragile: 0 })),
  via: ['gorge', 'six-arch'],
  pay: FEE,
  bonus: 0,
  pieces: { of: GLASS, each: EACH, text: 'glass.slip.panes' },
  fee: 'glass.slip.fee',
  extras: (world) =>
    world.state(Glass).came === CRATES * HOLDS ? [{ text: 'glass.slip.all', amount: ALL }] : [],
  terms: { text: 'glass.terms', params: { each: EACH, all: ALL } },
  risk: 'glass.risk',
  once: true,
  when: (world) => ready(world) && when(world),
});

/** How long in a row it has shaken more in the cabin than the panes stand for long. */
const listen = (world: World, dt: number): void => {
  const s = world.state(Glass);
  const you = playerCraft(world);
  const some = you && world.get(you.entity, Hold)?.crates.some((c) => c.kind === GLASS && c.condition > 0);
  const hard = some === true && trembles(world.need(you.entity, Craft).read) > BEARS;
  s.shakes = hard ? s.shakes + dt : Math.max(0, s.shakes - 2 * dt);
};

const tidy = (world: World): void => {
  const you = playerAt(world);
  const { x, z } = world.define(PLACES, TOWN);
  if (you && Math.hypot(you.x - x, you.z - z) < UNSEEN) return;
  const gone = empties(world);
  if (gone.length > 0) removeCrates(world, gone);
};

/**
 * Glass for the windows of Sorrel, which have been nailed up for years. It stands behind the stores at the camp: panes for a
 * tower that was never built. Three loads of it, and it does not mind how high or how fast, but it does mind the shaking.
 */
export default defineSim({
  id: 'glass',
  requires: [
    ...[
      'cargo',
      'casper',
      'clock',
      'flight',
      'fog',
      'ground',
      'haul',
      'jobs',
      'landmarks',
      'larkspur',
      'net',
    ],
    ...['outfit', 'people', 'physics', 'places', 'sorrel', 'talk', 'wire', 'dagny'],
  ],
  states: [Glass],
  systems: [
    {
      id: 'glass.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        goOn(world);
        lookOut(world);
      },
    },
    { id: 'glass.shakes', phase: 'story', every: 0.25, run: listen },
    { id: 'glass.tidy', phase: 'story', every: 2, run: tidy },
  ],
  on: {
    'jobs:accepted'({ job }, world) {
      if (LOADS.includes(job.about)) Object.assign(world.state(Glass), { load: job.about, came: 0 });
    },
    'cargo:unloaded'({ crate, place }, world) {
      const c = place === TOWN ? depot(world, place).find((q) => q.id === crate) : undefined;
      if (c?.kind !== GLASS) return;
      c.kept = true;
      world.state(Glass).came += leftIn(world, c);
    },
    'clock:passed'({ hours }, world) {
      catchUp(world, hours);
    },
  },
  content: [
    BRITTLE.entry(GLASS, {
      holds: HOLDS,
      of: 'glass.panes',
      pieces: { whole: PANE, broken: `${PANE}-broken`, at: STANDS },
    }),
    HAULS.entry(LOADS[0]!, load(start)),
    HAULS.entry(LOADS[1]!, load(after(LOADS[0]!))),
    HAULS.entry(LOADS[2]!, load(after(LOADS[1]!))),
    ERRANDS.entry('glass', (world, p) => sentTo(world, p) ?? atDesk(world, p)),
    STANDING.entry('glass', standing),
    GLAZING.entry(TOWN, (world) => world.state(Glass)),
    // First whoever brings a pane or sets it, and then whoever is at the nails or the putty.
    SIGHTS.entry('glass', (world) => {
      const you = playerAt(world);
      const { hands, glass, desk, look } = world.state(Glass);
      const first = windowAt(world, 0);
      const before = seenFrom(world, 0);
      if (you && before && (look !== null || desk !== null) && far(you, first) < WATCHES) {
        const how = look === null ? { idle: true as const } : { rare: true as const };
        return { x: first.x, z: first.z, up: UP, from: before, ...how };
      }
      for (const who of [CARRIER, HELPER]) {
        const t = hands[who];
        const p = findPerson(world, who);
        if (!t || !p || t.does === 'waits' || t.does === 'takes' || t.does === 'lifts') continue;
        const at = windowAt(world, t.window);
        const from = seenFrom(world, t.window);
        if (!you || !from || far(you, at) > WATCHES || far(p, at) > 9) continue;
        return { x: p.x, z: p.z, up: UP, from, ...(glass < FIRST ? { rare: true } : { idle: true }) };
      }
      return undefined;
    }),
    ...words,
  ],
});
