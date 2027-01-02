import {
  add3,
  copy3,
  copyQ,
  headingToQuat,
  lerp3,
  mulQ,
  nlerpQ,
  quat,
  rotate3,
  smoothstep,
  vec3,
  type Quat,
  type Vec3,
} from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import type { BicycleData, Stood } from './api.ts';

/** Where it is, by the spot on the ground midway between its wheels. */
export interface Pose {
  readonly p: Vec3;
  readonly q: Quat;
}
/** Somebody who wheels it, and the helicopter it is strapped to, wherever these are in the picture or in the game. */
export interface Bearers {
  readonly who?: { readonly x: number; readonly y: number; readonly z: number; readonly heading: number };
  readonly craft?: { readonly p: Readonly<Vec3>; readonly q: Readonly<Quat> };
}

/** Where it is from whoever wheels it: on their right, and a little behind their hand. */
export const BESIDE = { x: 0.55, z: -0.18 } as const;
/** The grip that hand is on, in the axes of somebody 1.76 m tall. */
export const GRIP = { x: 0.26, y: 0.98, z: -0.3 } as const;
/** Strapped to the step of a Heron, on the left. In its axes. */
export const STRAPPED = { x: -1.47, y: -1.66, z: 0.55 } as const;
/** Seconds to lift it onto the step, and over a wall. */
export const LIFTS = { up: 1.8, over: 2.6 } as const;
/** Seconds to put two straps on. */
export const TIES = 5.5;

const place = (o: Pose, { x, y, z, heading }: Stood): Pose => {
  Object.assign(o.p, { x, y, z });
  copyQ(o.q, headingToQuat(heading));
  return o;
};
const strapped = (o: Pose, craft: NonNullable<Bearers['craft']>): Pose => {
  add3(o.p, rotate3(o.p, craft.q, STRAPPED), craft.p);
  copyQ(o.q, craft.q);
  return o;
};
/** Where it is beside somebody. */
export const beside = (who: NonNullable<Bearers['who']>): Stood => ({
  ...fromSite(who, BESIDE.x, BESIDE.z),
  y: who.y,
  heading: who.heading,
});
/** Where somebody stands who has it on their right, there. */
export const holder = (at: Stood): { x: number; z: number; heading: number } => ({
  ...fromSite(at, -BESIDE.x, -BESIDE.z),
  heading: at.heading,
});

const end: Pose = { p: vec3(), q: quat() };
/** How far somebody has got who lifts it, 0 to 1. */
export const lifted = ({ at, since }: BicycleData, time: number): number =>
  at === 'up' || at === 'over' ? smoothstep(0, LIFTS[at], time - since) : at === 'aboard' ? 1 : 0;

/** Which of the two straps are round it: the one in front, and the one behind. */
export const tied = (
  { at, his, undone }: Pick<BicycleData, 'at' | 'his' | 'undone'>,
  time: number,
): readonly [front: boolean, behind: boolean] => {
  if (at !== 'aboard') return [false, false];
  const on = his.does === 'straps' ? (time - his.since) / TIES : 1;
  return [on > 0.45 && undone < 1, on > 0.9 && undone < 0.5];
};

/** Where it is at that moment, or nothing if there is none. */
export const poseOf = (
  out: Pose,
  s: BicycleData,
  time: number,
  { who, craft }: Bearers,
): Pose | undefined => {
  if (s.at === 'rolls') return who && place(out, beside(who));
  if (s.at === 'aboard') return craft && strapped(out, craft);
  if (s.at === 'up' || s.at === 'over') {
    const to = s.at === 'up' ? craft && strapped(end, craft) : s.stood && place(end, s.stood);
    if (!s.from || !to) return undefined;
    const t = lifted(s, time);
    lerp3(out.p, s.from.p, to.p, t);
    out.p.y += Math.sin(Math.PI * t) * (s.at === 'up' ? 0.1 : 0.22);
    nlerpQ(out.q, s.from.q, to.q, t);
    return out;
  }
  return s.stood ? place(out, s.stood) : undefined;
};
export const newPose = (): Pose => ({ p: vec3(), q: quat() });
/** A copy to keep. */
export const keep = ({ p, q }: Pose): Pose => ({ p: copy3(vec3(), p), q: mulQ(q, quat()) });
