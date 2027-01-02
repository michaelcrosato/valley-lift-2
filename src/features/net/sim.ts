import { defineSim } from '#kernel/index.ts';
import { HOME } from '#features/outfit/api.ts';
import { Net } from './api.ts';

export default defineSim({
  id: 'net',
  requires: ['outfit'],
  states: [Net],
  milestones: ['net:joined'],
  start(world) {
    // Your own camp has a radio, whatever else it lacks.
    world.state(Net).on.push(HOME);
  },
});
