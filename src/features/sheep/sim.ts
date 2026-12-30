import { defineSim, type Entity, type World } from '#kernel/index.ts';
import { eachNear, FARM_KINDS, type FarmKind } from '#world/farm.ts';
import { foldsOf, inFold, type Fold } from '#world/flocks.ts';
import { Countryside } from '#features/countryside/api.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { Flocks, middleOf, STEP } from './api.ts';
import { frightens, gather, live, type Fright, type Post } from './flock.ts';

/** A flock is there when the player is this close, and forgotten when they are this far. Metres. */
const COMES = 750;
const GOES = 900;

/** How much room each of these takes in a field, metres from its middle. */
const TAKES: Partial<Record<FarmKind, number>> = {
  trough: 1.7,
  boulder: 1.3,
  slab: 1.5,
  cairn: 1.6,
  barn: 4.8,
  ruin: 5.2,
  wagon: 2.4,
  'wagon-lame': 2.4,
  scarecrow: 0.7,
  trunks: 2.6,
};

const postsIn = (world: World, f: Fold): Post[] => {
  const out: Post[] = [];
  const reach = Math.hypot(f.u1 - f.u0, f.v1 - f.v0);
  eachNear(world.use(Countryside).farm, f.x, f.z, reach, (t, o) => {
    const [x, z] = [t[o]!, t[o + 2]!];
    const takes = TAKES[FARM_KINDS[t[o + 3]!]!];
    if (takes === undefined) return;
    const own = inFold(f, x, z);
    const r = takes * t[o + 5]! + 0.4;
    if (Math.hypot(own.x - x, own.z - z) < r) out.push({ x, z, r });
  });
  return out;
};

const posts = new WeakMap<Fold, Post[]>();

/** The helicopter that frightens a flock most, if there is one. */
const frightOf = (world: World, x: number, z: number): (Fright & { readonly craft: Entity }) | undefined => {
  const ground = world.use(Ground);
  let most = 0;
  let worst: (Fright & { readonly craft: Entity }) | undefined;
  for (const [craft, c, b] of world.query(Craft, Body)) {
    if (c.wrecked) continue;
    const high = Math.max(0, b.p.y - ground.top(x, z));
    const at = (sx: number, sz: number): number =>
      frightens(Math.hypot(b.p.x - sx, b.p.z - sz), high, c.read.rotor);
    // One of them may be a good deal nearer to it than the middle of the flock.
    const much = frightens(Math.max(0, Math.hypot(b.p.x - x, b.p.z - z) - 30), high, c.read.rotor);
    if (much <= most) continue;
    most = much;
    worst = { craft, x: b.p.x, z: b.p.z, at };
  }
  return worst;
};

const step = (world: World, dt: number): void => {
  const s = world.use(Flocks);
  const you = playerAt(world);
  s.at = world.time;
  if (you)
    for (const f of s.folds) {
      const away = Math.hypot(f.x - you.x, f.z - you.z);
      if (away < COMES && !s.near.has(f.id)) s.near.set(f.id, gather(f));
      else if (away > GOES) s.near.delete(f.id);
    }
  // A helicopter that stands in their field is one more thing to walk round.
  const stood: Post[] = [];
  for (const [, c, b] of world.query(Craft, Body))
    if (c.read.landed || c.wrecked) stood.push({ x: b.p.x, z: b.p.z, r: 3.2 });
  for (const flock of s.near.values()) {
    const { fold } = flock;
    let there = posts.get(fold);
    if (!there) posts.set(fold, (there = postsIn(world, fold)));
    const m = middleOf(flock);
    const ran = flock.bolts;
    const fright = frightOf(world, m.x, m.z);
    live(flock, dt, fright, stood.length > 0 ? [...there, ...stood] : there);
    if (flock.bolts && !ran && fright)
      world.emit('sheep:bolt', {
        ...{ craft: fright.craft, flock: fold.id, count: flock.sheep.length },
        ...{ x: m.x, z: m.z },
      });
  }
};

/** Sheep on the pastures. They run from whatever is loud and low, bunch up against a wall, and come back to graze. */
export default defineSim({
  id: 'sheep',
  requires: ['countryside', 'flight', 'ground', 'places'],
  setup(world) {
    const homes = [...world.content(PLACES).values()].map(({ x, z }) => ({ x, z }));
    world.provide(Flocks, { folds: foldsOf(world.use(Ground).terrain, homes), near: new Map(), at: 0 });
  },
  resume(world) {
    world.use(Flocks).near.clear();
  },
  systems: [{ id: 'sheep.live', phase: 'story', every: STEP, run: step }],
});
