import {
  clamp,
  damp,
  lerp,
  quatToHeading,
  smoothstep,
  TAU,
  wrapAngle,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import type { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { SIGHTS, type Spot } from './api.ts';

/** Radians from behind the tail to where one flank and what happens beside it are in view. */
const ROUND = 0.9;
/**
 * Something this many metres off is not at the machine any more. It is watched from the other side and from higher up,
 * over the machine, until it comes as near as the second number.
 */
const OFF = { from: 14, until: 7 };
/** As far round as it goes for something behind the tail. It has to be back before you fly. */
const FURTHEST = 2.4;
/** Seconds the camera stays once there is nothing left to see. The next crate may be on its way. */
const STAYS = 1.8;
/** Metres up: the eyes of somebody who has walked up to other people, and what they look at. */
const EYES = 1.62;
const CHEST = 1.16;

/**
 * Where the camera stands while the helicopter does. From behind the tail a pilot sees where they are going, but not who
 * is hammering at the side. So it strolls round, and is back behind the tail before the skids leave the ground.
 */
export class Parked {
  /** Radians round from the tail. Positive shows the left side. */
  swing = 0;
  /** What it looks at besides the machine, metres from it. */
  readonly gaze = { x: 0, z: 0 };
  /** How far it has walked up to something small, 0 to 1. */
  close = 0;
  /** How much it looks over the machine at something further away, 0 to 1. */
  over = 0;
  #off = false;
  #walking = 0;
  /** Which way round the machine it goes there: 1 is clockwise, seen from above. */
  #way = 0;
  #there: { readonly spot: { x: number; z: number; up: number }; readonly from: Spot } | undefined;
  #turning = 0;
  #side = 0;
  #want = 0;
  #seen = 99;

  reset(): void {
    this.swing = this.#turning = this.#side = this.#want = this.gaze.x = this.gaze.z = 0;
    this.close = this.over = this.#walking = this.#way = 0;
    this.#off = false;
    this.#seen = 99;
  }

  /** `own` is true while the player has turned the view to where they want it. */
  step(world: World, craft: NonNullable<ReturnType<typeof playerCraft>>, dt: number, own: boolean): void {
    const { read, stick, wrecked } = craft.craft;
    const body = world.need(craft.entity, Body);
    const stands = read.landed && read.landedFor > 1.2 && !wrecked && stick.climb < 0.05;
    let spot: Spot | undefined;
    if (stands) {
      const all = [...world.content(SIGHTS).values()].flatMap((find) => find(world, craft.entity) ?? []);
      spot = all.find((s) => s.rare) ?? all.find((s) => !s.idle) ?? all[0];
      if (spot) {
        const { x, z } = spot.from ?? spot;
        const at = toSite({ x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) }, x, z);
        // Whoever goes round the nose does not take the camera along until they are clearly on the other side.
        if (this.#side === 0 || Math.abs(at.x) > 0.8) this.#side = at.x < 0 ? -1 : 1;
        this.#off = !spot.from && Math.hypot(at.x, at.z) > (this.#off ? OFF.until : OFF.from);
        this.#want = this.#off
          ? clamp(this.swing + wrapAngle(Math.atan2(at.x, -at.z) - this.swing), -FURTHEST, FURTHEST)
          : -this.#side * (ROUND + 0.4 * smoothstep(1.5, 5, -at.z));
        this.#seen = 0;
      } else if ((this.#seen += dt) > STAYS) {
        this.#want = 0;
        this.#off = false;
      }
    } else {
      this.#want = 0;
      this.#off = false;
      this.#seen = 99;
    }
    this.over = damp(this.over, this.#off ? 1 : 0, stands ? 1.1 : 3, dt);
    if (this.#want === 0 && Math.abs(this.swing) < 0.05) this.#side = 0;

    const most = Math.min(dt, 0.05);
    if (stands && own) this.#turning = damp(this.#turning, 0, 4, dt);
    else {
      const stiff = stands ? (this.#off ? 1.2 : 1.7) : 3.8;
      this.#turning += ((this.#want - this.swing) * stiff * stiff - this.#turning * 2 * stiff) * most;
    }
    this.swing = clamp(this.swing + this.#turning * most, -FURTHEST, FURTHEST);
    const reach = spot
      ? Math.min(0.32, 3.4 / Math.max(1, Math.hypot(spot.x - body.p.x, spot.z - body.p.z)))
      : 0;
    this.gaze.x = damp(this.gaze.x, spot ? (spot.x - body.p.x) * reach : 0, 1.6, dt);
    this.gaze.z = damp(this.gaze.z, spot ? (spot.z - body.p.z) * reach : 0, 1.6, dt);

    // From one place to stand to another it goes by way of the machine, or it would jump.
    const there = this.close > 0.002 ? this.#there : undefined;
    const wants = own ? undefined : spot?.from;
    const other = wants && there && Math.hypot(wants.x - there.from.x, wants.z - there.from.z) > 0.5;
    const from = other ? undefined : wants;
    if (spot && from) {
      // Whatever is there may walk off or climb up something, and then one looks after it.
      const { x, z, up = 0 } = spot;
      const at = there?.spot ?? { x, z, up };
      at.x = damp(at.x, x, 3, dt);
      at.z = damp(at.z, z, 3, dt);
      at.up = damp(at.up, up, 3, dt);
      this.#there = { spot: at, from };
    }
    // Slowly there, and further takes longer. Whoever wants to fly has it behind the tail again at once.
    const long = from ? Math.hypot(from.x - body.p.x, from.z - body.p.z) : 0;
    const pace = from ? lerp(1.5, 0.95, smoothstep(14, 45, long)) : stands ? 1.8 : 4.4;
    this.#walking += (((from ? 1 : 0) - this.close) * pace * pace - this.#walking * 2 * pace) * most;
    this.close = clamp(this.close + this.#walking * most, 0, 1);
    if (this.close < 0.002) this.#way = 0;
  }

  /**
   * Takes the eye and what it looks at along to where it stands when it has walked up to something. It goes round the
   * machine in the `middle` and never through it.
   */
  approach(eye: Vec3, at: Vec3, middle: Readonly<Vec3>, top: (x: number, z: number) => number): void {
    if (this.close < 0.002 || !this.#there) return;
    const { spot, from } = this.#there;
    const w = this.close;
    const ex = eye.x - middle.x;
    const ez = eye.z - middle.z;
    const tx = from.x - middle.x;
    const tz = from.z - middle.z;
    const here = Math.atan2(ex, -ez);
    let turn = wrapAngle(Math.atan2(tx, -tz) - here);
    // On the far side it could go either way. It keeps to the one it has begun.
    if (this.#way === 0) this.#way = turn < 0 ? -1 : 1;
    else if (Math.abs(turn) > 2.2 && turn * this.#way < 0) turn += this.#way * TAU;
    const a = here + turn * w;
    const far = lerp(Math.hypot(ex, ez), Math.hypot(tx, tz), w);
    eye.x = middle.x + Math.sin(a) * far;
    eye.z = middle.z - Math.cos(a) * far;
    eye.y = Math.max(lerp(eye.y, top(from.x, from.z) + EYES, w), top(eye.x, eye.z) + 1.2);
    at.x = lerp(at.x, spot.x, w);
    at.y = lerp(at.y, top(spot.x, spot.z) + spot.up + CHEST, w);
    at.z = lerp(at.z, spot.z, w);
  }
}
