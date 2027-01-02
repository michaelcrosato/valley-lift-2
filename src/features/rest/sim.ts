import { defineSim, lerp, type GameEvents, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { SHOTS } from '#features/camera/api.ts';
import { arrive, between, Clock, hourOf, passTo } from '#features/clock/api.ts';
import { playerCraft, setEngine } from '#features/flight/api.ts';
import { quiet, wanted } from '#features/jobs/api.ts';
import '#features/mend/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { PLACES } from '#features/places/api.ts';
import { remark, SILENCES } from '#features/talk/api.ts';
import {
  CLOSES,
  mayRest,
  nextRest,
  OPENS,
  REASONS,
  Rest,
  resting,
  UNTIL,
  watched,
  type RestData,
} from './api.ts';

/**
 * Where the day is watched from while it goes by, in the camp's own axes with y above the pad: over the tents, with the
 * range behind them, where the sun and the moon come past. It glides from the one to the other meanwhile.
 */
const FROM = { x: -42.4, y: 7.3, z: -4.2 };
const ALONG = { x: -41.1, y: 7.8, z: -8.4 };
const TO = { x: 21.2, y: 10.5, z: 4.4 };
const LENS = 54;

const go = (world: World, stage: RestData['stage']): void => {
  const s = world.state(Rest);
  s.stage = stage;
  s.since = world.time;
};

/** What happens while nobody can see it. */
const dark = (world: World): void => {
  const p = playerCraft(world);
  if (!p) return;
  // The blades have stopped long ago by the time anybody looks again.
  p.craft.rotor.speed = 0;
  setEngine(world, p.entity, p.craft, 'off');
};

const naps = (world: World, { until }: RestData): boolean => world.content(REASONS).get(until)?.nap === true;

const run = (world: World): void => {
  const s = world.state(Rest);
  const gone = world.time - s.since;
  if (s.stage === 'nods' && gone >= CLOSES) {
    dark(world);
    const { until, hour, hours } = nextRest(world);
    s.until = until;
    go(world, 'sleeps');
    quiet(world, 60);
    passTo(world, hour, watched(hours));
  } else if (s.stage === 'sleeps' && gone >= OPENS && naps(world, s) && wanted(world)) {
    s.called = true;
    arrive(world, true);
  } else if (s.stage === 'stirs' && gone >= CLOSES) {
    go(world, 'wakes');
    // Coffee first, unless somebody is waiting.
    quiet(world, s.called ? 4 : 9);
    world.emit('rest:over', {
      until: s.until,
      hour: hourOf(world),
      mended: s.mended,
      called: s.called,
    });
  } else if (s.stage === 'wakes' && gone >= OPENS) go(world, 'up');
};

/** Conditions for what is said to somebody who gets up at about the time they meant to. */
const [atDawn, atDusk] = [between(4.5, 10), between(15.5, 20)];
const morning = (world: World, e: GameEvents['rest:over']): boolean => e.until === 'morning' && atDawn(world);
const evening = (world: World, e: GameEvents['rest:over']): boolean => e.until === 'evening' && atDusk(world);

/** Lying down at the camp until the light is good, or until morning. Hours go by like seconds, and the valley goes on. */
export default defineSim({
  id: 'rest',
  requires: ['clock', 'dagny', 'flight', 'jobs', 'larkspur', 'mend', 'outfit', 'people', 'talk'],
  states: [Rest],
  systems: [{ id: 'rest.run', phase: 'story', every: 0.05, run }],
  commands: {
    'rest:begin'(_, world) {
      if (!mayRest(world)) return;
      const s = world.state(Rest);
      s.mended = 0;
      s.called = false;
      go(world, 'nods');
    },
    'rest:stop': (_, world) => arrive(world, true),
  },
  on: {
    'clock:passed'(_, world) {
      if (world.state(Rest).stage === 'sleeps') go(world, 'stirs');
    },
    'mend:end'({ cost }, world) {
      if (resting(world)) world.state(Rest).mended = cost;
    },
    // Nobody sleeps through that.
    'flight:engine'({ state }, world) {
      if (state === 'starting' && resting(world)) arrive(world, true);
    },
  },
  content: [
    REASONS.entry('evening', { hour: UNTIL.evening, hint: 'rest.hint.evening', nap: true }),
    REASONS.entry('morning', { hour: UNTIL.morning, hint: 'rest.hint.morning' }),
    SHOTS.entry('rest', (world) => {
      const { stage } = world.state(Rest);
      if (stage !== 'sleeps' && stage !== 'stirs') return undefined;
      const camp = world.define(PLACES, HOME);
      const ground = camp.site.level?.ground ?? 0;
      const { rush, since } = world.state(Clock);
      const k = rush ? (world.time - since) / rush.lasts : 1;
      const spot = (a: typeof FROM, b = a): { x: number; y: number; z: number } => ({
        ...fromSite(camp, lerp(a.x, b.x, k), lerp(a.z, b.z, k)),
        y: ground + lerp(a.y, b.y, k),
      });
      return { at: spot(FROM, ALONG), to: spot(TO), lens: LENS };
    }),
    // Nobody talks to somebody who sleeps.
    SILENCES.entry('rest', {
      when: (world) => resting(world) && world.state(Rest).stage !== 'wakes',
      but: 'rest.',
    }),

    remark('rest.early', { on: 'rest:over', who: 'dagny', ways: 3, after: 0.6 }),
    remark('rest.morning', { on: 'rest:over', who: 'dagny', ways: 4, when: [morning], after: 0.6 }),
    remark('rest.morning.first', { on: 'rest:over', who: 'dagny', when: [morning], once: true, after: 0.6 }),
    remark('rest.evening', { on: 'rest:over', who: 'dagny', ways: 4, when: [evening], after: 0.6 }),
    remark('rest.called', {
      on: 'rest:over',
      who: 'dagny',
      ways: 4,
      when: [(_, e) => e.called, () => true],
      after: 0.6,
    }),
    remark('rest.mended', {
      on: 'rest:over',
      who: 'dagny',
      ways: 2,
      // Before anything about the time of day.
      when: [(_, e) => e.mended > 0, () => true, () => true],
      after: 0.6,
      params: (_, e) => ({ cost: e.mended }),
    }),
  ],
});
