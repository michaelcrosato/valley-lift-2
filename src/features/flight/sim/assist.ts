import {
  approach,
  clamp,
  damp,
  len3,
  lerp,
  rotate3,
  smoothstep,
  unrotate3,
  vec3,
  wrapAngle,
  type Vec3,
} from '#kernel/index.ts';
import type { BodyData } from '#features/physics/api.ts';
import {
  newHold,
  totalMass,
  type Airframe,
  type CraftData,
  type GuideData,
  type HangingData,
} from '../api.ts';
import { downwash, pitchFor, thrustFor, type Push } from './rotor.ts';

/** What the assist knows about the air and ground around it. */
export interface Senses {
  readonly push: Push;
  readonly density: number;
  /** Clear air under the skids, m. */
  readonly height: number;
  /** Share of the weight on the skids. */
  readonly standing: number;
  /** Any skid is on the ground. */
  readonly touching: boolean;
  /** One skid is on something, and under the other there is nothing. To let the weight down here would be to fall off. */
  readonly perched: boolean;
  /** How hard what it stands on turns it over to the right, N m. */
  readonly tips: number;
  /** Somebody beside it talks it in to a spot this near, and which way it has to point there. */
  readonly guide: GuideData | undefined;
  /** What hangs under it, and what the help believes that to pull with, N in world axes. */
  readonly hangs: HangingData | undefined;
  readonly felt: Vec3;
}

const G = 9.81;
/**
 * Seconds until the help knows that the air has changed. A person feels it in the seat first and moves the lever after.
 * That moment is all a player gets to feel of the ground cushion, of the surge as it leaves the hover, and of gusts.
 */
const FEELS = 1.1;
/** The same for the engine's pull on the nose. */
const TURNS = 0.2;
/** And how soon it knows what a load on a line weighs, 1/s. When one lets go of it, the machine jumps up. */
export const LIFTS = 2.2;
/** With something on the hook it leans no further than this, and brakes no harder. Whatever it leans, the load swings. */
const LADEN = { pitch: 0.32, roll: 0.42, brake: 0.16 } as const;
/**
 * It takes the swing out of a load by going after it a little: so many m/s2 for each metre the load is off, and for each
 * m/s it moves. While it does, it holds its own spot less firmly, or the two would rock each other. These three were worked
 * out together, for lines of 7 to 16 m and loads up to a quarter of the machine.
 */
const AFTER = { off: 0.2, swing: 0.3, spot: 0.22 } as const;
/**
 * It does not come down on what stands at the end of its line: so many metres stay between the hook and that, and no more of
 * the line than this hangs loose. Beside a load there may be a wall, or a flagpole.
 */
const CLEAR = 2;
const LOOSE = 2.2;
/** Too heavy to hover, it still leans forward by this share of what the hand asks for, to get to the speed that carries it. */
const GIVES = 0.6;
/** And sinking for want of power, it means to get back no more than so many metres of what it lost. */
const KEEPS = 1.5;
/**
 * With one skid on a wall it goes on flying and only leans on that, with this share of its weight, or a little more with
 * the lever pushed down. That is enough for the wind not to push it off, and not enough to tip it over the edge.
 *
 * Its foot is held then, and all of it stands on that like a broom on a finger: what turns it is slower, and wants to go on.
 * So it steers against that so many times as hard, and against how fast it goes.
 */
const LEANS = { on: 0.18, down: 0.2, firm: 5, calm: 4 } as const;
/**
 * Somebody who talks it in is heard this far from the spot, and this high above it, metres. It holds more firmly to what
 * they say, waits so high above that until it is over it and still, and then comes down slowly, m/s.
 */
const TALKED = {
  near: 2.6,
  above: 6,
  slow: 1.6,
  firm: 0.8,
  quick: 1.1,
  waits: 0.45,
  off: 0.2,
  still: 0.4,
  sinks: 0.5,
} as const;
const up = vec3();
const spin = vec3();
const own = vec3();

