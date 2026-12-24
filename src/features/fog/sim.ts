import { clamp01, defineSim, smoothstep, type World } from '#kernel/index.ts';
import { hoursAt } from '#features/clock/api.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { HAZE } from '#features/weather/api.ts';
import { Fog, fogAt, fogDepth, HOLE, HOLES, lie, THICK, type Hole } from './api.ts';
import { riverOver } from '#world/river.ts';

const EVERY = 0.25;
/** Seconds in which a rotor in a hover opens a hole all the way, and in which it closes when left alone. */
const OPENS = 13;
const CLOSES = 75;
/** How far down the blast from a rotor still stirs, in metres below it. */
const REACHES = 38;

/** Lets every rotor that stands still over the fog work on it. */
const stirred = (world: World, holes: Hole[], deep: number): Hole[] => {
  const ground = world.use(Ground);
  const left = holes.map((h) => ({ ...h, open: h.open - EVERY / CLOSES }));
  for (const [e, craft] of world.query(Craft)) {
    const { blow, landed } = craft.read;
    if (blow < 0.2 && !landed) continue;
    const { p } = world.need(e, Body);
    const land = ground.top(p.x, p.z);
    const thick = riverOver(p.x, p.z) + deep * lie(p.x, p.z) - land;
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

export default defineSim({
  id: 'fog',
  requires: ['weather', 'clock', 'showers', 'ground', 'physics', 'flight'],
  states: [Fog],
  content: [HAZE.entry('fog', (world, at) => THICK * fogAt(world, at))],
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
