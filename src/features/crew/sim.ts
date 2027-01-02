import { defineSim, type World } from '#kernel/index.ts';
import '#features/bicycle/api.ts';
import '#features/casper/api.ts';
import { dayOf } from '#features/clock/api.ts';
import { Hanging, mine, playerCraft } from '#features/flight/api.ts';
import '#features/ground/api.ts';
import '#features/hook/api.ts';
import '#features/lamps/api.ts';
import '#features/landmarks/api.ts';
import { book } from '#features/outfit/api.ts';
import { Crew, HE, newEyes, WAGE } from './api.ts';
import { calledOut, looksDown } from './calls.ts';
import { fetched, gotOut, keeps } from './keep.ts';
import { OFFERS, remarks } from './remarks.ts';

/** For less than this nobody asks to be paid, cr. */
const WORTH = 2 * WAGE;

const eyes = (world: World): void => {
  const you = playerCraft(world);
  if (you) looksDown(world, you.entity);
};

/**
 * Casper Teske kept a lookout from the door of a granary for two years, and nothing ever came. Now he does it from yours: he
 * sits in it with his boots over the skid, says how many metres there are left under you, and how far you are off the mark.
 */
export default defineSim({
  id: 'crew',
  requires: [
    ...['bicycle', 'casper', 'clock', 'flight', 'ground', 'hook', 'jobs', 'lamps', 'landmarks'],
    ...['larkspur', 'narrows', 'net', 'oil', 'outfit', 'people', 'physics', 'places', 'radio'],
    ...['showers', 'sorrel', 'talk'],
  ],
  states: [Crew],
  content: remarks,
  systems: [
    { id: 'crew.keep', phase: 'decide', every: 0.1, run: keeps },
    { id: 'crew.eyes', phase: 'react', every: 0.1, run: eyes },
  ],
  commands: {
    'crew:along'({ along }, world) {
      const s = world.state(Crew);
      if (!s.hired || s.stays === !along) return;
      s.stays = !along;
      // He comes at once, also if the engine is off.
      if (along) s.since = world.time;
      world.emit('crew:told', { along });
    },
  },
  on: {
    'radio:answered'({ id, answer }, world) {
      if (!OFFERS.some((o) => o === id)) return;
      const s = world.state(Crew);
      if (answer === 'yes') Object.assign(s, { hired: true, stays: false, since: world.time });
      else s.asked = dayOf(world);
    },
    'people:boarded'({ who }, world) {
      if (who !== HE) return;
      const s = world.state(Crew);
      Object.assign(s, { moved: world.time, eyes: newEyes() });
    },
    'people:left'({ who, place }, world) {
      if (who === HE && world.state(Crew).hired) gotOut(world, place);
    },
    'flight:crash'(e, world) {
      if (mine(world, e)) fetched(world);
    },
    'flight:touchdown'(e, world) {
      if (!mine(world, e) || e.aloft < 1 || world.has(e.craft, Hanging)) return;
      calledOut(world, e.craft, e.grade === 'hard' ? 'crew.call.ow' : 'crew.call.down');
    },
    'hook:lifted'({ craft }, world) {
      calledOut(world, craft, 'crew.call.up');
    },
    'hook:set'(_, world) {
      const you = playerCraft(world);
      if (you && world.has(you.entity, Hanging)) calledOut(world, you.entity, 'crew.call.stands');
    },
    'jobs:paid'({ slip }, world) {
      const s = world.state(Crew);
      const { id } = slip.job;
      const worked = s.hired && s.job === id && slip.total >= WORTH;
      s.job = null;
      if (!worked) return;
      book(world, -WAGE, 'crew.ledger');
      world.emit('crew:paid', { job: id });
    },
  },
});
