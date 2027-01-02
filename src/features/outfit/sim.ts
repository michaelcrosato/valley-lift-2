import { defineSim, type World } from '#kernel/index.ts';
import '#features/clock/api.ts';
import { AIRFRAMES, playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt, PLACES } from '#features/places/api.ts';
import { book, Outfit } from './api.ts';

/** Kilograms a second through a hand pump, and how full Dagny lets it get. */
const PUMP = 9;
const FULL = 0.72;

/** Fuel goes in by itself while the craft stands on a pad that sells it. */
const refuel = (world: World, dt: number): void => {
  const o = world.state(Outfit);
  const p = playerCraft(world);
  if (!p) return;
  const { craft, entity } = p;
  const at = world.need(entity, Body).p;
  const place = placeAt(world, at.x, at.z);
  const limit = world.define(AIRFRAMES, craft.airframe).fuelMax * FULL;
  const can =
    place !== undefined &&
    world.define(PLACES, place).fuel === true &&
    craft.read.landed &&
    !craft.wrecked &&
    craft.fuel < limit - (o.fuelling > 0 ? 0 : 12);
  if (can) {
    if (o.fuelling === 0) world.emit('outfit:fuelling', { on: true });
    const kg = Math.min(PUMP * dt, limit - craft.fuel);
    craft.fuel += kg;
    o.fuelling += kg;
  } else if (o.fuelling > 0) {
    book(world, -o.fuelling * o.fuelPrice, 'outfit.ledger.fuel', { kg: Math.round(o.fuelling) });
    o.fuelling = 0;
    world.emit('outfit:fuelling', { on: false });
  }
};

export default defineSim({
  id: 'outfit',
  requires: ['flight', 'places', 'clock'],
  states: [Outfit],
  systems: [{ id: 'outfit.refuel', phase: 'story', every: 0.1, run: refuel }],
  on: {
    'clock:passed': ({ hours }, world) => refuel(world, hours * 3600),
  },
});
