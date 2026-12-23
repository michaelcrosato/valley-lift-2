import { headingToQuat, vec3, type Simulation } from '#kernel/index.ts';
import { AIRFRAMES, newHold, parkedHeight, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body, placeBody } from '#features/physics/api.ts';

/**
 * Puts the player's helicopter in the air somewhere, this many metres up, hovering or going straight ahead at `speed`
 * m/s. For tests and pictures.
 */
export const hoverAt = (
  sim: Simulation,
  x: number,
  z: number,
  height: number,
  heading = 0,
  speed = 0,
): void => {
  const { world } = sim;
  const { entity, craft } = playerCraft(world)!;
  const a = world.define(AIRFRAMES, craft.airframe);
  const y = world.use(Ground).top(x, z) + parkedHeight(a) + height;
  const body = world.need(entity, Body);
  placeBody(body, vec3(x, y, z), headingToQuat(heading));
  body.v.x = Math.sin(heading) * speed;
  body.v.z = -Math.cos(heading) * speed;
  craft.engine = 'running';
  craft.rotor.speed = a.rotor.speed;
  // The faster it goes, the less the rotor has to push down the same air twice. The help must know that too, or it starts
  // with a jump.
  const still = 9;
  craft.rotor.inflow = Math.sqrt(Math.sqrt(speed ** 4 / 4 + still ** 4) - speed ** 2 / 2);
  craft.lever.collective = 0.13;
  craft.hold = { ...newHold(), wash: craft.rotor.inflow / still };
  // The assistant steers by the instruments, so they have to be right from the start.
  Object.assign(craft.read, { heading, landed: false, landedFor: 0, airborneFor: 10 });
};
