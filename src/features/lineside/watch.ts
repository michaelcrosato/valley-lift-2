import { clamp01, lerp, wrapAngle, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson, gapTo, type Point } from '#features/people/api.ts';
import type { LinesideData } from './api.ts';
import { inCamp } from './camp.ts';
import { roadAt } from './road.ts';
import { stopAt, walls } from './stops.ts';
import { beside, landing } from './supper.ts';

/** From a parked helicopter one walks over to him if he is no further off than this, metres. */
export const NEAR = 46;
/** How far away one stops, metres. Any closer and the top of the ladder is out of the picture. */
const STOPS = [8.5, 10, 11.5] as const;
/** The best side: a little behind his shoulder, where one sees his hands and what they do. Radians from where he looks. */
const SIDE = 1.7;
/** Metres up: the eyes of whoever watches, and his hands. */
const EYES = 1.6;
const HANDS = 1.2;
/** Beside his camp one stands across the fire from him. */
const FIRESIDE = { x: 3.9, z: -7 } as const;
/** Nobody stands under the rotor to watch him count, metres from its middle. */
const CLEAR = 7.5;

/** How far this is from the straight line between two others, seen from above. */
const off = (p: Point, a: Point, b: Point): number => {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const t = clamp01(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz));
  return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t);
};

/** Where to stand to watch him at a pole, for whoever has parked here, or nothing if there is no good place. */
export const besidePole = (world: World, pole: number, you: Point): Point | undefined => {
  const { ladder, s, off: aside } = stopAt(world, pole);
  const { foot, heading } = ladder;
  const ground = world.use(Ground);
  const height = (p: Point): number => ground.height(p.x, p.z);
  const cart = roadAt(s, aside);
  const trees = ground.trees(foot.x, foot.z, STOPS.at(-1)! + 5);
  const level = height(foot);
  let best: Point | undefined;
  let least = 6;
  for (const far of STOPS)
    for (let k = 0; k < 40; k++) {
      const turn = (k / 40) * 2 * Math.PI;
      const at = { x: foot.x + Math.sin(turn) * far, z: foot.z - Math.cos(turn) * far };
      const yours = Math.hypot(at.x - you.x, at.z - you.z);
      if (yours < 10 || off(you, at, foot) < 5) continue;
      const eye = height(at);
      const water = ground.water(at.x, at.z);
      if (water !== undefined && water > eye) continue;
      let bad = 0.03 * yours + 1.8 * Math.abs(Math.abs(wrapAngle(turn - heading)) - SIDE);
      bad += 0.4 * Math.abs(eye - level);
      if (Math.hypot(cart.x - at.x, cart.z - at.z) < 3) bad += 5;
      // A bank in between, or a wall. Never mind his boots.
      for (const t of [0.15, 0.3, 0.5, 0.7]) {
        const p = { x: lerp(at.x, foot.x, t), z: lerp(at.z, foot.z, t) };
        const free = lerp(eye + EYES, level + HANDS, t) - height(p);
        bad += free < 0 ? 4 : free < 0.4 ? 0.4 : 0;
      }
      for (const w of walls(world, at, foot)) if (gapTo(w, at) < 0.6) bad += 4;
      for (const t of trees) {
        if (Math.hypot(t.x - at.x, t.z - at.z) < t.crown + 0.5) bad += 4;
        const gap = off(t, at, foot);
        if (gap < t.trunk + 0.4) bad += 6;
        else if (gap < t.crown * 0.7) bad += 1.5;
      }
      if (bad < least) [best, least] = [at, bad];
    }
  return best;
};

/** What was found last: it is asked for in every picture, and looking around takes a moment. */
const last = new WeakMap<World, { readonly key: string; readonly from: Point | undefined }>();

/** Where to stand to watch him at whatever he is doing now. */
export const watchFrom = (world: World, s: LinesideData, you: Point): Point | undefined => {
  // While he comes to your door one stays where one is.
  if (['rolls', 'rises', 'signals', 'collects', 'clears'].includes(s.does)) return undefined;
  if (s.camp) {
    const lamp = findPerson(world, 'emil')?.lamp;
    const from =
      s.does === 'counts' && lamp ? beside(landing(world, s), lamp).watch : inCamp(s.camp, FIRESIDE);
    const away = Math.hypot(from.x - you.x, from.z - you.z);
    return away > CLEAR && away < NEAR ? from : undefined;
  }
  if (s.pole === null) return undefined;
  const { foot } = stopAt(world, s.pole).ladder;
  if (Math.hypot(foot.x - you.x, foot.z - you.z) > NEAR) return undefined;
  const key = `${s.pole} ${Math.round(you.x)} ${Math.round(you.z)}`;
  const known = last.get(world);
  if (known?.key === key) return known.from;
  const from = besidePole(world, s.pole, you);
  last.set(world, { key, from });
  return from;
};
