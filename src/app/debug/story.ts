import type { Simulation, World } from '#kernel/index.ts';
import { Bicycle, BICYCLE } from '#features/bicycle/api.ts';
import { AGAIN, Butter, BUTTER } from '#features/butter/api.ts';
import { Casper, LIVES } from '#features/casper/api.ts';
import { dayOf, rushing } from '#features/clock/api.ts';
import { Cows, DOWN, ORDER } from '#features/cows/api.ts';
import { Crew, HE } from '#features/crew/api.ts';
import { BOAT, Ferry, put } from '#features/ferry/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { CRATES, Glass, HOLDS, LOADS } from '#features/glass/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { JOB_TYPES, Jobs } from '#features/jobs/api.ts';
import { Market, MARKET, AGAIN as MARKET_AGAIN } from '#features/market/api.ts';
import { Mushrooms, SEARCH } from '#features/mushrooms/api.ts';
import { onRoad, ROAD } from '#features/narrows/api.ts';
import { joinNet } from '#features/net/api.ts';
import { DRUM, DRUMS, LIGHT, OIL } from '#features/oil/api.ts';
import { findPerson, sendHome } from '#features/people/api.ts';
import { putBy, Stock } from '#features/stock/api.ts';
import { TABLE } from '#features/table/api.ts';
import { Talk } from '#features/talk/api.ts';
import { Teasel } from '#features/teasel/api.ts';
import { Wire, WIRE } from '#features/wire/api.ts';

/** What has been said by then, as far as it is only said once. */
const HEARD = [
  ...[
    'intro',
    'offer',
    'take',
    'loaded',
    'up',
    'fear',
    'bridge',
    'near',
    'down',
    'out',
    'paid',
    'net',
    'home',
  ].map((w) => `emil.${w}`),
  ...['sign', 'hello', 'mother', 'hat', 'goodnight'].map((w) => `narrows.${w}`),
  ...['dagny.slow', 'sorrel.near', 'sorrel.flour.thanks', 'sorrel.pump.thanks'],
];
/** And about the wire. */
const HEARD_WIRE = [
  ...['offer', 'take', 'board', 'up', 'rags', 'quick', 'near', 'out', 'tying', 'sings', 'here'],
].map((w) => `wire.${w}`);

/** And about the ferry. */
const HEARD_FERRY = ['offer', 'take', 'up', 'meets', 'paid'].map((w) => `ferry.${w}`);
/** And over on the green that is on no map, until a girl up there spelt a name with her mirror. */
const HEARD_TEASEL = [
  ...['hello', 'smoke', 'brother.face', 'call', 'wants', 'ear', 'map', 'map.heard', 'rain', 'blue', 'unsaid'],
  ...['lesson.o', 'lesson.v', 'lesson.er', 'word.over', 'breakfast', 'nobody.name', 'name.tilda', 'upstairs'],
].map((w) => `teasel.${w}`);

/** Jobs that are more than a delivery have a kind of their own. */
const TYPES: Readonly<Record<string, string>> = {
  ...{
    [WIRE]: 'wire',
    [BICYCLE]: 'bicycle',
    [LIGHT]: 'oil',
    [BOAT]: 'ferry',
    [DOWN]: 'cow',
    [SEARCH]: 'mushrooms',
    [BUTTER]: 'butter',
    [AGAIN]: 'butter',
    [MARKET]: 'market',
    [MARKET_AGAIN]: 'market',
  },
};

/** Whatever has been got ready to be offered is taken back. */
const clearTable = (world: World): void => {
  const jobs = world.state(Jobs);
  for (const at of ['coming', 'offer', 'aside'] as const) {
    const job = jobs[at];
    if (job) world.define(JOB_TYPES, job.type).end?.(world, job);
    jobs[at] = null;
  }
};

/**
 * Puts a new game where the story has got to when Sorrel has its radio and a few jobs are done, at this hour of the day, so
 * that tests and pictures need not play that far. With `wire-gap` among them the wire hangs over Six Arch too, and Emil is
 * at work on the far bank. With `casper.home` Casper is back with his mother, with `bicycle` what he has built stands on his
 * sister's bridge, and with `ferry-boat` somebody goes over every evening. What the loads of glass brought is in the
 * windows. `said` are remarks that have been heard by then.
 */
