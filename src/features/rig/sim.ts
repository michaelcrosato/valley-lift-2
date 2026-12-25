import {
  approach,
  defineSim,
  dist3,
  quatToHeading,
  TICK,
  vec3,
  wrapAngle,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import {
  dropRing,
  eyeOf,
  hookOf,
  hookOn,
  loadOf,
  LOADS,
  reaches,
  Slung,
  type SlungData,
} from '#features/hook/api.ts';
import {
  engage,
  findPerson,
  gapTo,
  halt,
  handOf,
  HANGS,
  HURRY,
  nearSide,
  ROUND,
  walkTo,
  type PersonData,
  type Point,
  type Wall,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { Rig, rigOff, type Does, type Task } from './api.ts';

/** How far from the middle of a helicopter they kneel to reach under it, and how far from a ring, metres. */
const KNEELS = 1.5;
const STOOPS = 0.52;
/** Seconds to pick a ring up and to hang it in, and after how many of them it is in their hand, or in the hook. */
const PICKS = { long: 1, at: 0.6 } as const;
const HOOKS = { long: 1.5, at: 1.05 } as const;
/** Where their hand is then, in their own axes. */
const LOW: Vec3 = { x: 0.16, y: 0.16, z: -0.5 };
const UNDER: Vec3 = { x: 0.08, y: 0.42, z: -0.62 };
/** How fast a hand moves, m/s. */
const MOVES = 1.7;
/** Metres of line that must be left over, and seconds it has to stand before anybody goes under it. */
const SPARE = 0.3;
const STANDS = 0.8;
/** Whoever lands within so many metres of a load, but too far off for the line, is told so. */
const NEAR = 26;

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (from: Point, to: Point): number => Math.atan2(to.x - from.x, from.z - to.z);

/** Helicopters with a free hook that stand still beside a load, the nearest first. */
const standing = (world: World, load: Entity): { craft: Entity; away: number }[] => {
  const { p } = world.need(load, Body);
  const out: { craft: Entity; away: number }[] = [];
  for (const [e, c, b] of world.query(Craft, Body)) {
    if (c.wrecked || !c.read.landed || c.read.landedFor < STANDS || loadOf(world, e)) continue;
    if (!world.define(AIRFRAMES, c.airframe).hook) continue;
    const away = dist3(b.p, p);
    if (away < NEAR) out.push({ craft: e, away });
  }
  return out.sort((a, b) => a.away - b.away);
};

/** What a load takes up on the ground. */
export const wallOf = (world: World, load: Entity): Wall => {
  const { p, q } = world.need(load, Body);
  const { feet } = world.define(LOADS, world.need(load, Slung).kind);
  const [wide, long] = [
    2 * Math.max(...feet.map((f) => Math.abs(f.x))),
    2 * Math.max(...feet.map((f) => Math.abs(f.z))),
  ];
  return { x: p.x, z: p.z, heading: quatToHeading(q), wide, long };
};

/** Where they stand to pick the ring up: beside it, on the side they come from, but not between it and the load. */
const besideRing = (world: World, p: PersonData, load: Entity, { ring }: SlungData): Point => {
  const wall = wallOf(world, load);
  const ground = world.use(Ground);
  let best: Point = ring;
  let least = Infinity;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * 2 * Math.PI;
    const at = { x: ring.x + Math.sin(a) * STOOPS, z: ring.z - Math.cos(a) * STOOPS };
    const level = Math.abs(ground.height(at.x, at.z, ring.y + 1) - ring.y) < 0.5;
    const cost = far(at, p) + (gapTo(wall, at) < 0.5 ? 20 : 0) + (level ? 0 : 50);
    if (cost >= least) continue;
    least = cost;
    best = at;
  }
  return best;
};
/** And where they kneel beside the helicopter. */
const besideHook = (world: World, p: Point, craft: Entity): Point & { heading: number } => {
  const body = world.need(craft, Body);
  const heading = quatToHeading(body.q);
  const side = nearSide(body, p);
  const { hook } = world.define(AIRFRAMES, world.need(craft, Craft).airframe);
  const at = fromSite({ x: body.p.x, z: body.p.z, heading }, side * KNEELS, hook?.z ?? 0);
  return { ...at, heading: wrapAngle(heading - (side * Math.PI) / 2) };
};

const now = (world: World, t: Task, does: Does): void => {
  t.does = does;
  t.since = world.time;
};
const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.12;
const send = (world: World, p: PersonData, to: Point & { heading?: number }, pace: number): void => {
  if (far(p.way.at(-1) ?? p, to) > 0.1) walkTo(world, p, to, pace);
};
/** They put down what they have in their hand, and get up. */
const drop = (world: World, t: Task, p: PersonData, slung: SlungData): void => {
  if (slung.held) dropRing(world, t.load, slung.ring);
  p.hand = null;
};

const work = (world: World, t: Task): void => {
  const slung = world.get(t.load, Slung);
  const p = engage(world, t.who, t.by);
  if (!slung || slung.condition <= 0) {
    rigOff(world, t.load);
    return;
  }
  if (!p || p.aboard) return;
  if (t.does === 'up') {
    if (world.time - t.since < HOOKS.long - HOOKS.at) return;
    rigOff(world, t.load);
    if (t.craft !== null) world.emit('rig:on', { who: t.who, load: t.load, craft: t.craft });
    return;
  }

  const near = standing(world, t.load);
  if (near.length === 0) t.short = false;
  const craft = near.find((c) => reaches(world, t.load, c.craft, SPARE))?.craft ?? null;
  if (craft === null || (t.craft !== null && t.craft !== craft)) {
    if (t.does !== 'waits') {
      drop(world, t, p, slung);
      halt(p);
      now(world, t, 'waits');
    }
    t.craft = null;
    const [first] = near;
    if (first && !t.short) {
      t.short = true;
      const load = world.define(LOADS, slung.kind);
      const gap = dist3(hookOf(vec3(), world, first.craft)!, eyeOf(vec3(), load, world.need(t.load, Body)));
      const by = Math.max(0, gap - load.line + SPARE);
      world.emit('rig:short', { who: t.who, load: t.load, craft: first.craft, by });
    }
    if (t.stand && !first && far(p, t.stand) > 0.4) send(world, p, t.stand, HURRY * 0.8);
    else if (p.way.length === 0) p.face = toward(p, first ? world.need(first.craft, Body).p : slung.ring);
    return;
  }

  const since = world.time - t.since;
  switch (t.does) {
    case 'waits':
      t.craft = craft;
      now(world, t, 'goes');
      break;
    case 'goes': {
      const at = besideRing(world, p, t.load, slung);
      if (!arrived(p, p.way.at(-1) ?? at) || far(p, slung.ring) > STOOPS + 0.15) {
        if (p.way.length === 0) send(world, p, at, HURRY * 0.8);
        break;
      }
      halt(p, toward(p, slung.ring));
      now(world, t, 'picks');
      break;
    }
    case 'picks':
      if (since >= PICKS.at && !slung.held) {
        slung.held = true;
        world.emit('rig:took', { who: t.who, load: t.load });
      }
      if (since >= PICKS.long) now(world, t, 'brings');
      break;
    case 'brings': {
      const at = besideHook(world, p, craft);
      if (!arrived(p, at)) {
        send(world, p, at, HURRY * 0.72);
        break;
      }
      halt(p, at.heading);
      now(world, t, 'hooks');
      break;
    }
    case 'hooks':
      if (since < HOOKS.at) break;
      if (hookOn(world, craft, t.load)) now(world, t, 'up');
      else {
        drop(world, t, p, slung);
        now(world, t, 'waits');
      }
      break;
  }
};

/** Where their hand wants to be for what they are at. */
const REACHES: Partial<Record<Does, (t: Task, time: number) => Vec3>> = {
  picks: (t, time) => (time - t.since < PICKS.at + 0.1 ? LOW : HANGS),
  brings: () => HANGS,
  hooks: () => UNDER,
  up: () => HANGS,
};

/** A hand does not jump, and what is in it comes along. */
const hands = (world: World): void => {
  const { tasks } = world.state(Rig);
  for (const t of tasks) {
    const want = REACHES[t.does]?.(t, world.time);
    const p = findPerson(world, t.who);
    if (!p || p.busy !== t.by || !want) continue;
    const { x, y, z } = p.hand ?? HANGS;
    const step = MOVES * TICK;
    p.hand = { x: approach(x, want.x, step), y: approach(y, want.y, step), z: approach(z, want.z, step) };
    const slung = world.get(t.load, Slung);
    if (slung?.held) slung.ring = handOf(p, p.y ?? world.use(Ground).height(p.x, p.z), p.hand);
  }
};

/** People who walk up to a load, take the ring of its line, and hang it into the hook of a helicopter that stands there. */
export default defineSim({
  id: 'rig',
  requires: ['hook', 'people', 'flight', 'physics', 'ground'],
  states: [Rig],
  content: [
    ROUND.entry('loads', (world, from) => {
      const out: Wall[] = [];
      for (const [e, slung, { p }] of world.query(Slung, Body))
        if (!slung.up && far(p, from) < 60) out.push(wallOf(world, e));
      return out;
    }),
    SIGHTS.entry('rig', (world, craft) => {
      const t = world.state(Rig).tasks.find((q) => q.craft === craft && q.does !== 'waits');
      const p = t && findPerson(world, t.who);
      return p && { x: p.x, z: p.z };
    }),
  ],
  systems: [
    {
      id: 'rig.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        for (const t of [...world.state(Rig).tasks]) work(world, t);
      },
    },
    { id: 'rig.hands', phase: 'react', after: ['people.walk'], run: hands },
  ],
});
