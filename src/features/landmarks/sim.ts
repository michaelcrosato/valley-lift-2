import { defineSim, type World } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import '#features/player/api.ts';
import { Here, LANDMARKS } from './api.ts';

/** You leave a landmark a little further out than you came in, so nobody hovers on the line. */
const SLACK = 1.08;
const HIGHER = 8;

const watch = (world: World): void => {
  const p = playerCraft(world);
  if (!p || p.craft.wrecked) return;
  const { x, y, z } = world.need(p.entity, Body).p;
  const here = world.state(Here);
  for (const [id, l] of world.content(LANDMARKS)) {
    const at = here.indexOf(id);
    const was = at >= 0;
    const far = Math.hypot(l.x - x, l.z - z);
    const is = far < l.radius * (was ? SLACK : 1) && y < (l.below ?? Infinity) + (was ? HIGHER : 0);
    if (is === was) continue;
    if (is) here.push(id);
    else here.splice(at, 1);
    world.emit(is ? 'landmark:in' : 'landmark:out', { id, craft: p.entity });
  }
};

export default defineSim({
  id: 'landmarks',
  requires: ['flight', 'physics'],
  states: [Here],
  systems: [{ id: 'landmarks.watch', phase: 'react', every: 0.25, run: watch }],
  on: {
    // A machine that was carried home did not fly out of anywhere.
    'player:ready': (_, world) => void world.state(Here).splice(0),
  },
});
