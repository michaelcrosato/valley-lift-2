import type { World } from '#kernel/index.ts';
import { eachNear, FARM_KINDS, type FarmKind } from '#world/farm.ts';
import { fromSite } from '#world/site.ts';
import { ARNICA, open } from '#features/arnica/api.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { Countryside } from '#features/countryside/api.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { Cows, Herd, ORDER, STEP, type Who } from './api.ts';
import { live, settled, type Beast, type Din, type Meadow, type Post } from './herd.ts';
import { COMMON, far } from './places.ts';
import { loose, slinged } from './sling.ts';

/** Where they are in the axes of their place: at milking time near the trough, otherwise wherever grass is. */
const UP = { grass: [20, -52, 24], home: [15, 23, 8] } as const;
const DOWN = { grass: [1, 2, 15], home: [12, -8, 7], aside: [15, -10, 6] } as const;
/** From evening milking to the morning's they stay near the hut, hours. */
const HOMES = [16.4, 8.3] as const;
/** How many lie down at each hour. */
const RESTS = daily(
  [4.5, 0.9],
  [5.5, 0],
  [11, 0.1],
  [12, 0.6],
  [14, 0.5],
  [15, 0.1],
  [20, 0.1],
  [21.5, 0.95],
);
/** Metres from the player at which they live, and from where they are as good as gone. */
const SEEN = 1100;
/** With a cow under the helicopter they make room, if it is so near. */
const ROOM = 150;
/** A rotor slower than this is no helicopter to a cow. */
const TURNS = 0.25;
/** How much room each of these takes, metres from its middle. */
const TAKES: Partial<Record<FarmKind, number>> = {
  trough: 1.9,
  boulder: 1.7,
  slab: 1.9,
  cairn: 1.9,
  shelter: 3.4,
  haycock: 2.3,
  trunks: 3,
};
/** And of the helicopter, if it stands there. */
const STANDS = 4.6;

const postsNear = (world: World, x: number, z: number): Post[] => {
  const out: Post[] = [];
  eachNear(world.use(Countryside).farm, x, z, 70, (t, o) => {
    const takes = TAKES[FARM_KINDS[t[o + 3]!]!];
    const at = { x: t[o]!, z: t[o + 2]! };
    if (takes !== undefined && far(at, { x, z }) < 70) out.push({ ...at, r: takes * t[o + 5]! });
  });
  return out;
};
const posts = new WeakMap<World, { readonly up: Post[]; readonly down: Post[] }>();

const meadow = (world: World, where: 'up' | 'down', aside = false): Meadow => {
  const h = hourOf(world);
  const home = h > HOMES[0] || h < HOMES[1];
  let all = posts.get(world);
  const alp = world.define(PLACES, ARNICA);
  if (!all) {
    all = { up: postsNear(world, alp.x, alp.z), down: postsNear(world, COMMON.x, COMMON.z) };
    posts.set(world, all);
  }
  const stood: Post[] = [];
  for (const [, c, b] of world.query(Craft, Body))
    if (c.read.landed || c.wrecked) stood.push({ x: b.p.x, z: b.p.z, r: STANDS });
  const one = slinged(world);
  if (one && loose(one)) stood.push({ x: one.body.p.x, z: one.body.p.z, r: 2.6 });
  const [x, z, r] =
    where === 'up' ? UP[home ? 'home' : 'grass'] : DOWN[aside ? 'aside' : home ? 'home' : 'grass'];
  const at = where === 'up' ? fromSite(alp, x, z) : fromSite(COMMON, x, z);
  return { ...at, r, posts: [...all[where], ...stood], rest: RESTS(h) };
};

/** All of them are somewhere, and the one in the sling is not with the others. */
const roll = (world: World): void => {
  const { down, sling } = world.state(Cows);
  const { all } = world.use(Herd);
  for (const [i, who] of ORDER.entries()) {
    if (who === sling?.who) {
      all.delete(who);
      continue;
    }
    const here = down.includes(who);
    // With nobody up there, nobody is left to look after one.
    if (!here && !open(world)) {
      all.delete(who);
      continue;
    }
    const b = all.get(who);
    const home = here ? COMMON : world.define(PLACES, ARNICA);
    if (!b || far(b, home) > 250) all.set(who, settled(i, meadow(world, here ? 'down' : 'up'), world.time));
  }
};

const dinNear = (world: World, at: Meadow): Din | undefined => {
  const ground = world.use(Ground);
  let least = 400;
  let din: Din | undefined;
  for (const [, c, b] of world.query(Craft, Body)) {
    const away = far(b.p, at);
    if (c.wrecked || c.read.rotor < TURNS || away > least) continue;
    least = away;
    din = { x: b.p.x, z: b.p.z, high: Math.max(0, b.p.y - ground.top(b.p.x, b.p.z)) };
  }
  return din;
};

/** Ten times a second. */
export const graze = (world: World): void => {
  const s = world.use(Herd);
  s.at = world.time;
  roll(world);
  const you = playerAt(world);
  if (!you) return;
  const { down } = world.state(Cows);
  const group = (here: boolean): Beast[] =>
    ORDER.filter((who) => down.includes(who) === here).flatMap((who) => s.all.get(who) ?? []);
  const one = slinged(world);
  for (const where of ['up', 'down'] as const) {
    const m = meadow(world, where, where === 'down' && one !== undefined && far(one.body.p, COMMON) < ROOM);
    const cows = group(where === 'down');
    if (cows.length > 0 && far(you, m) < SEEN) live(cows, m, STEP, world.time, dinNear(world, m));
  }
};
/** Hours have gone by: everybody stands where they would by now. */
export const passed = (world: World): void => {
  world.use(Herd).all.clear();
  roll(world);
};

/** Where one of them is, wherever that is. */
export const whereIs = (world: World, who: Who): { readonly x: number; readonly z: number } | undefined => {
  const one = slinged(world);
  return one?.who === who ? one.body.p : world.use(Herd).all.get(who);
};
