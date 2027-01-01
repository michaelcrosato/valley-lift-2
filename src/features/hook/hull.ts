import {
  add3,
  clamp,
  dot3,
  rotate3,
  set3,
  TICK,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { nearestRiver, streamAt } from '#world/river.ts';
import { push, speedAt, type BodyData } from '#features/physics/api.ts';
import { Afloat, type Hull } from './api.ts';

/** Kilograms in a cubic metre of water, and what pulls on them. */
const HEAVY = 1000;
const GRAVITY = 9.81;
/** Its bottom is so many strips from bow to stern, each with a spot on either side where water pushes. */
const STRIPS = 5;
/** So far out, in widths, two spots hold it level as well as all of its bottom does. */
const OUT = 0.289;
/** Water that a flat bottom has to push out of the way, going up and down: N for each m/s and for each square metre. */
const SLAPS = { slow: 620, fast: 520 } as const;
/** How much a bow like a ramp minds water, how much a whole side does, and how much the water rubs along the bottom. */
const BOW = 0.3;
const SIDE = 1.1;
const RUBS = 0.006;
/** How high water piles up before the bow, as a share of how high its speed could throw it. */
const PILES = 0.4;
/** Kilograms a second that come in over each metre of a rim, where it is a metre under: over the bow only in gulps. */
const GULPS = 260;
const POURS = 900;
/** Water in it runs to where it is lowest, so far from the middle at most, and some of it is held up by ribs on the way. */
const RUNS = { most: 0.32, freely: 0.4 } as const;

const at = vec3();
const rim = vec3();
const fore = vec3();
const side = vec3();
const up = vec3();
const u = vec3();
const f = vec3();

/** A spot in its own axes, in the world. */
const spot = (out: Vec3, b: BodyData, x: number, y: number, z: number): Vec3 =>
  add3(out, rotate3(out, b.q, set3(out, x, y, z)), b.p);
/** How far below the river a spot is, or how far above with a minus. */
const under = (p: Vec3, level: number): number => level - p.y;

/** What the river does to a load with a hull: it bears it, carries it along, holds it back, and comes in over its rim. */
export const float = (world: World, e: Entity, h: Hull, b: BodyData): void => {
  const s = world.get(e, Afloat) ?? world.add(e, Afloat, { aboard: 0, deep: 0, ahead: 0, aside: 0 });
  rotate3(fore, b.q, set3(fore, 0, 0, -1));
  rotate3(side, b.q, set3(side, 1, 0, 0));
  rotate3(up, b.q, set3(up, 0, 1, 0));
  const area = (h.wide * h.long) / (2 * STRIPS);
  let [deep, ahead, aside, wet, comes] = [0, 0, 0, 0, 0];
  for (let i = 0; i < STRIPS; i++) {
    const z = ((i + 0.5) / STRIPS - 0.5) * h.long;
    spot(at, b, 0, 0, z);
    const { sample, distance } = nearestRiver(at.x, at.z);
    if (distance > sample.half + 20) continue;
    const { level } = sample;
    const runs = streamAt(sample, distance);
    for (const x of [-OUT * h.wide, OUT * h.wide]) {
      const sinks = clamp(under(spot(at, b, x, 0, z), level), 0, h.sides);
      if (sinks <= 0) continue;
      speedAt(u, b, at);
      set3(u, sample.dx * runs - u.x, -u.y, sample.dz * runs - u.z);
      const [on, off] = [dot3(u, fore), dot3(u, side)];
      const k = 0.5 * HEAVY;
      const back = on * Math.abs(on) * k * (RUBS * area + (BOW * h.wide * sinks) / (2 * STRIPS)) + on * 30;
      const across = off * Math.abs(off) * k * ((SIDE * h.long * sinks) / (2 * STRIPS)) + off * 60;
      const slap = u.y * (SLAPS.slow + SLAPS.fast * Math.abs(u.y)) * area * Math.min(1, sinks / 0.05);
      set3(f, fore.x * back + side.x * across, 0, fore.z * back + side.z * across);
      f.y = HEAVY * GRAVITY * area * sinks + slap;
      push(b, f, at);
      deep += sinks;
      ahead -= on;
      aside -= off;
      wet++;
    }
    // Over its sides, where they are under.
    for (const x of [-h.wide / 2, h.wide / 2]) {
      const over = under(spot(rim, b, x, h.sides, z), level);
      if (over > 0) comes += POURS * (h.long / STRIPS) * over ** 1.5;
    }
  }
  s.deep = deep / (2 * STRIPS);
  s.ahead = wet > 0 ? ahead / wet : 0;
  s.aside = wet > 0 ? aside / wet : 0;
  if (wet > 0) {
    spot(rim, b, 0, h.bow, -h.long / 2);
    const piles = (PILES * Math.max(0, s.ahead) ** 2) / (2 * GRAVITY);
    const over = under(rim, nearestRiver(rim.x, rim.z).sample.level) + piles;
    if (over > 0) comes += GULPS * h.wide * over ** 1.5;
  }
  // It is made of wood. Full to the brim it still swims, just under.
  const full = 0.92 * HEAVY * h.wide * h.long * h.sides - b.mass;
  if (comes > 0) s.aboard = Math.min(full, s.aboard + comes * TICK);
  if (s.aboard <= 0) return;
  // It runs to the lowest end and the lowest side.
  const thick = s.aboard / (HEAVY * h.wide * h.long);
  const runs = (tilt: number, size: number): number =>
    clamp((RUNS.freely * tilt * size * size) / (12 * thick), -RUNS.most * size, RUNS.most * size);
  spot(at, b, runs(-side.y, h.wide), thick / 2, runs(fore.y, h.long));
  push(b, set3(f, 0, -s.aboard * GRAVITY, 0), at);
};
