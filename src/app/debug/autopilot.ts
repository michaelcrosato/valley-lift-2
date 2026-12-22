import { clamp, smoothstep, unrotate3, vec3, wrapAngle, type Simulation } from '#kernel/index.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';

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
  readonly #sim: Simulation;
  readonly #v = vec3();

  constructor(sim: Simulation) {
    this.#sim = sim;
  }

  /** Works out the sticks for this moment. Call it about 20 times a second. */
  fly(): void {
    const { world } = this.#sim;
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

      let top = ground.top(b.p.x, b.p.z);
      for (let t = 1; t <= 7; t++)
        top = Math.max(top, ground.top(b.p.x + b.v.x * t * 1.1, b.p.z + b.v.z * t * 1.1));
      const over = b.p.y - 1.75 - top;
      // Straight up until it is clear of the trees, then away.
      if (away > 25) stick.pitch *= smoothstep(8, 26, craft.read.height);
      // A hill it will not clear: slow down and climb first.
      if (over < 12 && ahead > 18) stick.pitch = Math.min(stick.pitch, over / 30 - 0.4);
      if (goal.land && away < 260) {
        // Down a slope to the pad, and only settle once it is overhead and still.
        const still = away < 3.2 && craft.read.speed < 1.2;
        const h = still ? -4 : clamp((away - 10) * 0.16, 5, this.height);
        const low = craft.read.height;
        stick.climb = still ? (low > 3 ? -0.32 : -0.13) : clamp((h - Math.min(over, low)) * 0.16, -0.75, 1);
      } else stick.climb = clamp((this.height - over) * 0.12 - b.v.y * 0.03, -0.8, 1);
    }
    this.#sim.send('flight:stick', stick);
  }

  /** Follows the job: waits while it is loaded, flies where it says, lands, comes home. */
  work(): void {
    const { world } = this.#sim;
    const { active, offer, slip } = world.state(Jobs);
    if (offer) this.#sim.send('jobs:accept', {});
    if (slip) this.#sim.send('jobs:read', {});
    const p = playerCraft(world);
    if (p?.craft.wrecked) {
      if (p.craft.since > 6) this.#sim.send('player:recover', {});
      return;
    }
    if (p?.craft.engine === 'off' && (active || this.goal)) this.#sim.send('flight:engine', { on: true });
    const target = active ? objective(world)?.target : undefined;
    if (active)
      this.goal = target ? { x: target.x, z: target.z, land: target.place !== undefined } : undefined;
    else if (world.state(Jobs).done.length > 0) {
      const { x, z } = world.define(PLACES, 'larkspur');
      this.goal = { x, z, land: true };
      const at = p && world.need(p.entity, Body).p;
      if (at && p.craft.read.landed && Math.hypot(at.x - x, at.z - z) < 12) this.goal = undefined;
    }
    this.fly();
  }
}