export const storySoFar = (
  sim: Simulation,
  hour: number,
  done: readonly string[] = ['emil.radio', 'sorrel.flour', 'sorrel.pump'],
  said: readonly string[] = HEARD,
): void => {
  const { world } = sim;
  const jobs = world.state(Jobs);
  // The first job has been got ready already, and that was long ago.
  clearTable(world);
  for (const about of done)
    jobs.done.push({
      id: jobs.next++,
      type: TYPES[about] ?? 'haul',
      about,
      client: 'sorrel',
      to: 'sorrel',
      total: 400,
      time: 0,
    });
  // What they brought is in the cellars.
  for (const { to, crates = [] } of done.flatMap((id) => world.content(HAULS).get(id) ?? []))
    if (world.hasState(Stock)) for (const { kind, mass } of crates) putBy(world, to, kind, mass);
  if (world.hasState(Stock) && done.includes(LIGHT)) putBy(world, 'sorrel', OIL, DRUMS * DRUM);
  if (world.hasState(Glass)) {
    const panes = LOADS.filter((load) => done.includes(load)).length * CRATES * HOLDS;
    Object.assign(world.state(Glass), { off: panes, glass: panes, sealed: panes });
  }
  const emil = findPerson(world, 'emil');
  if (emil && done.includes('emil.radio')) {
    emil.lives = { place: 'sorrel', home: 'shop', meet: 'pad-left' };
    emil.holds = null;
    sendHome(world, emil);
    joinNet(world, 'sorrel');
  }
  const talk = world.state(Talk);
  talk.later = [];
  for (const id of said) talk.told[id] = { at: world.time };
  const casper = findPerson(world, 'casper');
  if (casper && done.includes('casper.home')) {
    talk.told['casper.told'] = { at: world.time };
    Object.assign(casper, { lives: LIVES, figure: 'casper-home', holds: null });
    sendHome(world, casper);
    Object.assign(world.state(Casper), { stage: 'home', tried: true });
  }
  if (world.hasState(Bicycle) && done.includes(BICYCLE))
    Object.assign(world.state(Bicycle), {
      at: 'down',
      stood: { ...onRoad(3.03, -48.2), y: ROAD },
      hers: { does: 'done', since: 0 },
    });
  if (world.hasState(Wire) && done.includes('sorrel.pump')) {
    const wire = world.state(Wire);
    wire.pumped = 0;
    if (done.includes(WIRE)) {
      if (wire.drum !== null) world.despawn(wire.drum);
      Object.assign(wire, { drum: null, top: { on: 'crates', bends: null } });
      wire.hers = { does: 'done', since: 0 };
      wire.his = { does: 'stays', since: 0 };
      // They have mended it since.
      wire.torn = -48;
      if (emil) {
        emil.lives = onRoad(-2.1, 35.4, -14);
        sendHome(world, emil);
      }
      for (const id of HEARD_WIRE) talk.told[id] = { at: world.time };
    }
  }
  if (world.hasState(Ferry) && done.includes(BOAT)) {
    put(world, 'sorrel');
    const now = world.time;
    Object.assign(world.state(Ferry), {
      ...{ ends: { teasel: now, sorrel: now }, up: now, heard: dayOf(world) },
      ...{ his: { does: 'holds', since: now }, theirs: { does: 'stands', since: now } },
      ...{ last: { day: dayOf(world), who: 'oleg' }, crossings: 1 },
    });
    for (const id of HEARD_FERRY) talk.told[id] = { at: now };
  }
  sim.send('clock:pass', { until: hour });
};

/** Everything else on the list has been done before, so this is what comes next, as soon as anybody would ask for it. */
export const nextUp = ({ world }: Simulation, about: string): void => {
  clearTable(world);
  const jobs = world.state(Jobs);
  // Hedda has heard what Dagny eats off.
  if (about === TABLE) world.state(Talk).told['wire.table'] = { at: world.time };
  // And Luka has heard the valley for the first time.
  if (about === BOAT) world.state(Ferry).heard = dayOf(world) - 1;
  // And his grandmother has not been out for days.
  if (about === SEARCH) world.state(Mushrooms).last = dayOf(world) - 9;
  // More milk comes down the mountain than anybody can drink, and somebody over there has answered.
  const churns = about === BUTTER || about === AGAIN;
  const trades = about === MARKET || about === MARKET_AGAIN;
  if (churns || trades) {
    if (churns) world.state(Cows).down = ORDER.slice(0, 3);
    if (about === MARKET_AGAIN) world.state(Market).held = 1;
    const teasel = world.state(Teasel);
    Object.assign(teasel, { found: world.time, hears: world.time, visits: Math.max(3, teasel.visits) });
    for (const id of HEARD_TEASEL) world.state(Talk).told[id] = { at: world.time };
    if (about === AGAIN) world.state(Butter).met = world.time;
  }
  for (const id of [...world.content(HAULS).keys(), BICYCLE])
    if (id !== about && !jobs.done.some((d) => d.about === id))
      jobs.done.push({
        ...{
          id: jobs.next++,
          type: TYPES[id] ?? 'haul',
          about: id,
          client: 'sorrel',
          to: 'sorrel',
          total: 400,
          time: 0,
        },
      });
};

/** A job of this kind is what somebody will ask for next, whatever else there is to do. */
export const comesNext = ({ world }: Simulation, type: string): void => {
  clearTable(world);
  const jobs = world.state(Jobs);
  const kind = world.define(JOB_TYPES, type);
  const made = kind.make(world);
  if (!made) throw new Error(`Nobody would ask for ${type} now.`);
  jobs.coming = { ...made, id: jobs.next++, type, since: world.time };
  kind.prepare?.(world, jobs.coming);
};

/** So many evenings and nights go by in a moment, with everything that people do in them, and then the day until this hour. */
export const daysLater = (sim: Simulation, days: number, hour: number): void => {
  for (const until of [...Array.from({ length: days }, () => [18.5, 6.2]).flat(), hour]) {
    sim.send('clock:pass', { until });
    sim.advance(0.1);
    while (rushing(sim.world)) sim.advance(0.5);
  }
};

/** Casper has been hired, and sits in your open door with his boots outside. He has to have come home by then. */
export const hireLookout = ({ world }: Simulation): void => {
  const he = findPerson(world, HE);
  const craft = playerCraft(world)?.entity;
  if (!he || craft === undefined) throw new Error('There is nobody to hire, or nothing to sit in.');
  Object.assign(world.state(Crew), { hired: true, since: world.time, moved: world.time });
  Object.assign(he, {
    ...{ busy: 'crew', spare: true, order: null, way: [] },
    aboard: { craft, seat: -1, side: -1, inside: 1, watch: { out: true, at: 1 } },
  });
};
