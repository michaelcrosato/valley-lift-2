import { defineSim, defineState, smoothstep, vec3, type World } from '#kernel/index.ts';
import { WORLD_SIZE } from '#world/layout.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body, centreOf, push } from '#features/physics/api.ts';
import { say } from '#features/radio/api.ts';

/** Metres from the middle of the map where Dagny calls you back, and where the wind takes over. */
const WARN = WORLD_SIZE / 2 - 700;
const EDGE = WORLD_SIZE / 2 - 350;

const f = vec3();
const c = vec3();

/** Past the edge of what has been built, a wall of wind turns you round. */
const hold = (world: World): void => {
  const p = playerCraft(world);
  if (!p) return;
  const b = world.need(p.entity, Body);
  const lean = (v: number): number => -Math.sign(v) * smoothstep(EDGE, EDGE + 220, Math.abs(v)) * b.mass * 14;
  f.x = lean(b.p.x);
  f.z = lean(b.p.z);
  if (f.x !== 0 || f.z !== 0) push(b, f, centreOf(c, b));
};

/** When Dagny last called you back. */
const Border = defineState('border', () => ({ warned: -1000 }));

const warn = (world: World): void => {
  const p = playerCraft(world);
  if (!p) return;
  const { x, z } = world.need(p.entity, Body).p;
  if (Math.max(Math.abs(x), Math.abs(z)) < WARN) return;
  const s = world.state(Border);
  if (world.time - s.warned < 30) return;
  s.warned = world.time;
  say(world, 'dagny', 'border.back');
};

export default defineSim({
  id: 'border',
  requires: ['flight', 'radio'],
  states: [Border],
  systems: [
    { id: 'border.hold', phase: 'push', run: hold },
    { id: 'border.warn', phase: 'story', every: 1, run: warn },
  ],
});
