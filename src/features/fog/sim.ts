import { clamp01, defineSim, smoothstep, type World } from '#kernel/index.ts';
import { between, dayOf, HOUR, hoursAt } from '#features/clock/api.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt } from '#features/places/api.ts';
import { REASONS } from '#features/rest/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { HAZE } from '#features/weather/api.ts';
import { FOG_TAKES, fogLevel, HOLE, HOLES } from '#world/weather.ts';
import { blind, Fog, fogAt, fogDepth, foggy, fogTop, type Opening } from './api.ts';

const EVERY = 0.25;
/** Seconds in which a rotor in a hover opens a hole all the way, and in which it closes when left alone. */
const OPENS = 13;
const CLOSES = 75;
/** How far down the blast from a rotor still stirs, in metres below it. */
const REACHES = 38;

/** Lets every rotor that stands still over the fog work on it. */
const stirred = (world: World, holes: Opening[], deep: number): Opening[] => {
  const ground = world.use(Ground);
  const left = holes.map((h) => ({ ...h, open: h.open - EVERY / CLOSES }));
  for (const [e, craft] of world.query(Craft)) {
    const { blow, landed } = craft.read;
    if (blow < 0.2 && !landed) continue;
    const { p } = world.need(e, Body);
    const land = ground.top(p.x, p.z);
    const thick = fogLevel(deep, [], p.x, p.z) - land;
    if (thick <= 0) continue;
    // From high above it only strokes the top. Down in it, or on the ground, it has the whole of it to push away.
    const over = p.y - (land + thick);
    const works = blow * smoothstep(REACHES, 6, over);
    if (works <= 0.01) continue;
    let hole = left.find((h) => Math.hypot(h.x - p.x, h.z - p.z) < HOLE.open);
    if (!hole) left.push((hole = { x: p.x, z: p.z, open: 0, deep: thick }));
    hole.open = clamp01(hole.open + EVERY * (works / OPENS + 1 / CLOSES));
    hole.deep = thick;
    // It goes along with whoever makes it, but not as fast.
    const along = 1 - Math.exp(-EVERY / 5);
    hole.x += (p.x - hole.x) * along;
    hole.z += (p.z - hole.z) * along;
  }
  return left
    .filter((h) => h.open > 0)
    .sort((a, b) => b.open - a.open)
    .slice(0, HOLES);
};

/** The hour at which the camp has come out of it, and it lies along the river like a second one. */
const LIFTS = 8.7;
/** On the pad at home in the thick of it, some time after getting up. */
const waking = between(5, 8.2);
const atCamp = (world: World): boolean => playerAt(world)?.place === HOME && blind(world, HOME);
const down = (world: World): boolean => playerAt(world)?.craft.read.landed === true;
const gone = (world: World): boolean => !foggy(world);
/** In the air over the thick of it, close enough to want to touch it. */
const over = (world: World): boolean => {
  const you = playerAt(world);
  if (!you || you.craft.wrecked || you.craft.read.landed || !foggy(world)) return false;
  const top = fogTop(world, you.x, you.z) ?? -Infinity;
  return you.y > top + 4 && you.y < top + 90 && top > world.use(Ground).height(you.x, you.z) + 14;
};

export default defineSim({
  id: 'fog',
  requires: ['weather', 'clock', 'showers', 'ground', 'physics', 'flight'],
  states: [Fog],
  content: [
    HAZE.entry('fog', (world, at) => FOG_TAKES * fogAt(world, at)),
    REASONS.entry('fog', { hour: LIFTS, hint: 'fog.rest', when: foggy }),
    remark('fog.gone', { on: 'rest:over', who: 'dagny', ways: 2, when: [(_, e) => e.until === 'fog', gone] }),

    remark('fog.camp', {
      on: 'watch',
      who: 'dagny',
      when: [atCamp, down, waking, unsaid('fog.camp')],
      once: true,
      after: 2.5,
      urgency: 'chat',
    }),
    remark('fog.camp.again', {
      on: 'watch',
      who: 'dagny',
      ways: 2,
      // On another day than the first time.
      when: [atCamp, down, waking, said('fog.camp', 5 * HOUR)],
      once: dayOf,
      after: 2.5,
      urgency: 'chat',
    }),
    remark('fog.above', { on: 'watch', who: 'dagny', when: [over], once: true, after: 1.5 }),
  ],
  systems: [
    {
      id: 'fog.lie',
      phase: 'sense',
      every: EVERY,
      run(world) {
        const s = world.state(Fog);
        s.deep = s.held ?? fogDepth(hoursAt(world), world.seed);
        s.holes = s.deep > 0 ? stirred(world, s.holes, s.deep) : [];
      },
    },
  ],
  commands: {
    'fog:hold': ({ deep }, world) => {
      const s = world.state(Fog);
      s.held = deep;
      s.deep = deep ?? fogDepth(hoursAt(world), world.seed);
      s.holes = [];
    },
  },
});
