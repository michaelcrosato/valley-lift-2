import { clamp, lerp, smoothstep, unrotate3, vec3, wrapAngle, type Simulation } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Body } from '#features/physics/api.ts';
import '#features/player/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import type { Input } from '#input/input.ts';

/** What a player can do, however they do it. */
export interface Hands {
  /** The simulation being played. A getter, where it can change. */
  readonly sim: Simulation;
  stick(s: { pitch: number; roll: number; yaw: number; climb: number }): void;
  startEngine(): void;
  /** Take the job, put the slip away, call for the truck, or give the first answer: whatever is being asked. */
  yes(): void;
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
});

/** Through the same input a finger on the screen uses, so everything between that and the helicopter is tried too. */
export const byInput = (game: { readonly sim: Simulation; readonly input: Input }): Hands => ({
  get sim() {
    return game.sim;
  },
  stick: (s) => Object.assign(game.input.touch, s),
  startEngine: () => game.input.tap('engine', false),
  yes: () => game.input.tap(game.sim.world.state(Radio).question ? 'first' : 'confirm', false),
});

/**
 * Flies the helicopter the way a careful player would, with the same four controls and nothing else. Tests use it to
 * play whole jobs, and the tools use it to get somewhere worth looking at. It is not part of the game.
 */
export class Autopilot {
  /** Where to go. Undefined holds still. */
  goal: { x: number; z: number; land: boolean } | undefined;
  /** Metres above the highest ground ahead. */
  height = 34;
  cruise = 44;
  /** Seconds it lets a question stand before it answers, as someone reading it would. */
  patience = 0;
  #asked: number | undefined;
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
      const dx = goal.x - b.p.x;
      const dz = goal.z - b.p.z;
      const away = Math.hypot(dx, dz);
      const turn = wrapAngle(Math.atan2(dx, -dz) - craft.read.heading);
      unrotate3(this.#v, b.q, b.v);
      const ahead = -this.#v.z;
      const side = this.#v.x;

      if (away > 25) stick.yaw = clamp(turn * 1.6, -1, 1);
      // As fast as still lets it stop in time.
      const want =
        Math.min(this.cruise, Math.sqrt(Math.max(0, away - 4) * 2 * 1.35)) * Math.max(0, Math.cos(turn));
      if (away > 25) {
        stick.pitch = clamp((want - ahead) * 0.11 + (want / 60) * 0.55, -0.75, 1);
        stick.roll = clamp(turn * 0.9 * clamp(ahead / 25, 0, 1) - side * 0.05, -0.8, 0.8);
      } else {
        // Close in: slide toward the spot without turning.
        const c = Math.cos(craft.read.heading);
        const s = Math.sin(craft.read.heading);
        const fwd = dx * s - dz * c;
        const right = dx * c + dz * s;
        stick.pitch = clamp((clamp(fwd * 0.3, -2.5, 2.5) - ahead) * 0.2, -0.4, 0.4);
        stick.roll = clamp((clamp(right * 0.3, -2.5, 2.5) - side) * 0.2, -0.4, 0.4);
      }

      // The highest thing ahead. A tree counts from 20 m below its tip, so it is passed with room to spare.
      let top = -Infinity;
      // The more it carries, the longer it takes to climb over something, and the earlier it has to begin.
      const step = lerp(1.1, 1.9, clamp((craft.load - 650) / 150, 0, 1));
      for (let t = 0; t <= 7; t++) {
        const x = b.p.x + b.v.x * t * step;
        const z = b.p.z + b.v.z * t * step;
        top = Math.max(top, ground.top(x, z));
        for (const tree of ground.trees(x, z, 10)) top = Math.max(top, tree.y + tree.height - 20);
      }
      const over = b.p.y - 1.75 - top;
      const landing = goal.land && away < 260;
      // Straight up until it is clear of the trees, then away.
      if (!landing) stick.pitch *= smoothstep(8, 26, craft.read.height);
      // A hill it will not clear yet: all the power goes into the climb, and what is still too much comes off the speed.
      if (over < 24 && ahead > 18) stick.pitch = Math.min(stick.pitch, over / 30 - 0.4);
      if (landing) {
        // Down a slope to the pad, and only settle once it is overhead and still.
        const still = away < 3.2 && craft.read.speed < 1.2;
        const h = still ? -4 : clamp((away - 10) * 0.16, 5, this.height);
        const low = craft.read.height;
        stick.climb = still ? (low > 3 ? -0.32 : -0.13) : clamp((h - Math.min(over, low)) * 0.16, -0.75, 1);
      } else stick.climb = clamp((this.height - over) * 0.12 - b.v.y * 0.03, -0.8, 1);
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
    const target = active ? objective(world)?.target : undefined;
    if (active) this.goal = target ? { x: target.x, z: target.z, land: target.land === true } : undefined;
    else if (world.state(Jobs).done.length > 0) {
      const { x, z } = world.define(PLACES, HOME);
      const at = world.need(p.entity, Body).p;
      const back = p.craft.read.landed && Math.hypot(at.x - x, at.z - z) < 12;
      this.goal = back ? undefined : { x, z, land: true };
    }
    this.fly();
  }
}
