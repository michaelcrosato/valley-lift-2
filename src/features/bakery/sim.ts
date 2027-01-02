import { defineSim, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { dayOf, hourOf, rushing } from '#features/clock/api.ts';
import { idle } from '#features/jobs/api.ts';
import { ERRANDS } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Bakery, burns } from './api.ts';
import { catchUp } from './hours.ts';
import { errand, lineUp, serve, takeHome } from './line.ts';
import { MORNING } from './oven.ts';
import { remarks } from './remarks.ts';
import { far, hear, TOWN } from './town.ts';
import { bake, shift } from './work.ts';

/** Hours after he would have lit it by which everybody has noticed that he has not. */
const NOTICED = 0.6;
/**
 * From a parked helicopter with nothing left to do one walks over to the hatch, if it is no further off than this, metres.
 * One stands here, in the axes of the town, where the queue does not have its back to one, and looks there.
 */
const NEAR = 60;
const FROM = { x: 12.77, z: 17.48 };
const LOOK = { x: 15.55, z: 22.2 };

const run = (world: World): void => {
  if (rushing(world)) return;
  const s = world.state(Bakery);
  bake(world, s);
  lineUp(world, s);
  serve(world, s);
  takeHome(world, s);
  const day = dayOf(world);
  if (!s.batch || s.bare >= day || hourOf(world) < MORNING + NOTICED) return;
  s.bare = day;
  if (Math.floor(s.batch.lit / 24) + 1 < day) world.emit('bakery:bare', { day });
};

/** Oleg bakes for Sorrel when there is flour. Then there is smoke over his roof, and people stand at his hatch. */
export default defineSim({
  id: 'bakery',
  requires: [
    'cargo',
    'clock',
    'flight',
    'fog',
    'ground',
    'jobs',
    'landmarks',
    'net',
    'outfit',
    'people',
    'physics',
    'places',
    'sorrel',
    'stock',
    'talk',
    'weather',
  ],
  states: [Bakery],
  content: [
    ...remarks,
    ERRANDS.entry('bakery', (world, p) => {
      const s = world.state(Bakery);
      return shift(world, s, p) ?? errand(world, s, p);
    }),
    SIGHTS.entry('bakery', (world, craft) => {
      const s = world.state(Bakery);
      if (!idle(world) || !(s.open || s.line.length > 0 || burns(world) > 0.5)) return undefined;
      const place = world.define(PLACES, TOWN);
      const at = fromSite(place, LOOK.x, LOOK.z);
      if (far(world.need(craft, Body).p, at) > NEAR) return undefined;
      return { ...at, from: fromSite(place, FROM.x, FROM.z), idle: true };
    }),
  ],
  systems: [{ id: 'bakery.day', phase: 'decide', every: 0.25, run }],
  on: {
    'stock:in'({ place, kind }, world) {
      if (place === TOWN && kind === 'flour') hear(world, world.state(Bakery));
    },
    'clock:passed'({ hours }, world) {
      catchUp(world, world.state(Bakery), hours);
    },
  },
});
