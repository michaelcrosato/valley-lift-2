import { defineSim, defineState, type World } from '#kernel/index.ts';
import '#features/cargo/api.ts';
import { AIRFRAMES, playerCraft } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import '#features/narrows/api.ts';
import { Outfit } from '#features/outfit/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt, PLACES } from '#features/places/api.ts';
import { RECOVERY } from '#features/player/api.ts';
import { say, SPEAKERS, type Params, type Urgency } from '#features/radio/api.ts';

/** What has been said, and what is waiting to be said. */
interface StoryData {
  told: Record<string, number>;
  later: { at: number; who: string; line: string; params: Params; urgency: Urgency }[];
}
const Story = defineState<StoryData>('story', () => ({ told: {}, later: [] }));

/** True the first time it is asked about something, or again after `every` seconds. */
const once = (world: World, id: string, every = Infinity): boolean => {
  const { told } = world.state(Story);
  const last = told[id];
  if (last !== undefined && world.time - last < every) return false;
  told[id] = world.time;
  return true;
};

const later = (
  world: World,
  wait: number,
  who: string,
  line: string,
  params: Params = {},
  urgency: Urgency = 'next',
): void => {
  world.state(Story).later.push({ at: world.time + wait, who, line, params, urgency });
};

/** One of several ways to say a thing, never the same one twice running. */
const vary = (world: World, line: string, ways: number): string => {
  const { told } = world.state(Story);
  const last = told[`way ${line}`] ?? -1;
  let n = world.rng('story').int(0, ways - 1);
  if (n === last) n = (n + 1) % ways;
  told[`way ${line}`] = n;
  return `${line}.${n + 1}`;
};

const flownBefore = (world: World): boolean => world.state(Jobs).done.length > 0;

/** Things Dagny notices because she keeps an eye on you, not because something happened. */
const watch = (world: World): void => {
  const s = world.state(Story);
  const due = s.later.filter((l) => l.at <= world.time);
  if (due.length > 0) {
    s.later = s.later.filter((l) => l.at > world.time);
    for (const l of due) say(world, l.who, l.line, l.params, l.urgency);
  }
  const p = playerCraft(world);
  if (!p || p.craft.wrecked) return;
  const { craft, entity } = p;
  const { read } = craft;
  const { active } = world.state(Jobs);

  if (read.vortex > 0.55 && read.height > 6 && once(world, 'vortex', 25))
    say(world, 'dagny', 'story.warn.vortex', {}, 'now');
  else if (read.torque > 1.06 && craft.assist !== 'full' && once(world, 'torque', 45))
    say(world, 'dagny', 'story.warn.torque', {}, 'chat');
  const fuel = craft.fuel / world.define(AIRFRAMES, craft.airframe).fuelMax;
  if (fuel < 0.16 && !read.landed && once(world, 'fuel', 120)) say(world, 'dagny', 'story.warn.fuel');

  if (!active) return;
  const goal = world.define(PLACES, active.to);
  const at = world.need(entity, Body).p;
  const left = Math.hypot(goal.x - at.x, goal.z - at.z);
  if (active.stage === 'fly') {
    if (left < 1150 && once(world, `near ${active.id}`))
      say(world, 'dagny', flownBefore(world) ? 'story.fly.near.again' : 'story.fly.near');
    if (left < 420 && read.speed > 24 && once(world, `slow ${active.id}`))
      say(world, 'dagny', flownBefore(world) ? 'story.fly.slow.again' : 'story.fly.slow');
  }
  if (active.stage === 'load' && craft.engine === 'off' && once(world, 'nag', 40)) {
    // The first time through is the reminder being armed, not said.
    if ((s.told.nagged ?? 0) > 0) say(world, 'dagny', 'story.load.nag');
    s.told.nagged = 1;
  }
};

