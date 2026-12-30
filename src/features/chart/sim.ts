import { defineSim, vec3, type Entity, type GameEvents, type World } from '#kernel/index.ts';
import { dayOf, hoursAt, isDark } from '#features/clock/api.ts';
import { mine, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import '#features/player/api.ts';
import { remark } from '#features/talk/api.ts';
import '#features/telegraph/api.ts';
import { sightAt, sightBetween, windAt } from '#features/weather/api.ts';
import { Chart, draw, isDrawn, middleOf, reachable, shareOf, SQUARE, squareAt, type Note } from './api.ts';
import { free, reachFrom } from './look.ts';

/** Seconds between two looks out of the window. Each takes in a quarter of the squares. */
const EVERY = 0.25;
const QUARTERS = 4;
/** Whoever sees less far than this does not know where they are, and does again from the second on. Metres. */
const LOST = 260;
const FOUND = 420;
/** How much less far one sees the land at night. */
const DARK = 0.4;
/** The eyes of a pilot, metres above the middle of the helicopter. */
const EYES = 0.6;
/** Metres between two notes about the same thing, and how many of each fit on the paper. */
const APART = 500;
const FIT = 12;
/** Hundredths of the valley at which there is something to say about it. */
const MARKS = [8, 20, 40, 60, 80, 97];

const eye = vec3();
const spot = vec3();
const air = vec3();

/** Draws what can be seen from here and is not on the paper yet. */
const observe = (world: World, up: number): void => {
  const c = world.state(Chart);
  const { terrain } = world.use(Ground);
  const reach = Math.min(reachFrom(up) * (isDark(world) ? DARK : 1), sightAt(world, eye) * 0.6);
  c.turn = (c.turn + 1) % QUARTERS;
  const before = Math.floor(shareOf(c) * 100);
  const [i0, i1] = [squareAt(eye.x - reach), squareAt(eye.x + reach)];
  const [j0, j1] = [squareAt(eye.z - reach), squareAt(eye.z + reach)];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      if ((i + 2 * (j % 2)) % QUARTERS !== c.turn || isDrawn(c, i, j)) continue;
      const [x, z] = [middleOf(i), middleOf(j)];
      const far = Math.hypot(x - eye.x, z - eye.z);
      if (far > reach) continue;
      // What one stands on one sees, whatever is around.
      if (far > SQUARE) {
        if (!free(terrain.height, eye, x, z)) continue;
        spot.x = x;
        spot.y = terrain.height(x, z) + 4;
        spot.z = z;
        if (sightBetween(world, eye, spot) < far * 1.3) continue;
      }
      if (draw(c, i, j) && reachable(i, j)) c.count++;
    }
  const now = Math.floor(shareOf(c) * 100);
  for (const percent of MARKS) if (before < percent && now >= percent) world.emit('chart:grown', { percent });
};

const jot = (world: World, what: Note['what'], x: number, z: number): void => {
  const { notes } = world.state(Chart);
  if (notes.some((n) => n.what === what && Math.hypot(n.x - x, n.z - z) < APART)) return;
  notes.push({ what, x, z, day: dayOf(world) });
  const same = notes.filter((n) => n.what === what);
  if (same.length > FIT) notes.splice(notes.indexOf(same[0]!), 1);
};

/** Keeps a finger on the paper: where you are, or, in the thick of it, where you must be. */
const follow = (world: World, craft: Entity, { read }: CraftData, down: boolean): void => {
  const c = world.state(Chart);
  const { sure, reckoned } = c;
  // Whoever lands beside people is told where that is.
  if (!sure || down || sightAt(world, eye) > (reckoned ? FOUND : LOST)) {
    c.sure = { x: eye.x, z: eye.z, heading: read.heading, at: hoursAt(world) };
    c.reckoned = null;
    if (!sure || !reckoned) return;
    jot(world, 'fog', sure.x, sure.z);
    const off = Math.hypot(reckoned.x - eye.x, reckoned.z - eye.z);
    world.emit('chart:found', { craft, after: world.time - c.since, off });
    return;
  }
  if (!reckoned) {
    c.reckoned = { x: sure.x, z: sure.z };
    c.since = world.time;
    world.emit('chart:lost', { craft });
    return;
  }
  // Over the ground a helicopter goes with the wind, and nothing on board says so.
  const { v } = world.need(craft, Body);
  windAt(air, world, eye);
  c.reckoned = { x: reckoned.x + (v.x - air.x) * EVERY, z: reckoned.z + (v.z - air.z) * EVERY };
};

const look = (world: World): void => {
  const you = playerAt(world);
  if (!you || you.craft.wrecked) return;
  const { read } = you.craft;
  Object.assign(eye, { x: you.x, y: you.y + EYES, z: you.z });
  observe(world, you.y - world.use(Ground).top(you.x, you.z));
  follow(world, you.entity, you.craft, read.landed && you.place !== undefined);
};

type Found = GameEvents['chart:found'];
/** Long enough to have wondered. */
const strayed = (_: World, e: Found): boolean => e.after > 25;
const grown =
  (percent: number) =>
  (_: World, e: GameEvents['chart:grown']): boolean =>
    e.percent === percent;
const idle = { who: 'dagny', once: true, after: 4, urgency: 'chat' } as const;

/** The pilot draws what they see on the back of a feed bill, and that is the only map of the valley there is. */
export default defineSim({
  id: 'chart',
  requires: [
    ...['clock', 'dagny', 'flight', 'ground', 'larkspur', 'physics', 'places', 'player'],
    ...['talk', 'telegraph', 'weather'],
  ],
  states: [Chart],
  systems: [{ id: 'chart.look', phase: 'story', every: EVERY, run: look }],
  commands: {
    'chart:look'(_, world) {
      const c = world.state(Chart);
      if (c.looked) return;
      c.looked = true;
      world.emit('chart:looked', { percent: Math.floor(shareOf(c) * 100) });
    },
  },
  on: {
    'flight:crash'({ craft }, world) {
      if (!mine(world, { craft })) return;
      const { p } = world.need(craft, Body);
      jot(world, 'crash', p.x, p.z);
    },
    'telegraph:caught'({ craft, x, z }, world) {
      if (mine(world, { craft })) jot(world, 'wire', x, z);
    },
    // Whoever has been brought home knows where that is.
    'player:ready'(_, world) {
      Object.assign(world.state(Chart), { sure: null, reckoned: null });
    },
  },
  content: [
    remark('chart.looked', { on: 'chart:looked', who: 'dagny', once: true, after: 1.5, urgency: 'chat' }),
    remark('chart.grown.8', { on: 'chart:grown', ...idle, when: [grown(8)] }),
    remark('chart.grown.20', { on: 'chart:grown', ...idle, when: [grown(20)] }),
    remark('chart.grown.40', { on: 'chart:grown', ...idle, when: [grown(40)] }),
    remark('chart.grown.60', { on: 'chart:grown', ...idle, when: [grown(60)] }),
    remark('chart.grown.80', { on: 'chart:grown', ...idle, when: [grown(80)] }),
    remark('chart.grown.97', { on: 'chart:grown', ...idle, when: [grown(97)] }),
    remark('chart.found.near', {
      on: 'chart:found',
      who: 'dagny',
      ways: 2,
      every: 600,
      after: 2,
      urgency: 'chat',
      when: [mine, strayed, (_, e) => e.off < 150],
    }),
    remark('chart.found.far', {
      on: 'chart:found',
      who: 'dagny',
      ways: 2,
      every: 600,
      after: 2,
      urgency: 'chat',
      when: [mine, strayed, (_, e) => e.off >= 150],
    }),
  ],
});
