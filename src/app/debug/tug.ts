import { clamp, lerp, unrotate3, vec3, wrapAngle, type Entity, type Simulation } from '#kernel/index.ts';
import { nearestRiver, RIVER_LINE } from '#world/river.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';

/** Where the river is, so many metres further up from a spot, and so many to the left of whoever goes up it. */
export const upRiver = (
  x: number,
  z: number,
  on: number,
  out = 0,
): { x: number; z: number; level: number } => {
  const { s } = nearestRiver(x, z).sample;
  const i = RIVER_LINE.findIndex((p) => p.s >= s - on);
  const p = nearestRiver(RIVER_LINE[Math.max(0, i)]!.x, RIVER_LINE[Math.max(0, i)]!.z).sample;
  const { sample } = nearestRiver(p.x + p.dx * (s - on - p.s), p.z + p.dz * (s - on - p.s));
  return { x: sample.x + sample.dz * -out, z: sample.z + sample.dx * out, level: sample.level };
};

export interface Tow {
  /** Where to, for the one in front: so many metres out from the middle of the river. */
  readonly out: number;
  /** Over the ground, m/s. */
  readonly fast: number;
  /** Metres between the skids and the water. */
  readonly height: number;
}

/** Works the sticks for a moment so that the helicopter goes up the river, low and slowly, with something behind it. */
export const tug = (sim: Simulation, { out, fast, height }: Tow, lean = 0): number => {
  const { entity, craft } = playerCraft(sim.world)!;
  const b = sim.world.need(entity, Body);
  const to = upRiver(b.p.x, b.p.z, 22, out);
  const [dx, dz] = [to.x - b.p.x, to.z - b.p.z];
  const v = unrotate3(vec3(), b.q, b.v);
  const turn = wrapAngle(Math.atan2(dx, -dz) - craft.read.heading);
  const over = b.p.y - 1.75 - to.level;
  sim.send('flight:stick', {
    pitch: clamp((fast * Math.cos(turn) + v.z) * 0.12 + lean, -0.5, 0.9),
    roll: clamp((Math.sin(turn) * fast - v.x) * 0.1, -0.4, 0.4),
    yaw: clamp(turn * 1.3, -0.6, 0.6),
    climb: clamp((height - over) * 0.2 - b.v.y * 0.1, -0.5, 0.6),
  });
  // What pulls at it is made up for little by little.
  return clamp(lean + (fast * Math.cos(turn) + v.z) * 0.0016, 0, 0.9);
};

/** How far out from the middle of the river somewhere is, to the left of whoever goes up it. */
const outOf = (x: number, z: number): number => {
  const { sample: s } = nearestRiver(x, z);
  return (z - s.z) * s.dx - (x - s.x) * s.dz;
};
const alongOf = (x: number, z: number): number => nearestRiver(x, z).sample.s;

/**
 * What goes up a river on a line is so far behind the helicopter, metres, and the skids are so high over the water. Near the
 * inside of a bend the river is slower, and it gets on faster there.
 */
const TOWED = { behind: 13.5, height: 9.5, fast: 3.1, aside: 8 } as const;
/** So many metres to the inside of the bend that comes. */
const inside = (x: number, z: number): number => {
  const [a, b] = [10, 70].map((on) => {
    const { dx, dz } = nearestRiver(upRiver(x, z, on).x, upRiver(x, z, on).z).sample;
    return Math.atan2(-dx, dz);
  });
  return clamp(wrapAngle(a! - b!) * 2.4, -1, 1) * TOWED.aside;
};
/** From so far off it stops hurrying, and holds itself over one spot. */
const NEAR = 22;

/** Brings what floats on the end of the line to a spot on the river and keeps it there. Without a spot it stays where it is. */
export const towTo = (
  sim: Simulation,
  load: Entity,
  to: { readonly x: number; readonly z: number } | undefined,
  lean: number,
): number => {
  const { world } = sim;
  const { entity, craft } = playerCraft(world)!;
  const { p, q, v } = world.need(entity, Body);
  const at = to ?? world.need(load, Body).p;
  const along = alongOf(p.x, p.z) - (alongOf(at.x, at.z) - TOWED.behind);
  if (along > NEAR) {
    // Down the middle, and over to one side only at the end.
    const near = clamp(1 - (along - NEAR) / 60, 0, 1);
    const out = lerp(inside(p.x, p.z), outOf(at.x, at.z), near);
    return tug(sim, { out, fast: TOWED.fast, height: TOWED.height }, lean);
  }
  const over = upRiver(at.x, at.z, TOWED.behind, outOf(at.x, at.z));
  const [dx, dz] = [over.x - p.x, over.z - p.z];
  const { dx: fx, dz: fz } = nearestRiver(p.x, p.z).sample;
  const { heading } = craft.read;
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  const own = unrotate3(vec3(), q, v);
  const ahead = clamp((dx * s - dz * c) * 0.25, -1, 1.5);
  const right = clamp((dx * c + dz * s) * 0.25, -1, 1);
  const turn = wrapAngle(Math.atan2(-fx, fz) - heading);
  sim.send('flight:stick', {
    pitch: clamp((ahead + own.z) * 0.14 + lean, -0.4, 0.7),
    roll: clamp((right - own.x) * 0.14, -0.4, 0.4),
    yaw: clamp(turn * 1.1, -0.5, 0.5),
    climb: clamp((TOWED.height - (p.y - 1.75 - over.level)) * 0.2 - v.y * 0.1, -0.5, 0.6),
  });
  return clamp(lean + (ahead + own.z) * 0.0016, -0.2, 0.9);
};

export const hull = (sim: Simulation, load: Entity): { x: number; z: number; off: number; fast: number } => {
  const { p, v } = sim.world.need(load, Body);
  const { sample, distance } = nearestRiver(p.x, p.z);
  return { x: p.x, z: p.z, off: distance, fast: -(v.x * sample.dx + v.z * sample.dz) };
};