export default defineSim({
  id: 'story',
  requires: ['jobs', 'radio', 'player', 'narrows', 'supply'],
  states: [Story],
  content: [
    SPEAKERS.entry('dagny', { name: 'story.dagny.name', role: 'story.dagny.role', pitch: 1, pace: 1 }),
    SPEAKERS.entry('maren', {
      name: 'story.maren.name',
      role: 'story.maren.role',
      faction: 'hands',
      pitch: 1.12,
      pace: 0.92,
    }),
  ],
  systems: [{ id: 'story.watch', phase: 'story', every: 0.25, run: watch }],
  on: {
    'player:ready'({ again }, world) {
      if (again) {
        later(world, 1, 'dagny', vary(world, 'story.crash.home', 2), { cost: RECOVERY });
        return;
      }
      later(world, 2, 'dagny', 'story.intro.radio');
      later(world, 2.1, 'dagny', 'story.intro.tents');
      later(world, 2.2, 'dagny', 'story.intro.job');
    },
    'jobs:offered'({ job }, world) {
      if (flownBefore(world)) say(world, 'dagny', vary(world, 'story.offer', 3), job.params);
    },
    'jobs:accepted'(_, world) {
      say(world, 'dagny', flownBefore(world) ? vary(world, 'story.take', 3) : 'story.take.first');
    },
    'jobs:stage'({ stage, before }, world) {
      if (stage === 'fly' && before === 'load') {
        const heavy = playerCraft(world)?.craft.load ?? 0;
        say(world, 'dagny', flownBefore(world) ? vary(world, 'story.loaded', 2) : 'story.loaded.first', {
          kg: heavy,
        });
      }
    },
    'flight:engine'({ craft, state }, world) {
      if (playerCraft(world)?.entity === craft && state === 'running' && once(world, 'running'))
        say(world, 'dagny', 'story.engine', {}, 'chat');
    },
    'flight:liftoff'({ craft }, world) {
      const p = playerCraft(world);
      if (p?.entity !== craft) return;
      const { active } = world.state(Jobs);
      const at = world.need(craft, Body).p;
      const home = placeAt(world, at.x, at.z) === 'larkspur';
      if (active?.stage === 'fly' && home && once(world, `up ${active.id}`))
        later(world, 2.5, 'dagny', flownBefore(world) ? vary(world, 'story.up', 2) : 'story.up.first');
    },
    'narrows:in'(_, world) {
      const { active } = world.state(Jobs);
      if (active && once(world, 'bridge')) say(world, 'dagny', 'story.narrows.bridge');
    },
    'narrows:out'(_, world) {
      if (world.state(Jobs).active && once(world, 'guns'))
        later(world, 1, 'dagny', 'story.narrows.guns', {}, 'chat');
    },
    'flight:touchdown'({ craft, grade }, world) {
      const p = playerCraft(world);
      if (p?.entity !== craft || p.craft.wrecked) return;
      const { active } = world.state(Jobs);
      const at = world.need(craft, Body).p;
      const place = placeAt(world, at.x, at.z);
      if (!place || p.craft.read.airborneFor < 8) return;
      if (active && place === active.to)
        say(world, 'dagny', vary(world, `story.down.${grade}`, 2), {}, grade === 'hard' ? 'now' : 'next');
      else if (
        place === 'larkspur' &&
        !active &&
        flownBefore(world) &&
        once(world, `home ${world.state(Jobs).done.length}`)
      )
        later(world, 1.2, 'dagny', vary(world, 'story.home', 3), { money: world.state(Outfit).money });
    },
    'cargo:hurt'({ craft }, world) {
      if (playerCraft(world)?.craft.wrecked === false && playerCraft(world)?.entity === craft)
        later(world, 0.6, 'dagny', 'story.cargo.hurt', {}, 'chat');
    },
    'cargo:moving'({ way, place }, world) {
      const { active } = world.state(Jobs);
      if (way === 'out' && active?.to === place && once(world, `hello ${active.id}`))
        say(
          world,
          'maren',
          flownBefore(world) ? vary(world, 'story.maren.hello', 3) : 'story.maren.hello.first',
        );
    },
    'jobs:paid'({ slip }, world) {
      const first = slip.job.id === 1 || world.state(Jobs).done.length === 1;
      const good = slip.total >= slip.job.pay;
      say(world, 'maren', first ? 'story.maren.thanks.first' : vary(world, 'story.maren.thanks', 3));
      later(
        world,
        1,
        'dagny',
        first ? 'story.paid.first' : good ? vary(world, 'story.paid', 3) : 'story.paid.poor',
        {
          total: slip.total,
        },
      );
    },
    'jobs:failed'({ why }, world) {
      if (why === 'dropped') say(world, 'dagny', 'story.dropped');
    },
    'flight:crash'({ craft, cause }, world) {
      if (playerCraft(world)?.entity !== craft) return;
      world.state(Story).later = [];
      later(world, 0.9, 'dagny', cause === 'water' ? 'story.crash.water' : 'story.crash.now', {}, 'now');
    },
  },
});
