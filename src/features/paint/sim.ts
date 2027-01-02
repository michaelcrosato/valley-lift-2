import { defineSim, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { depot, Hold, OPEN, removeCrates } from '#features/cargo/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { TEASEL } from '#features/teasel/api.ts';
import { Painted, Stains } from './api.ts';
import { EMPTY, holdOff, paints, standing } from './brush.ts';
import { kindOf, paintIn, PAINTS, vessel } from './dyes.ts';
import { spills } from './floor.ts';
import { remarks } from './remarks.ts';
import { buys } from './sale.ts';

/** An empty tub is gone when nobody has looked for a while. From so far off nobody does, metres. */
const UNSEEN = 420;
/** Seconds for which nobody rings up while there is a tub behind the seats: whatever they want would stand in it. */
const ALONE = 15;

const tidy = (world: World): void => {
  const you = playerAt(world);
  if (!you) return;
  if (world.get(you.entity, Hold)?.crates.some((c) => paintIn(c.kind) && c.condition > EMPTY))
    holdOff(world, ALONE);
  const { x, z } = world.define(PLACES, HOME);
  if (Math.hypot(you.x - x, you.z - z) < UNSEEN) return;
  const empty = depot(world, HOME).filter((c) => paintIn(c.kind) && c.condition <= EMPTY);
  if (empty.length > 0)
    removeCrates(
      world,
      empty.map((c) => c.id),
    );
};

/**
 * Paint for your helicopter, out of Luka's vats. He sells it by the tub, and the tub has no lid: what goes over the rim on the
 * way home stays on the floor of your cabin. What is left of it Dagny paints over the olive of the works, from the nose
 * back, and it goes as far as it goes.
 */
export default defineSim({
  id: 'paint',
  requires: [
    ...['cargo', 'clock', 'flight', 'fog', 'heron', 'jobs', 'landmarks', 'larkspur', 'mend', 'net', 'outfit'],
    ...['people', 'physics', 'places', 'player', 'rest', 'showers', 'sorrel', 'talk', 'teasel'],
  ],
  states: [Painted],
  components: [Stains],
  content: [
    ...PAINTS.map((paint) => OPEN.entry(kindOf(paint), vessel(paint))),
    SIGHTS.entry('paint', (world, craft) => {
      const at = standing(world, craft);
      return at && { ...at, idle: true as const };
    }),
    ...remarks,
  ],
  systems: [
    { id: 'paint.brush', phase: 'story', every: 0.05, run: paints },
    { id: 'paint.tidy', phase: 'story', every: 2, run: tidy },
  ],
  on: {
    'radio:answered'({ id, answer }, world) {
      const paint = answer === 'take' ? PAINTS.find((p) => id === `paint.offer.${p}`) : undefined;
      if (paint) buys(world, paint);
    },
    'cargo:spilt'(e, world) {
      spills(world, e);
    },
    'cargo:unloaded'({ crate, place }, world) {
      const here = depot(world, place);
      const i = here.findIndex((c) => c.id === crate);
      const tub = here[i];
      const paint = tub && paintIn(tub.kind);
      if (!paint || place !== HOME) return;
      // It is Luka's tub, but nobody is in a hurry to take it back. And nobody carries it indoors with paint in it.
      here[i] = { ...tub, to: TEASEL, ready: false };
      world.emit('paint:home', { paint, left: tub.condition });
    },
  },
});
