import { defineSim, dist3, quatToHeading, vec3, type Entity, type Vec3, type World } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { BENEATH, SIGHTS } from '#features/camera/api.ts';
import { AIRFRAMES, Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import {
  dropRing,
  eyeOf,
  footprint,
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
  halt,
  handOf,
  HANGS,
  HURRY,
  reachTo,
  ROUND,
  type PersonData,
  type Wall,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { letPole, poleOf, Rig, rigOff, type Does, type Task } from './api.ts';
import { arrived, besideHook, besideRing, far, now, send, STOOPS, toward } from './moves.ts';
import { poleHands, reachUp } from './reach.ts';

/** Seconds to pick a ring up and to hang it in, and after how many of them it is in their hand, or in the hook. */
const PICKS = { long: 1, at: 0.6 } as const;
const HOOKS = { long: 1.5, at: 1.05 } as const;
/** Where their hand is then, in their own axes. */
const LOW: Vec3 = { x: 0.16, y: 0.16, z: -0.5 };
const UNDER: Vec3 = { x: 0.08, y: 0.42, z: -0.62 };
/** Metres of line that must be left over, and seconds it has to stand before anybody goes under it. */
const SPARE = 0.3;
const STANDS = 0.8;
/** Whoever lands within so many metres of a load, but too far off for the line, is told so. */
const NEAR = 26;
/** From a helicopter parked so near one watches somebody get ready with a pole, and so many seconds more once they are. */
const SHOWS = { near: 40, on: 5 } as const;
/** And so near somebody who holds one up is right below, for the camera. It sees them get clear for so many seconds. */
const UNDER_IT = { near: 16, runs: 1.3 } as const;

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

/** They put down what they have in their hand, and get up. */
const drop = (world: World, t: Task, p: PersonData, slung: SlungData): void => {
  if (slung.held) dropRing(world, t.load, slung.ring);
  p.hand = null;
};

/** What they do with a helicopter that stands there and is close enough. */
const kneel = (world: World, t: Task, p: PersonData, slung: SlungData, craft: Entity): void => {
  const since = world.time - t.since;
  t.craft = craft;
  switch (t.does) {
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
    default: {
      // Whatever they were about to do with a pole: they need none for this one.
      const pole = poleOf(world, t.pole);
      if (pole) letPole(p, pole);
      halt(p);
      now(world, t, slung.held ? 'brings' : 'goes');
    }
  }
};

const work = (world: World, t: Task): void => {
  const slung = world.get(t.load, Slung);
  const p = engage(world, t.who, t.by);
  if (!slung || slung.condition <= 0) {
    rigOff(world, t.load);
    return;
  }
  if (!p || p.aboard) return;
  if (t.does === 'up' && slung.craft !== null) {
    if (world.time - t.since < HOOKS.long - HOOKS.at) return;
    const { craft } = t;
    rigOff(world, t.load);
    if (craft !== null) world.emit('rig:on', { who: t.who, load: t.load, craft });
    return;
  }

  const near = standing(world, t.load);
  if (near.length === 0) t.short = false;
  const craft = near.find((c) => reaches(world, t.load, c.craft, SPARE))?.craft ?? null;
  if (craft !== null && slung.craft === null && (t.craft === null || t.craft === craft)) {
    kneel(world, t, p, slung, craft);
    return;
  }

  const [first] = near;
  const pole = poleOf(world, t.pole);
  if (first && craft === null && !pole && !t.short) {
    t.short = true;
    const load = world.define(LOADS, slung.kind);
    const gap = dist3(hookOf(vec3(), world, first.craft)!, eyeOf(vec3(), load, world.need(t.load, Body)));
    const by = Math.max(0, gap - load.line + SPARE);
    world.emit('rig:short', { who: t.who, load: t.load, craft: first.craft, by });
  }
  if (pole) {
    reachUp(world, t, p, slung, pole);
    return;
  }
  if (t.does !== 'waits') {
    drop(world, t, p, slung);
    halt(p);
    now(world, t, 'waits');
  }
  t.craft = null;
  if (t.stand && !first && far(p, t.stand) > 0.4) send(world, p, t.stand, HURRY * 0.8);
  else if (p.way.length === 0) p.face = toward(p, first ? world.need(first.craft, Body).p : slung.ring);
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
  for (const t of [...tasks]) {
    const want = REACHES[t.does]?.(t, world.time);
    const p = findPerson(world, t.who);
    if (!p || p.busy !== t.by) continue;
    const slung = world.get(t.load, Slung);
    if (!want) {
      if (t.pole !== undefined) poleHands(world, t, p, slung);
      continue;
    }
    reachTo(p, want);
    if (slung?.held) slung.ring = handOf(p, p.y ?? world.use(Ground).height(p.x, p.z));
  }
};

/** A pole is in nobody's hands any more who has been called away from it. */
const poles = (world: World): void => {
  const { tasks, poles: all = {} } = world.state(Rig);
  for (const [name, pole] of Object.entries(all)) {
    if (pole.has === null || tasks.some((t) => t.pole === name && t.who === pole.has)) continue;
    const p = findPerson(world, pole.has);
    if (p) letPole(p, pole);
    pole.has = null;
  }
};

/**
 * People who walk up to a load, take the ring of its line, and hang it into the hook of a helicopter that stands there, or
 * hovers right above them.
 */
export default defineSim({
  id: 'rig',
  requires: ['hook', 'people', 'flight', 'physics', 'ground'],
  states: [Rig],
  content: [
    ROUND.entry('loads', (world, from) => {
      const out: Wall[] = [];
      for (const [e, slung, { p }] of world.query(Slung, Body))
        if (!slung.up && far(p, from) < 60) out.push(footprint(world, e));
      return out;
    }),
    SIGHTS.entry('rig', (world, craft) => {
      const { p: here } = world.need(craft, Body);
      for (const t of world.state(Rig).tasks) {
        const p = findPerson(world, t.who);
        if (!p || t.does === 'waits') continue;
        const ready = t.does !== 'holds' || world.time - t.since < SHOWS.on;
        if (t.craft === craft || (t.pole !== undefined && ready && far(p, here) < SHOWS.near))
          return { x: p.x, z: p.z };
      }
      return undefined;
    }),
    BENEATH.entry('rig', (world, craft) => {
      const { p: here, q } = world.need(craft, Body);
      const free = loadOf(world, craft) === undefined;
      for (const { who, stand, load, does, since } of world.state(Rig).tasks) {
        const p = findPerson(world, who);
        const busy = free ? does === 'holds' || does === 'dodges' : does === 'clears';
        if (!p || !stand || !busy || far(stand, here) > UNDER_IT.near) continue;
        if (does === 'clears' && world.time - since > UNDER_IT.runs) continue;
        // What it is about lies on one side of them. They are seen from the other.
        const { p: lies } = world.need(load, Body);
        const own = toSite({ x: stand.x, z: stand.z, heading: quatToHeading(q) }, lies.x, lies.z);
        const y = p.y ?? world.use(Ground).height(p.x, p.z);
        return { x: p.x, y, z: p.z, side: own.x > 0 ? -1 : 1 };
      }
      return undefined;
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
    { id: 'rig.poles', phase: 'decide', every: 0.5, run: poles },
    { id: 'rig.hands', phase: 'react', after: ['people.walk'], run: hands },
  ],
});