/** Follows a command the way a heavy thing can: it eases in and out instead of jumping. */
const follow = (at: number, rate: number, want: number, quick: number, dt: number): [number, number] => {
  const pull = quick * quick * (want - at) - 2 * quick * rate;
  const r = rate + pull * dt;
  return [at + r * dt, r];
};

/**
 * Turns what the player asks for into lever positions, the way a stability system and a good co-pilot would. It only
 * ever moves the levers: the rotor does the rest, so weight, wind, torque and the ground still matter.
 *
 *   full   the stick sets how far it leans, let go and it stops and hovers; the climb control sets how fast it climbs.
 *          It never leans further than the engine can carry, so holding the stick forward is always safe
 *   light  the same, but nobody stops it, holds its height or slows it before the ground
 *   raw    the stick tilts the rotor and the climb control moves the lever. Good luck.
 */
export const flyLevers = (a: Airframe, c: CraftData, b: BodyData, s: Senses, dt: number): void => {
  const { stick, lever, hold: h, rotor } = c;
  const { handling } = a;
  const mass = totalMass(a, c);
  // A load on a line weighs on the rotor, but the machine is no heavier for it: it does not have to be turned or stopped.
  const { hangs } = s;
  const stands = hangs !== undefined && hangs.low < 0.1;
  const hung = Math.max(0, -s.felt.y);
  const weight = mass * G + hung;
  const laden = Math.min(1, (hung / weight) * 9);

  // Directions and speeds as the pilot sees them.
  const heading = c.read.heading;
  const fx = Math.sin(heading);
  const fz = -Math.cos(heading);
  const forward = b.v.x * fx + b.v.z * fz;
  const right = -b.v.x * fz + b.v.z * fx;
  const speed = Math.hypot(forward, right);
  unrotate3(spin, b.q, b.w);
  const noseDownRate = -spin.x;
  const rollRate = -spin.z;
  const yawRate = -spin.y;

  // What the air does now, and what the help believes.
  const wash = (rotor.inflow * s.push.cushion) / Math.max(s.push.hover, 3);
  const learn = (from: number, to: number, seconds: number): number =>
    from + (to - from) * (1 - Math.exp(-dt / seconds));

  if (c.assist === 'raw') {
    const quick = 1 - Math.exp(-dt / 0.06);
    lever.forward += (stick.pitch * a.rotor.tiltMax * 0.8 - noseDownRate * 0.12 - lever.forward) * quick;
    lever.right += (stick.roll * a.rotor.tiltMax * 0.6 - rollRate * 0.03 - lever.right) * quick;
    lever.collective = clamp(lever.collective + stick.climb * 0.09 * dt, a.rotor.pitchMin, a.rotor.pitchMax);
    const hold = (c.drive / a.tail.at.z / a.tail.thrustMax) * 0.9;
    lever.pedal = clamp(hold - stick.yaw * 0.55 + yawRate * 0.35, -0.6, 1);
    Object.assign(h, newHold(), { wash, gust: s.push.gust, drive: c.drive });
    return;
  }

  const full = c.assist === 'full';
  // Once a skid is down and the hand is not pulling up, let it settle. Otherwise it would hang there, half flying.
  const perched = s.perched && stick.climb < 0.05;
  const standing =
    !s.perched && (s.standing > 0.25 || (s.touching && stick.climb < 0.05 && Math.abs(b.v.y) < 0.9));

  // ---- how far to lean

  const slow = full ? 1 - smoothstep(9, 24, speed) : 0;
  const freeP = 1 - smoothstep(0.02, 0.35, Math.abs(stick.pitch));
  const freeR = 1 - smoothstep(0.02, 0.35, Math.abs(stick.roll));
  // Level for the rotor is not level for the cabin: the mast leans forward and the tail rotor pushes right.
  const levelP = -a.rotor.mastTilt;
  const levelR = -clamp((0.85 * c.tail.thrust) / weight, -0.12, 0.12);

  // How far it is from the spot it is talked in to, to the side and up.
  const { guide } = s;
  const aside = guide ? Math.hypot(guide.x - b.p.x, guide.z - b.p.z) : Infinity;
  const above = guide ? b.p.y - guide.y : Infinity;
  const talked = full && aside < TALKED.near && above > -TALKED.near && above < TALKED.above;

  let pullP = 0;
  let pullR = 0;
  if (slow > 0 && !standing) {
    // Stop, then stay over the same spot.
    if (freeP * freeR > 0.98 && speed < 1.2) h.spot ??= { x: b.p.x, z: b.p.z };
    else h.spot = null;
    if (h.spot && guide && talked && speed < TALKED.slow) h.spot = { x: guide.x, z: guide.z };
    // What stands on the ground is lifted from right above. On the way up it goes there by itself.
    if (hangs && stands && stick.climb > 0.05 && freeP * freeR > 0.98 && s.height > 1.5)
      h.spot = { x: b.p.x + hangs.off.x, z: b.p.z + hangs.off.z };
    let backF = 0;
    let backR = 0;
    if (h.spot) {
      const dx = h.spot.x - b.p.x;
      const dz = h.spot.z - b.p.z;
      backF = clamp(dx * fx + dz * fz, -4, 4);
      backR = clamp(-dx * fz + dz * fx, -4, 4);
    }
    // A light touch works against this, so it means a walking pace: enough to line up with a pad.
    const close = talked || s.perched;
    const firm = close ? TALKED.firm : lerp(0.55, AFTER.spot, laden);
    const hard = lerp(0.23, LADEN.brake, laden);
    pullP =
      clamp((backF * firm - forward) / (G * (close ? TALKED.quick : 1.5)) + stick.pitch * 0.25, -hard, hard) *
      slow *
      freeP;
    pullR =
      clamp((backR * firm - right) / (G * (close ? TALKED.quick : 1.4)) + stick.roll * 0.25, -hard, hard) *
      slow *
      freeR;
    // What it leans on holds it better than it could. To pull at that would tear it loose.
    if (perched) {
      pullP = 0;
      pullR = 0;
    }
    // The wind keeps its direction when the nose turns, so what was learned about it has to turn the other way.
    const swung = yawRate * dt;
    const before = h.forwardSum;
    h.forwardSum += h.rightSum * swung;
    h.rightSum -= before * swung;
    // Learn what it takes to stand still here, but only while standing still, and forget it when moving off. A wrong
    // lesson learned while braking would pull against the player's hand later.
    const calm = freeP * freeR * (1 - smoothstep(1.5, 3.5, speed));
    const forget = 1 - Math.exp(-0.7 * (1 - calm) * dt);
    const some =
      (s.perched ? 0 : 0.024) * calm * (1 - smoothstep(0.01, 0.06, Math.hypot(stick.pitch, stick.roll))) * dt;
    h.forwardSum = clamp(h.forwardSum + (backF * 0.3 - forward) * some, -0.06, 0.06);
    h.rightSum = clamp(h.rightSum + (backR * 0.3 - right) * some, -0.06, 0.06);
    h.forwardSum -= h.forwardSum * forget;
    h.rightSum -= h.rightSum * forget;
  } else {
    h.spot = null;
    h.forwardSum = damp(h.forwardSum, 0, standing ? 0.6 : 0.25, dt);
    h.rightSum = damp(h.rightSum, 0, standing ? 0.6 : 0.25, dt);
  }

  if (full && hangs && laden > 0 && !standing) {
    const x = (hangs.off.x * AFTER.off + hangs.swing.x * AFTER.swing) / G;
    const z = (hangs.off.z * AFTER.off + hangs.swing.z * AFTER.swing) / G;
    // At speed the load trails behind, and there is no spot to stay over.
    const calm = laden * lerp(0.35, 1, slow);
    pullP += clamp(x * fx + z * fz, -0.12, 0.12) * calm * lerp(0.6, 1, freeP);
    pullR += clamp(-x * fz + z * fx, -0.12, 0.12) * calm * lerp(0.6, 1, freeR);
  }

  // Let go at speed and it brakes with the nose up, but not so much that it floats upwards.
  const floats = smoothstep(0.4, 3.2, b.v.y - h.climb);
  const gently = lerp(0.16, LADEN.brake, laden);
  const ease = full && !standing ? gently * smoothstep(8, 20, forward) * freeP * freeR * (1 - floats) : 0;
  // Forward, but not further than the engine can hold it up.
  const ahead = stick.pitch > 0 ? stick.pitch * (1 - h.back) : stick.pitch;

  // Leaning while standing on the skids would only drag them about.
  const loose = 1 - smoothstep(0.1, 0.8, s.standing);
  // Close to the ground there is no room to lean: the tail is long and the blades are longer.
  const room = full ? lerp(0.13, 1, smoothstep(0.4, 7, s.height)) : 1;
  const leanP = clamp(ahead * (hangs ? LADEN.pitch : handling.pitchMax) + pullP - ease, -room, room);
  const leanR = clamp(stick.roll * (hangs ? LADEN.roll : handling.rollMax) + pullR, -room, room);
  const wantP = (levelP + leanP + h.forwardSum) * loose;
  const wantR = (levelR + leanR + h.rightSum) * loose;
  [h.pitch, h.pitchRate] = follow(h.pitch, h.pitchRate, wantP, 5.2, dt);
  [h.roll, h.rollRate] = follow(h.roll, h.rollRate, wantR, 6.4, dt);
  if (standing) {
    // On a slope it stands the way the ground is. Follow it, so lifting off does not start with a lurch.
    h.pitch = damp(h.pitch, -c.read.pitch, 6 * (1 - loose), dt);
    h.roll = damp(h.roll, c.read.roll, 6 * (1 - loose), dt);
  }

  // The direction its roof should point, compared with where it does point.
  const tp = Math.tan(clamp(h.pitch, -1, 1));
  const tr = Math.tan(clamp(h.roll, -1.1, 1.1));
  up.x = fx * tp - fz * tr;
  up.y = 1;
  up.z = fz * tp + fx * tr;
  const l = len3(up);
  up.x /= l;
  up.y /= l;
  up.z /= l;
  unrotate3(own, b.q, up);
  const errP = Math.atan2(-own.z, Math.max(own.y, 0.05));
  const errR = Math.atan2(own.x, Math.max(own.y, 0.05));

  // Gains come from the craft's own weight and rotor, so a heavier one feels heavier without losing control.
  const grip =
    a.rotor.stiffness * (rotor.speed / a.rotor.speed) ** 2 +
    Math.max(rotor.thrust, weight * 0.3) * a.rotor.hub.y;
  const quickP = grip / b.inertia.x;
  const quickR = grip / b.inertia.z;
  const wp = 2.5;
  const wr = 3.4;
  h.pitchSum = clamp(h.pitchSum + errP * dt * 1.1 * loose, -0.3, 0.3) * (standing ? 1 - dt : 1);
  h.rollSum = clamp(h.rollSum + errR * dt * 1.3 * loose, -0.3, 0.3) * (standing ? 1 - dt : 1);
  const cycP =
    (wp * wp * (errP + 0.8 * h.pitchSum) + 2 * wp * (h.pitchRate - noseDownRate)) / quickP +
    a.rotor.lag * noseDownRate;
  const cycR =
    (wr * wr * (errR + 0.8 * h.rollSum) * (s.perched ? LEANS.firm : 1) +
      2 * wr * (h.rollRate - rollRate) * (s.perched ? LEANS.calm : 1)) /
      quickR +
    a.rotor.lag * rollRate -
    // The disc leans towards the wall it stands on, or that would push it off.
    (s.perched ? s.tips / grip : 0);
  const reach = a.rotor.tiltMax * (0.12 + 0.88 * loose);
  lever.forward = clamp(cycP, -reach, reach);
  lever.right = clamp(cycR, -reach, reach);

  // ---- which way to point

  const quickTurn = handling.yawRate * (1 - 0.45 * smoothstep(12, 40, speed));
  const swing = smoothstep(9, 20, forward);
  const bank = clamp(h.roll - levelR, -1, 1);
  // Lean into a turn and the nose follows, so it does not skid sideways.
  let turn = stick.yaw * quickTurn + (swing * G * Math.tan(bank)) / Math.max(forward, 12);
  if (Math.abs(stick.yaw) < 0.02 && swing < 0.05 && !standing) {
    if (h.heading === null && Math.abs(yawRate) < 0.12) h.heading = heading;
    // Who talks it in says that too, if it points nearly the right way already.
    if (h.heading !== null && s.guide && h.spot && Math.abs(wrapAngle(s.guide.heading - heading)) < 0.5)
      if (h.spot.x === s.guide.x && h.spot.z === s.guide.z) h.heading = s.guide.heading;
    if (h.heading !== null) turn += clamp(wrapAngle(h.heading - heading) * 1.4, -0.5, 0.5);
  } else h.heading = null;
  if (standing) turn = stick.yaw * quickTurn * (1 - smoothstep(0.25, 0.7, s.standing));
  const errY = turn - yawRate;
  h.yawSum = clamp(h.yawSum + errY * dt * 0.9 * loose, -0.5, 0.5) * (standing ? 1 - 2 * dt : 1);
  // Pedal is how hard the tail rotor pushes the nose left, so turning right means easing off.
  h.drive = learn(h.drive, c.drive, TURNS);
  const balance = h.drive / a.tail.at.z / a.tail.thrustMax;
  const authority = (a.tail.thrustMax * a.tail.at.z) / b.inertia.y;
  const pedal = balance - (errY * 3.4 + h.yawSum * 2.2) / authority;
  lever.pedal += (clamp(pedal, -0.65, 1) - lever.pedal) * (1 - Math.exp(-dt / 0.05));

  // ---- how much to pull

  const air = s.push;
  const dead = c.engine !== 'running' && c.engine !== 'starting' && !standing;
  let climb = stick.climb > 0 ? stick.climb * handling.climb : stick.climb * handling.descend;
  if (full) {
    // Slow down before the ground, and do not sink into its own downwash. That is slower the lighter it is.
    if (climb < 0) {
      climb = Math.max(climb, -(1.05 + 0.5 * Math.max(0, s.height)));
      // What hangs under it gets there first. Once that stands, there is no hurry, and it does not sit down on it.
      if (hangs && !stands) climb = Math.max(climb, -(0.7 + 0.45 * hangs.low));
      else if (hangs && Math.hypot(hangs.off.x, hangs.off.z) < 4)
        climb = Math.max(climb, clamp(Math.max(CLEAR + hangs.off.y, hangs.slack - LOOSE) * 0.8, -0.6, 0.5));
      climb = Math.max(climb, -0.43 * downwash(a.rotor, s.density, weight) - 5 * smoothstep(7, 15, speed));
    }
    if (dead) {
      // Nothing to hold it up. Spend what the blades have left on a gentle arrival.
      climb = Math.min(climb, -(0.7 + 0.35 * Math.max(0, s.height)));
      h.height = null;
    } else if (Math.abs(stick.climb) < 0.02 && !standing) {
      if (h.height === null && Math.abs(b.v.y) < 0.7 && Math.abs(h.climb) < 0.4) h.height = b.p.y;
      if (h.height !== null) climb = clamp((h.height - b.p.y) * 0.9, -2.5, 2.5);
    } else h.height = null;
    if (talked && !s.perched && !standing) {
      // Not down beside it. It waits above that until it is lined up, and then it comes down softly.
      const lined = aside < TALKED.off && speed < TALKED.still;
      const lift = TALKED.waits - above;
      if (!lined && lift > climb * 0.5) {
        climb = Math.max(climb, clamp(lift * 1.2, -1, 1.2));
        if (h.height !== null) h.height = Math.max(h.height, b.p.y + lift);
      } else if (lined && climb < 0)
        climb = Math.max(climb, -TALKED.sinks - Math.max(0, above - TALKED.sinks));
    }
  } else h.height = null;
  // A line that goes taut with a jerk breaks. Take up the last of it slowly, and the load comes off the ground softly.
  if (full && hangs && hangs.low < 0.25) climb = Math.min(climb, 0.9 + 0.8 * hangs.slack);
  const was = h.climb;
  h.climb = approach(h.climb, climb, (climb > h.climb ? 6 : 7) * dt);
  // What the hand asks for it gives at once. What the air does it only leans against.
  const asked = ((h.climb - was) / dt) * 0.8;

  rotate3(own, b.q, { x: 0, y: 1, z: 0 });
  const tilt = Math.max(0.5, own.y);
  let thrust: number;
  if (standing && stick.climb <= 0.03) {
    // Let the weight down onto the skids.
    h.light = approach(h.light, 0.12, 0.75 * dt);
    h.climb = 0;
    thrust = weight * h.light;
  } else if (standing) {
    // Lift smoothly: light on the skids first, then away.
    h.light = approach(Math.max(h.light, 0.12), 1.12, (0.22 + 0.75 * stick.climb) * dt);
    thrust = weight * h.light;
    h.climb = Math.max(0, b.v.y);
  } else if (perched) {
    // It stays in the air, and leans on what it touches.
    h.light = 1;
    h.climb = 0;
    h.height = null;
    const leans = lerp(LEANS.on, LEANS.down, clamp(-stick.climb, 0, 1));
    thrust = (weight * (1 - leans) - mass * clamp(b.v.y * 1.6, -3, 3)) / tilt;
  } else {
    h.light = clamp(rotor.thrust / weight, 0.12, 1.1);
    const err = clamp(asked + (h.climb - b.v.y) * 1.15, -5.5, 5.5);
    thrust = (mass * (G + err) + hung) / tilt;
  }
  if (dead && s.height > 12) {
    // No engine. The air it falls through keeps the blades turning if they are flat enough. What speed they have is
    // for the last few metres.
    thrust = weight * clamp(1 + (rotor.speed / a.rotor.speed - 0.98) * 7, 0.08, 1.15);
  }
  // Never ask for more than the gearbox can carry.
  const tailCost = 0.075 * a.engine.power;
  const best = thrustFor(a.rotor, rotor, air, s.density, a.engine.power * 1.02 - tailCost);
  // Run out of power on the way forward, and it lifts the nose a little instead of sinking.
  const spare =
    (thrustFor(a.rotor, rotor, air, s.density, a.engine.power * 0.96 - tailCost) - thrust) / weight;
  // Slow, and with air below, that would keep it slow for ever: the speed it does not get is what would carry it. There it
  // leans on, and gives away some of its height until it has the speed, but not the last metre.
  const most = 1 - GIVES * smoothstep(1.2, 3, s.height) * (1 - smoothstep(14, 26, forward));
  if (!full || standing || stick.pitch < 0.05) h.back = approach(h.back, 0, dt);
  else h.back = clamp(h.back - clamp(spare * (spare < 0 ? 1.7 : 1), -0.35, 0.25) * dt, 0, most);
  // The height it cannot hold is gone. Without this it would come to rest over the grass and then climb back up by itself.
  if (h.height !== null && thrust > best) h.height = Math.min(h.height, b.p.y + KEEPS);
  thrust = clamp(thrust, weight * 0.08, Math.max(best, weight * 0.3));
  // Except where a moment late is too late: its own downwash coming back up at it, and no engine.
  const seconds = dead ? 0.05 : wash > Math.max(1.05, h.wash) ? 0.15 : FEELS;
  h.wash = learn(h.wash, clamp(wash, 0, 2), seconds);
  h.gust = learn(h.gust, air.gust, dead ? 0.05 : FEELS);
  const flow = h.wash * downwash(a.rotor, s.density, thrust) + air.through - air.gust + h.gust;
  const pitch = clamp(
    pitchFor(a.rotor, rotor, air, s.density, thrust, flow),
    a.rotor.pitchMin,
    a.rotor.pitchMax,
  );
  const ready = smoothstep(0.55, 0.92, rotor.speed / a.rotor.speed);
  const target = a.rotor.pitchMin + (pitch - a.rotor.pitchMin) * ready;
  lever.collective += clamp((target - lever.collective) * (1 - Math.exp(-dt / 0.07)), -0.5 * dt, 0.5 * dt);
};
