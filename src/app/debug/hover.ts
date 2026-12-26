import { headingToQuat, quatToHeading, vec3, type Simulation } from '#kernel/index.ts';
import { AIRFRAMES, newHold, parkedHeight, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { addLoad, hookOf, hookOn, LOADS } from '#features/hook/api.ts';
import { Body, placeBody } from '#features/physics/api.ts';

/**
 * Puts the player's helicopter in the air somewhere, this many metres above whatever is on top there, hovering or going
 * straight ahead at `speed` m/s. For tests and pictures.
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
  const y = world.use(Ground).top(x, z, Infinity) + parkedHeight(a) + height;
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

/** Puts it down there with everything switched off. */
export const parkAt = (sim: Simulation, x: number, z: number, heading = 0): void => {
  hoverAt(sim, x, z, 0, heading);
  const { craft } = playerCraft(sim.world)!;
  craft.engine = 'off';
  craft.rotor.speed = 0;
  craft.lever.collective = 0;
};

/**
 * What the tools read from `--hover`: where, how many metres up, heading in degrees, speed. On the ground and not moving it is
 * parked: with its engine running it would be light on its skids, and the next breeze would carry it off.
 */
export const putAt = (
  sim: Simulation,
  [x = 0, z = 0, height = 3, heading = 0, speed = 0]: readonly number[],
): void => {
  const h = (heading * Math.PI) / 180;
  if (height === 0 && speed === 0) parkAt(sim, x, z, h);
  else hoverAt(sim, x, z, height, h, speed);
};

/**
 * Hangs a load on the hook of the player's helicopter: right under it and as fast as it is, or on the ground ahead of it
 * where there is not that much room.
 */
export const slingOn = (sim: Simulation, kind: string): void => {
  const { world } = sim;
  const { entity } = playerCraft(world)!;
  const body = world.need(entity, Body);
  const { line, eye } = world.define(LOADS, kind);
  const at = hookOf(vec3(), world, entity)!;
  at.y -= line + eye.y;
  const ground = world.use(Ground);
  const heading = quatToHeading(body.q);
  if (at.y < ground.top(at.x, at.z, body.p.y)) {
    at.x += Math.sin(heading) * line * 0.85;
    at.z -= Math.cos(heading) * line * 0.85;
    at.y = ground.top(at.x, at.z, body.p.y);
  }
  const load = addLoad(world, kind, at, heading);
  if (at.y > ground.top(at.x, at.z, at.y)) Object.assign(world.need(load, Body).v, body.v);
  if (!hookOn(world, entity, load)) throw new Error(`The line of "${kind}" does not reach the hook.`);
};
