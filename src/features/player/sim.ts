import { defineSim, headingToQuat, vec3, type Entity, type World } from '#kernel/index.ts';
import { Hold } from '#features/cargo/api.ts';
import { AIRFRAMES, Craft, newCraft, parkedHeight, Pilot, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { book } from '#features/outfit/api.ts';
import { Body, makeBody, placeBody } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { RECOVERY } from './api.ts';

const HOME = 'larkspur';
const START_FUEL = 446;

const park = (world: World): { p: ReturnType<typeof vec3>; q: ReturnType<typeof headingToQuat> } => {
  const pad = world.define(PLACES, HOME);
  const y = world.use(Ground).height(pad.x, pad.z);
  return {
    p: vec3(pad.x, y + parkedHeight(world.define(AIRFRAMES, 'heron')), pad.z),
    q: headingToQuat(pad.heading),
  };
};

const spawn = (world: World): Entity => {
  const heron = world.define(AIRFRAMES, 'heron');
  const e = world.spawn();
  world.add(
    e,
    Body,
    makeBody({ shape: heron.shape, mass: heron.emptyMass, inertia: { ...heron.inertia }, ...park(world) }),
  );
  world.add(e, Craft, newCraft('heron', heron, START_FUEL));
  world.add(e, Hold, { crates: [], moving: null });
  world.state(Pilot).craft = e;
  return e;
};

export default defineSim({
  id: 'player',
  requires: ['heron', 'places', 'cargo', 'outfit', 'larkspur'],
  start(world) {
    world.emit('player:ready', { craft: spawn(world), again: false });
  },
  commands: {
    'player:recover'(_, world) {
      const p = playerCraft(world);
      if (!p?.craft.wrecked) return;
      const { entity, craft } = p;
      const heron = world.define(AIRFRAMES, craft.airframe);
      const at = park(world);
      placeBody(world.need(entity, Body), at.p, at.q);
      world.add(entity, Craft, newCraft(craft.airframe, heron, Math.max(craft.fuel, 200)));
      world.add(entity, Hold, { crates: [], moving: null });
      book(world, -RECOVERY, 'outfit.ledger.recovery');
      world.emit('player:ready', { craft: entity, again: true });
    },
  },
});
