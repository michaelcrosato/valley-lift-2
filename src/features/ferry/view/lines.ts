import type { Vector3 } from 'three';
import {
  approach,
  clamp,
  clamp01,
  damp,
  dist3,
  lerp,
  lerp3,
  quat,
  rotate3,
  smoothstep,
  unrotate3,
  vec3,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';
import { between } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { hung, Rope, type Floor } from '#view/rope.ts';
import type { Stage } from '#view/stage.ts';
import { BANKS, Ferry, isRope, other, ropeId, type Bank, type FerryData } from '../api.ts';
import { boatOf } from '../boat.ts';
import { LUKA, OLEG } from '../crew.ts';
import { HULL } from '../hull.ts';
import { THROW } from '../oleg.ts';
import { AHEAD, comesTo, HANGS, haulsAt, LINE_HIGH, type Pose } from '../rope.ts';
import { LEVEL, ROPE, topOf } from '../water.ts';

/** Every rope that belongs to her, but for the one that a helicopter pulls: who holds it, and how it lies. */

/** A ring in her side where a rope is made fast. Looking up the river, Teasel is on the left. */
const RING: Record<Bank, Vec3> = { teasel: vec3(-1.4, 0.48, -1.5), sorrel: vec3(1.4, 0.48, -1.5) };
/** Hands that hold nothing but a rope, and hands that pull at one, in the axes of somebody 1.76 m tall. */
const HOLDS: Vec3 = { x: 0.22, y: 1, z: -0.34 };
const PULLS = { x: 0.25, z: -0.4 } as const;
/** How high over the straight way a rope flies, and how fast a hand can be somewhere else, a second. */
const ARC = 2.1;
const QUICK = 9;
/** How much longer than the way between its two ends it is: in the air, pulled in, made fast, and hauled at. */
const SLACK = { flies: 1.07, caught: 1.24, pulled: 1.05, fast: 1.035, hauled: 1.004 } as const;
/** Seconds in which somebody pulls it in, and in which it comes up out of the water for good. */
const IN = 3.2;
const PULLED = 2.2;
const LIFTS = 3.4;
/** How much a wind bends a rope out, metres for each metre of it and each m²/s². */
const BOWS = 0.00022;
/** How far either hand of somebody who hauls holds it off the straight line, along her side. */
const GRIP = 0.3;

const p = vec3();
const q = quat();
const wind = vec3();

/** Where each share of a rope is. */
type Way = (share: number, out: Vector3) => void;

interface Line {
  readonly rope: Rope;
  /** How it is there. Undefined while nobody would see it. */
  way?: 'loose' | 'up' | 'down';
  /** Where the hands are that have it, in the axes of what they stand on. */
  readonly foot: Vec3;
  /** How it lay before it came up, and since how many seconds it does. */
  was: readonly Vector3[];
  since: number;
  /** How firmly somebody has it in his hands, 0 to 1. */
  grip: number;
}

export class Lines {
  readonly #banks: Record<Bank, Line>;
  readonly #middle: Line;
  /** What still hangs from her after somebody flew into it. */
  readonly #rest: Line;
  readonly #stone: Rope;
  /** Where somebody has just flown into one of them. */
  #cut: { readonly bank: Bank; readonly at: Vec3 } | undefined;
  /** What holds it up where nobody does: the ground, and the river. */
  #floor: Floor = () => 0;

  constructor(stage: Stage) {
    const line = (): Line => {
      const rope = new Rope(stage, ROPE);
      rope.mesh.visible = false;
      return { rope, foot: vec3(), was: [], since: 0, grip: 0 };
    };
    this.#banks = { teasel: line(), sorrel: line() };
    this.#rest = line();
    this.#middle = line();
    this.#stone = line().rope;
  }

  reset(): void {
    this.#cut = undefined;
    this.#none();
  }

  #none(): void {
    for (const l of [this.#banks.teasel, this.#banks.sorrel, this.#rest, this.#middle]) this.#hide(l);
    this.#stone.mesh.visible = false;
  }

  /** Somebody has flown into one of the wires in the valley, there. */
  cut(id: string, at: Readonly<Vec3>): void {
    if (!isRope(id)) return;
    const bank = id === ropeId('teasel') ? 'teasel' : 'sorrel';
    this.#cut = { bank, at: { x: at.x, y: at.y, z: at.z } };
  }

  #hide(l: Line): void {
    l.rope.mesh.visible = false;
    delete l.way;
  }

  /** It shows for the first time, or turns into something that moves otherwise. */
  #turns(l: Line, way: NonNullable<Line['way']>): boolean {
    if (l.way === way) return false;
    l.was = l.way === 'loose' ? l.rope.points.map((at) => at.clone()) : [];
    l.since = 0;
    l.way = way;
    l.rope.mesh.visible = true;
    return true;
  }

  frame(dt: number, alpha: number, world: World, near: boolean): void {
    const s = world.state(Ferry);
    const boat = boatOf(world);
    if (!boat || !near) {
      this.#none();
      return;
    }
    between(boat.body, alpha, p, q);
    const pose: Pose = { p, q };
    const ground = world.use(Ground);
    this.#floor = (x, z, y) => {
      const low = Math.max(ground.height(x, z, y), ground.water(x, z) ?? -Infinity);
      // It lies over her side, and not in it.
      const at = unrotate3(vec3(), q, vec3(x - p.x, 0, z - p.z));
      if (Math.abs(at.x) > HULL.wide / 2 || Math.abs(at.z) > HULL.end) return low;
      at.y = HULL.sides;
      return Math.max(low, p.y + rotate3(at, q, at).y);
    };
    windAt(wind, world, vec3(p.x, p.y + 2, p.z));
    for (const bank of BANKS) {
      const l = this.#banks[bank];
      if (s.up === null) this.#held(dt, world, s, pose, bank, l);
      else if (s.torn === null) this.#across(dt, world, s, pose, bank, l);
      else this.#torn(dt, world, pose, bank, l);
    }
    if (s.torn === null) {
      this.#cut = undefined;
      this.#hide(this.#rest);
    }
    this.#inHer(dt, world, s, pose, boat.entity);
    this.#stone.mesh.visible = s.stone !== null;
    if (s.stone) this.#anchor(pose, s.stone);
  }

  /** As long as she comes up the river: thrown, caught, tied to a post, and hauled at. */
  #held(dt: number, world: World, s: FerryData, pose: Pose, bank: Bank, l: Line): void {
    const time = s.thrown?.to === bank ? world.time - s.thrown.since : undefined;
    const fast = s.ends[bank] !== null;
    if (time === undefined && !fast) {
      this.#hide(l);
      return;
    }
    const own = bank === 'sorrel' ? handsOn(world, s) : undefined;
    if (l.way !== 'loose' || !own) Object.assign(l.foot, own ?? RING[bank]);
    else lerp3(l.foot, l.foot, own, damp(0, 1, QUICK, dt));
    const foot = onHer(pose, l.foot);
    const post = topOf(world, bank);
    let top = post;
    let slack: number = fast && own && s.his.does !== 'throws' ? SLACK.hauled : SLACK.fast;
    if (!fast && time !== undefined) {
      const luka = bank === 'teasel' ? findPerson(world, LUKA) : undefined;
      const caught = luka ? handsOf(world, luka) : post;
      const k = clamp01(time / THROW.flies);
      top = lerp3(vec3(), foot, caught, k);
      top.y += 4 * k * (1 - k) * ARC;
      const pulled = smoothstep(0, IN, time - THROW.flies);
      slack = k < 1 ? SLACK.flies : luka ? lerp(SLACK.caught, SLACK.pulled, pulled) : SLACK.fast;
      // Up to the post with it.
      if (luka && s.theirs.does === 'ties')
        lerp3(top, top, post, smoothstep(0.4, 1.6, world.time - s.theirs.since));
    }
    const first = this.#turns(l, 'loose');
    const far = dist3(foot, top);
    const long = Math.max(0.8, far * slack);
    // It is paid out at once, and pulled in hand over hand. Nobody does that while she goes over to the other bank.
    if (first || long > l.rope.long) l.rope.long = long;
    else if (!fast || own)
      l.rope.long = Math.max(far * SLACK.hauled, approach(l.rope.long, long, PULLED * dt));
    if (first) l.rope.lay(hung(foot, top, vec3(0, -0.02 * long, 0)));
    l.rope.frame(dt, foot, top, this.#floor, this.#wind(top));
  }

  /** For good. It runs over her side, and she runs along it. */
  #across(dt: number, world: World, s: FerryData, pose: Pose, bank: Bank, l: Line): void {
    const [foot, top] = [comesTo(pose, bank), topOf(world, bank)];
    this.#turns(l, 'up');
    l.since += dt;
    // Whoever pulls her over from the other side does so beside his post.
    const at = s.visit?.back ? other(s.visit.from) : s.visit?.from;
    const p = s.visit?.does === 'fetches' && at === bank ? findPerson(world, s.visit.who) : undefined;
    const way = this.#grip(dt, l, this.#curve(foot, top), foot, top, pulling(p) && handsOf(world, p));
    const n = l.was.length - 1;
    const rises = n > 0 ? smoothstep(0, LIFTS, l.since) : 1;
    l.rope.long = dist3(foot, top);
    l.rope.lay((share, out) => {
      way(share, out);
      const was = rises < 1 ? l.was[Math.round(share * n)] : undefined;
      if (was) out.lerp(was, 1 - rises);
    });
  }

  /** Off its straight way, to where somebody has hold of it. */
  #grip(dt: number, l: Line, way: Way, from: Vec3, to: Vec3, hands: Vec3 | false, pose?: Pose): Way {
    l.grip = damp(l.grip, hands ? 1 : 0, QUICK, dt);
    if (hands) Object.assign(l.foot, hands);
    if (l.grip < 0.01) return way;
    const long = dist3(from, to);
    const foot = pose ? onHer(pose, l.foot) : l.foot;
    const [share, half] = [clamp(dist3(from, foot) / long, 0.02, 0.98), GRIP / long];
    const on = lerp3(vec3(), from, to, share);
    const { grip } = l;
    return (t, out) => {
      way(t, out);
      const off = Math.max(0, Math.abs(t - share) - half);
      const k = grip * (1 - clamp01(off / Math.max(0.05, (t < share ? share : 1 - share) - half)));
      out.x += (foot.x - on.x) * k;
      out.y += (foot.y - on.y) * k;
      out.z += (foot.z - on.z) * k;
    };
  }

  /** It hangs down a little, and the wind leans on it. */
  #curve(from: Vec3, to: Vec3): Way {
    const long = dist3(from, to);
    const blows = Math.hypot(wind.x, wind.z) * BOWS * long * Math.min(1, long / 12);
    return hung(from, to, vec3(wind.x * blows, -HANGS * long, wind.z * blows));
  }

  /** One half hangs from its post and from her, and the other one has nothing left to pull at it. */
  #torn(dt: number, world: World, pose: Pose, bank: Bank, l: Line): void {
    const [foot, top] = [comesTo(pose, bank), topOf(world, bank)];
    const all = dist3(foot, top);
    this.#cut ??= { bank: 'sorrel', at: lerp3(vec3(), foot, top, 0.5) };
    const { bank: where, at } = this.#cut;
    const first = this.#turns(l, 'down');
    if (where !== bank) {
      if (first) {
        l.rope.long = all * SLACK.caught;
        l.rope.lay(hung(foot, top, vec3(0, -HANGS * all, 0)));
      }
      l.rope.long = Math.max(l.rope.long, all * SLACK.pulled);
      l.rope.frame(dt, foot, top, this.#floor, this.#wind(top));
      return;
    }
    if (first) {
      l.rope.long = Math.max(0.8, dist3(top, at));
      l.rope.lay(hung(top, at));
    }
    l.rope.frame(dt, top, undefined, this.#floor, this.#wind(top));
    const rest = this.#rest;
    if (this.#turns(rest, 'down')) {
      rest.rope.long = Math.max(0.8, dist3(foot, at));
      rest.rope.lay(hung(foot, at));
    }
    rest.rope.frame(dt, foot, undefined, this.#floor, this.#wind(foot));
  }

  /** What of it is over her boards: from one fork to the other, and through the hands of whoever hauls on it. */
  #inHer(dt: number, world: World, s: FerryData, pose: Pose, hull: number): void {
    const l = this.#middle;
    const [a, b] = [comesTo(pose, 'teasel'), comesTo(pose, 'sorrel')];
    const long = dist3(a, b);
    if (s.up === null || long < 0.2) {
      this.#hide(l);
      return;
    }
    this.#turns(l, 'up');
    const p = s.visit && s.torn === null ? findPerson(world, s.visit.who) : undefined;
    const { x, z, turn } = haulsAt(pose);
    const hands =
      pulling(p) &&
      p.deck?.on === hull &&
      vec3(x + AHEAD * Math.sin(turn), HULL.deck + LINE_HIGH, z - AHEAD * Math.cos(turn));
    l.rope.long = long;
    l.rope.lay(this.#grip(dt, l, hung(a, b, vec3(0, -0.012, 0)), a, b, hands, pose));
  }

  /** Down to where it goes into the river. Under there nobody sees it. */
  #anchor(pose: Pose, to: { readonly x: number; readonly z: number }): void {
    const eye = onHer(pose, vec3(0, HULL.sides + 0.04, -HULL.end));
    const level = this.#floor(eye.x, eye.z, eye.y);
    const down = vec3(to.x, level - 2.2, to.z);
    const share = clamp01((eye.y - level + 0.03) / Math.max(0.1, eye.y - down.y));
    const end = lerp3(vec3(), eye, down, share);
    this.#stone.long = Math.max(0.2, dist3(eye, end));
    this.#stone.lay(hung(eye, end));
  }

  #wind(at: Vec3): Vec3 {
    // Less of it down by the water.
    const k = at.y < LEVEL + 3 ? 0.6 : 1;
    return vec3(wind.x * k, 0, wind.z * k);
  }
}

