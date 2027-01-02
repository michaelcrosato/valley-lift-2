import {
  clamp,
  lerp,
  smoothstep,
  unrotate3,
  vec3,
  wrapAngle,
  type Entity,
  type Simulation,
  type World,
} from '#kernel/index.ts';
import { Butter, TROUGH } from '#features/butter/api.ts';
import { BRITTLE, Hold } from '#features/cargo/api.ts';
import { Hanging, perchedOn, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { heavy } from '#features/heavy/api.ts';
import { loadOf, LOADS } from '#features/hook/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { Loaf } from '#features/loaf/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Body, Physics } from '#features/physics/api.ts';
import '#features/player/api.ts';
import { closest, landingAt, LANDINGS, overhead, PLACES } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import type { Input } from '#input/input.ts';
import { towTo } from './tug.ts';

/** What a player can do, however they do it. */
export interface Hands {
  /** The simulation being played. A getter, where it can change. */
  readonly sim: Simulation;
  stick(s: { pitch: number; roll: number; yaw: number; climb: number }): void;
  startEngine(): void;
  /** Take the job, put the slip away, call for the truck, or give the first answer: whatever is being asked. */
  yes(): void;
  /** Lets go of what hangs on the hook. It has to stand for that. */
  drop(): void;
}

/** Straight to the simulation, for when there is no screen. */
export const byCommand = (sim: Simulation): Hands => ({
  sim,
  stick: (s) => sim.send('flight:stick', s),
  startEngine: () => sim.send('flight:engine', { on: true }),
  yes() {
    const { offer, slip } = sim.world.state(Jobs);
    const [first] = sim.world.state(Radio).question?.answers ?? [];
    if (first) sim.send('radio:answer', { answer: first.id });
    if (offer) sim.send('jobs:accept', {});
    if (slip) sim.send('jobs:read', {});
    if (playerCraft(sim.world)?.craft.wrecked) sim.send('player:recover', {});
  },
  drop: () => sim.send('hook:free', {}),
});

/** Through the same input a finger on the screen uses, so everything between that and the helicopter is tried too. */
export const byInput = (game: { readonly sim: Simulation; readonly input: Input }): Hands => ({
  get sim() {
    return game.sim;
  },
  stick: (s) => Object.assign(game.input.touch, s),
  startEngine: () => game.input.tap('engine', false),
  yes: () => game.input.tap(game.sim.world.state(Radio).question ? 'first' : 'confirm', false),
  drop: () => game.input.tap('drop', false),
});

/** A landing without a pad says itself how far off one may be. */
const roomAt = (world: World, at: Pick<Aim, 'x' | 'z'>): number | undefined => {
  for (const l of world.content(LANDINGS).values()) {
    if (!l.when(world)) continue;
    const { x, z, radius } = landingAt(world, l);
    if (Math.hypot(x - at.x, z - at.z) < 0.5) return radius * 0.7;
  }
  return undefined;
};

/** Where there is only one way to stand there is something beside it that has to be within reach, and it lands so many metres off. */
const NARROW = 0.9;

/** Metres from the skids to the lower end of a load, more than its line is long. */
const TALL = 1.2;
/** It passes over a wire if the middle of the helicopter comes this close to it, metres. Blades are seven long. */
const BLADES = 9.5;

/** On the way down it looks for roofs below its blades: so far to each side, and from so high above the ground. Metres. */
const ASIDE = 8;
const LOOKS = 45;
/** What is lower than this is no roof: a wall beside a road, a crate, a cart. */
const ROOF = 2.5;
const AROUND = [[0, 0] as const, [1, 0] as const, [-1, 0] as const, [0, 1] as const, [0, -1] as const];
/** Treetops that it will not clear by so many metres at this climb, m/s, before it is there: then it goes only so fast, m/s. */
const CROWNS = 3;
const CLIMBS = 5;
const CREEPS = 7;
/** Lifting off from beside something, it turns and leaves only when it is so far above that. Metres. */
const CLEARS = 6;
const roofAt = (world: World, x: number, z: number): number => {
  const low = world.use(Ground).top(x, z, Infinity);
  const share = world.use(Physics).sight({ x, y: low + LOOKS, z }, { x, y: low, z });
  const tall = (1 - share) * LOOKS;
  return tall > ROOF ? low + tall : -Infinity;
};

/**
 * With more in it than it can hold up, it stays so many metres above the grass until it is as fast as this, m/s, and does not
 * get slower again before it is there.
 */
const SKIMS = 4;
const CARRIED = 18;

/** Up to this speed, m/s, the rotor shudders, and nobody stays there with glass aboard. */
const SHUDDERS = 24;

/** And up to this one everybody stays there for butter, until it is butter. */
const CHURNS = 11;
const cream = (world: World, e: Entity): boolean =>
  world.hasState(Butter) &&
  world.state(Butter).churned < 1 &&
  world.get(e, Hold)?.crates.some((c) => c.kind === TROUGH) === true;

/** Somebody runs towards it with a loaf for Dagny. Nobody with any manners takes off then, for so many seconds at most. */
const awaited = (world: World): boolean => world.hasState(Loaf) && world.state(Loaf).at === 'comes';
const MANNERS = 30;

/** Looking for somebody: rings so many metres apart, flown from the outside in, with the next point so far ahead. */
const RINGS = { apart: 190, least: 45, lead: 95 } as const;

/** `heading` is which way it has to stand, where there is only one way. */
export interface Aim {
  readonly x: number;
  readonly z: number;
  readonly land: boolean;
  readonly set?: boolean;
  /** Stay above it, the skids between so many metres and so many over the ground. */
  readonly hover?: readonly [low: number, high: number] | undefined;
  readonly heading?: number | undefined;
  /** Rest one skid on something so high above the sea, with nothing under the other. */
  readonly perch?: number | undefined;
  /** How exactly, where there is little room: so many metres off at most. */
  readonly within?: number | undefined;
}

/**
 * Flies the helicopter the way a careful player would, with the same four controls and nothing else. Tests use it to
 * play whole jobs, and the tools use it to get somewhere worth looking at. It is not part of the game.
 */
export class Autopilot {
  /** Where to go, and what to do there: land, or set down what hangs under it. Undefined holds still. */
  goal: Aim | undefined;
  /** Metres above the highest ground ahead. */
  height = 34;
  cruise = 44;
  /**
   * Flies as if something brittle were aboard, as it does by itself when there is: keeps the engine out of the red, goes
   * straight up first and hardly climbs while it gets through the shudder between hovering and flying, and brakes later and
   * harder on the way down.
   */
  gentle = false;
  /** Seconds it lets a question stand before it answers, as someone reading it would. */
  patience = 0;
  #asked: number | undefined;
  #waits: number | undefined;
  #rests = false;
  #lean = 0;
  #ring: { readonly x: number; readonly z: number; at: number; way: number; turned: number } | undefined;
  readonly #hands: Hands;
  readonly #v = vec3();

  constructor(hands: Hands) {
    this.#hands = hands;
  }

  /** Works out the sticks for this moment. Call it about 20 times a second. */
  fly(): void {
    const { world } = this.#hands.sim;
    const p = playerCraft(world);
    if (!p) return;
    const { craft } = p;
    const b = world.need(p.entity, Body);
    const ground = world.use(Ground);
    const stick = { pitch: 0, roll: 0, yaw: 0, climb: 0 };
    const goal = this.goal;
    if (goal && craft.engine === 'running') {
      const tows = world.get(p.entity, Hanging);
      const sets = goal.set === true && tows !== undefined;
      const dx = goal.x - b.p.x;
      const dz = goal.z - b.p.z;
      const away = Math.hypot(dx, dz);
      // On a pad there is room. Beside a load, or with one, there may be a wall, or an edge.
      const near = Math.min(
        sets ? 1.1 : goal.hover || goal.perch !== undefined ? 0.9 : 3.2,
        goal.within ?? Infinity,
      );
      const turn = wrapAngle(Math.atan2(dx, -dz) - craft.read.heading);
      unrotate3(this.#v, b.q, b.v);
      const ahead = -this.#v.z;
      const side = this.#v.x;

      if (away > 25) stick.yaw = clamp(turn * 1.6, -1, 1);
      else if (goal.heading !== undefined)
        stick.yaw = clamp(wrapAngle(goal.heading - craft.read.heading) * 1.2, -0.7, 0.7);
      // As fast as still lets it stop in time.
      const comes = goal.land || sets || goal.hover !== undefined || goal.perch !== undefined;
      const landing = comes && away < 260;
      const full = heavy(world);
      const kinds = world.content(BRITTLE);
      const gentle = this.gentle || world.get(p.entity, Hold)?.crates.some((c) => kinds.has(c.kind)) === true;
      const want =
        Math.min(
          cream(world, p.entity) ? CHURNS : this.cruise,
          Math.sqrt(Math.max(0, away - 4) * 2 * (gentle ? 1.9 : 1.35)),
        ) * Math.max(full && !landing ? 0.55 : 0, Math.cos(turn));
      if (away > 25) {
        stick.pitch = clamp((want - ahead) * 0.11 + (want / 60) * 0.55, -0.75, 1);
        stick.roll = clamp(turn * 0.9 * clamp(ahead / 25, 0, 1) - side * 0.05, -0.8, 0.8);
      } else {
        // Close in: slide toward the spot without turning.
        const c = Math.cos(craft.read.heading);
        const s = Math.sin(craft.read.heading);
        const fwd = dx * s - dz * c;
        const right = dx * c + dz * s;
        const exact = near < 2;
        const quick = exact ? 0.45 : 0.3;
        // Near enough, it takes its hand off the stick. The help holds a spot better, and learns what the wind does there.
        if (!exact || away > near) this.#rests = false;
        else if (away < near * 0.5 && craft.read.speed < 0.8) this.#rests = true;
        if (!this.#rests) {
          stick.pitch = clamp((clamp(fwd * quick, -2.5, 2.5) - ahead) * 0.2, -0.4, 0.4);
          stick.roll = clamp((clamp(right * quick, -2.5, 2.5) - side) * 0.2, -0.4, 0.4);
        }
      }

      // The highest thing ahead. A tree counts from 20 m below its tip, so it is passed with room to spare. For something
      // that swings about below, it counts nearly whole, and on the way down all of it.
      const tips = tows ? 6 : landing ? 0 : 20;
      let top = -Infinity;
      let lacks = -Infinity;
      // The more it carries, the longer it takes to climb over something, and the earlier it has to begin.
      const step = lerp(1.1, 1.9, clamp((craft.load - 650) / 150, 0, 1));
      for (let t = 0; t <= 7; t++) {
        const x = b.p.x + b.v.x * t * step;
        const z = b.p.z + b.v.z * t * step;
        // Over a bridge, not under it.
        top = Math.max(top, ground.top(x, z, Infinity));
        for (const tree of ground.trees(x, z, 10)) {
          const tip = tree.y + tree.height;
          top = Math.max(top, tip - tips);
          lacks = Math.max(lacks, tip + CROWNS - (b.p.y - 1.75) - CLIMBS * t * step);
        }
        for (const wire of overhead(world, x, z, BLADES)) top = Math.max(top, closest(wire, x, z).y);
        // Everywhere else it is far above all of them.
        if (landing && away > near)
          for (const [i, k] of AROUND) top = Math.max(top, roofAt(world, x + i * ASIDE, z + k * ASIDE));
      }
      // What hangs under it has to clear that too.
      const hangs = tows ? TALL - tows.off.y : 0;
      const over = b.p.y - 1.75 - hangs - top;
      const runs = full && !landing && craft.read.height < 28;
      // Straight up until it is clear of the trees, then away.
      if (!landing && !full)
        stick.pitch *= gentle && ahead < 5 ? smoothstep(26, 30, over) : smoothstep(8, 26, craft.read.height);
      // A hill it will not clear yet: all the power goes into the climb, and what is still too much comes off the speed.
      if (over < 24 && ahead > (full ? CARRIED + 8 : gentle ? SHUDDERS : 18))
        stick.pitch = Math.min(stick.pitch, over / 30 - 0.4);
      // And never into the crowns of a wood that climbs as fast as it does. With something on the line it keeps higher up as it is.
      if (!landing && !full && !tows && lacks + hangs > 0)
        stick.pitch = Math.min(stick.pitch, (CREEPS - ahead) * 0.11);
      // From a wall, or from beside one, straight up first: the tail swings round as well.
      if (!landing && !full && !tows && craft.read.speed < 5) {
        const beside = Math.max(
          ...AROUND.map(([i, k]) => ground.top(b.p.x + i * ASIDE, b.p.z + k * ASIDE, Infinity)),
        );
        if (b.p.y - 1.75 - beside < CLEARS) stick.pitch = stick.roll = stick.yaw = 0;
      }
      if (runs && ahead < CARRIED + 4) stick.pitch = Math.abs(turn) < 0.3 ? (ahead < CARRIED ? 0.9 : 0.4) : 0;
      // What stands on the ground has to come off it first, or it is dragged along.
      if (tows && tows.low < 0.4 && !(sets && away < near)) {
        stick.pitch = 0;
        stick.roll = 0;
      }
      if (landing) {
        // Down a slope to the pad, and only settle once it is overhead and still.
        // A load that hangs down beside a bridge would pull it onto the road.
        const beside = sets && over < -0.6;
        const still = away < near && craft.read.speed < 1.2 && !beside;
        const low = sets ? tows.low : craft.read.height;
        const h = still ? -4 : clamp((away - 10) * 0.16, 5, this.height);
        const calm = !sets || Math.hypot(tows.off.x, tows.off.z) < 1;
        if (goal.perch !== undefined && away < 12) {
          // Level with the wall it stops, and lets itself down as soon as it has the hands off the stick.
          const above = b.p.y - 1.75 - goal.perch;
          const rests = perchedOn(world, craft, b) !== 0;
          const down = this.#rests && away < near && above > -0.3;
          stick.climb = rests ? 0 : down ? -0.25 : clamp((1.6 - above) * 0.4 - b.v.y * 0.15, -0.5, 0.8);
          this.#hands.stick(stick);
          return;
        }
        const holds = goal.hover && (goal.hover[0] + goal.hover[1]) / 2 - craft.read.height;
        stick.climb = still
          ? holds !== undefined
            ? clamp(holds * 0.3 - b.v.y * 0.1, -0.3, 0.3)
            : calm
              ? low > 3
                ? -0.32
                : -0.13
              : 0
          : clamp((h - Math.min(over, low)) * 0.16, -0.75, 1);
        if (sets && tows.low < 0.05 && still && tows.slack > 0.1) this.#hands.drop();
      } else if (runs && ahead < CARRIED) stick.climb = clamp((SKIMS - craft.read.height) * 0.3, -0.4, 1);
      else {
        const most = !gentle || over < 14 ? 1 : ahead > 4 && ahead < SHUDDERS ? 0.1 : 0.55;
        stick.climb = clamp((this.height - over) * 0.12 - b.v.y * 0.03, -0.8, most);
      }
    }
    this.#hands.stick(stick);
  }

  /** Follows the job: waits while it is loaded, flies where it says, lands, comes home. */
  work(): void {
    const { world } = this.#hands.sim;
    const { active, offer, slip } = world.state(Jobs);
    const p = playerCraft(world);
    const asked = world.state(Radio).question !== null;
    if (asked || offer || slip || (p?.craft.wrecked && p.craft.since > 6)) {
      this.#asked ??= world.time;
      if (world.time - this.#asked >= this.patience) this.#hands.yes();
    } else this.#asked = undefined;
    if (!p || p.craft.wrecked) return;
    if (p.craft.engine === 'off' && (active || this.goal)) this.#hands.startEngine();
    const wanted = active ? objective(world) : undefined;
    const target = wanted?.target;
    const load = loadOf(world, p.entity);
    if (load && world.define(LOADS, load.slung.kind).hull) {
      // A boat. Up the river with it, and nobody has to lift anything.
      this.#lean = towTo(this.#hands.sim, load.entity, target, this.#lean);
      if (wanted?.text === 'ferry.goal.let') this.#hands.drop();
      return;
    }
    this.#lean = 0;
    if (active)
      this.goal = target && {
        ...{ x: target.x, z: target.z, heading: target.heading },
        ...{ land: target.land === true, set: target.set === true, hover: target.hover },
        perch: target.perch === undefined ? undefined : target.y,
        within: roomAt(world, target) ?? (target.land && target.heading !== undefined ? NARROW : undefined),
        ...(target.about !== undefined && this.#search(world.need(p.entity, Body).p, target, target.about)),
      };
    else if (world.state(Jobs).done.length > 0) {
      const { x, z } = world.define(PLACES, HOME);
      const at = world.need(p.entity, Body).p;
      const back = p.craft.read.landed && Math.hypot(at.x - x, at.z - z) < 12;
      this.#waits = p.craft.read.landed && awaited(world) ? (this.#waits ?? world.time) : undefined;
      const waits = this.#waits !== undefined && world.time - this.#waits < MANNERS;
      this.goal = back || waits ? undefined : { x, z, land: true };
    }
    this.fly();
  }

  /** Round and round inside that circle, a little further in each time, and then once more from the edge. */
  #search(
    you: { readonly x: number; readonly z: number },
    { x, z }: { readonly x: number; readonly z: number },
    about: number,
  ): { readonly x: number; readonly z: number } {
    const edge = about * 0.78;
    if (Math.hypot(you.x - x, you.z - z) > about + 40) {
      this.#ring = undefined;
      return { x, z };
    }
    const way = Math.atan2(you.x - x, you.z - z);
    if (this.#ring?.x !== x || this.#ring.z !== z) this.#ring = { x, z, at: edge, way, turned: 0 };
    const ring = this.#ring;
    ring.turned += wrapAngle(way - ring.way);
    ring.way = way;
    if (ring.turned > 2 * Math.PI) {
      ring.turned = 0;
      ring.at =
        ring.at - RINGS.apart > RINGS.least ? ring.at - RINGS.apart : ring.at > edge / 2 ? RINGS.least : edge;
    }
    const next = way + RINGS.lead / Math.max(ring.at, RINGS.lead);
    return { x: x + Math.sin(next) * ring.at, z: z + Math.cos(next) * ring.at };
  }
}
