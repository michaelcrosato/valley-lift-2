import { describe, expect, it } from 'vitest';
import { rotate3, vec3, type Vec3 } from '#kernel/index.ts';
import { downFrom, gripAt, HIGH, holder, keep, newPose, poseOf, RIM, rolling, TIPS, wheel } from './pose.ts';

const who = { x: 10, y: 3, z: -4, heading: 0.7 };
/** A spot of the table, in the world. */
const spot = (pose: ReturnType<typeof newPose>, at: Vec3): Vec3 => {
  const o = rotate3(vec3(), pose.q, at);
  return vec3(o.x + pose.p.x, o.y + pose.p.y, o.z + pose.p.z);
};
const lowest = (pose: ReturnType<typeof newPose>): number => {
  let low = Infinity;
  for (let i = 0; i < 72; i++) {
    const [s, c] = [Math.sin((i * Math.PI) / 36), Math.cos((i * Math.PI) / 36)];
    low = Math.min(
      low,
      spot(pose, vec3(RIM * c, HIGH, RIM * s)).y,
      spot(pose, vec3(0.42 * c, 0, 0.42 * s)).y,
    );
  }
  return low;
};

describe('a table on its rim', () => {
  it('stands on the lowest point of a wheel, its top towards whoever rolls it', () => {
    const pose = rolling(newPose(), who, 1.3);
    expect(lowest(pose)).toBeCloseTo(who.y, 2);
    const hub = spot(pose, vec3(0, HIGH, 0));
    const at = wheel(who);
    expect(hub.x).toBeCloseTo(at.x, 5);
    expect(hub.z).toBeCloseTo(at.z, 5);
    expect(hub.y).toBeCloseTo(who.y + RIM, 5);
    // Its feet are further away than its top.
    const away = (p: Vec3): number => Math.hypot(p.x - who.x, p.z - who.z);
    expect(away(spot(pose, vec3()))).toBeGreaterThan(away(hub) + 0.6);
  });

  it('rolls forward and does not slide', () => {
    const [d, r] = [0.01, 0.4];
    const ahead = { x: who.x + d * Math.sin(who.heading), z: who.z - d * Math.cos(who.heading) };
    const [a, b] = [rolling(newPose(), who, r), rolling(newPose(), { ...who, ...ahead }, r + d / RIM)];
    // The point of the rim that is on the ground is the one that stays where it is.
    let [least, where] = [Infinity, vec3()];
    for (let i = 0; i < 720; i++) {
      const at = vec3(RIM * Math.cos((i * Math.PI) / 360), HIGH, RIM * Math.sin((i * Math.PI) / 360));
      const [p, q] = [spot(a, at), spot(b, at)];
      const moved = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
      if (moved < least) [least, where] = [moved, p];
    }
    expect(least).toBeLessThan(0.0005);
    expect(where.y).toBeCloseTo(who.y, 2);
  });

  it('comes down on its feet without going through the ground, and without turning', () => {
    const rolled = 2.1;
    const stood = downFrom(who, rolled);
    const from = keep(rolling(newPose(), who, rolled));
    const s = { at: 'sets', since: 5, from, stood, rolled } as const;
    for (let t = 0; t <= TIPS; t += TIPS / 12) {
      const pose = poseOf(newPose(), s, 5 + t, who)!;
      expect(lowest(pose), `after ${t.toFixed(2)} s`).toBeGreaterThan(who.y - 0.06);
      expect(lowest(pose), `after ${t.toFixed(2)} s`).toBeLessThan(who.y + 0.12);
    }
    const [half, down] = [poseOf(newPose(), s, 5 + TIPS / 2, who)!, poseOf(newPose(), s, 20, who)!];
    expect(rotate3(vec3(), half.q, vec3(0, 1, 0)).y).toBeCloseTo(Math.SQRT1_2, 1);
    expect(rotate3(vec3(), down.q, vec3(0, 1, 0)).y).toBeCloseTo(1, 5);
    // The shortest way from one to the other is straight down.
    const dot = half.q.x * down.q.x + half.q.y * down.q.y + half.q.z * down.q.z + half.q.w * down.q.w;
    expect(2 * Math.acos(Math.min(1, Math.abs(dot)))).toBeCloseTo(Math.PI / 4, 1);
    // And whoever goes back to it to fetch it stands where they stood.
    const back = holder(stood, who.heading);
    expect(Math.hypot(back.x - who.x, back.z - who.z)).toBeLessThan(1e-9);
  });

  it('is held where its edge is', () => {
    const pose = rolling(newPose(), { ...who, heading: 0, x: 0, y: 0, z: 0 }, 0.9);
    const hub = spot(pose, vec3(0, HIGH, 0));
    const grip = gripAt(1);
    expect(Math.hypot(grip.x - hub.x, 0)).toBeLessThan(0.03);
    expect(Math.hypot(grip.y - hub.y, grip.z - hub.z)).toBeCloseTo(RIM, 1);
  });
});