const onHer = ({ p, q }: Pose, at: Vec3): Vec3 => {
  const o = rotate3(vec3(), q, at);
  return vec3(p.x + o.x, p.y + o.y, p.z + o.z);
};
const pulling = (p: PersonData | undefined): p is PersonData => p?.works?.does === 'haul';
/** Where somebody has his hands, in his own axes. */
const reach = (p: PersonData): Vec3 => {
  const size = p.size ?? 1;
  const at =
    p.works?.does === 'haul'
      ? { x: PULLS.x * (p.works.right ? 1 : -1), y: p.works.high - 0.04, z: PULLS.z }
      : p.works?.does === 'twist'
        ? { x: 0, y: p.works.high, z: PULLS.z }
        : (p.hand ?? HOLDS);
  return vec3(at.x * size, at.y * size, at.z * size);
};
/** On the bank. */
const handsOf = (world: World, p: PersonData): Vec3 => {
  const at = reach(p);
  const [c, s] = [Math.cos(p.heading), Math.sin(p.heading)];
  const y = p.y ?? world.use(Ground).height(p.x, p.z);
  return vec3(p.x + at.x * c - at.z * s, y + at.y, p.z + at.x * s + at.z * c);
};
/** In the boat, in her axes, once he has thrown a rope to the bank where he wants to be. */
const handsOn = (world: World, s: FerryData): Vec3 | undefined => {
  const p = findPerson(world, OLEG);
  if (!p?.deck || p.deck.on !== s.hull) return undefined;
  const at = reach(p);
  const [c, n] = [Math.cos(p.deck.turn), Math.sin(p.deck.turn)];
  return vec3(p.deck.x + at.x * c - at.z * n, p.deck.y + at.y, p.deck.z + at.x * n + at.z * c);
};
