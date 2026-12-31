import {
  copy3,
  copyQ,
  headingToQuat,
  lerp3,
  mulQ,
  nlerpQ,
  quat,
  smoothstep,
  vec3,
  type Quat,
  type Vec3,
} from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import type { Stood, TableData } from './api.ts';

/** How far it is from the middle to the rim, and how high it stands. As assets/blender/furniture.py builds it. */
export const RIM = 0.62;
export const HIGH = 0.74;
/** Seconds to tip it onto its rim, or down again. */
export const TIPS = 1.5;
/** So far to the right of whoever has it is the middle between its feet: while it stands, and while they roll it. */
const ASIDE = { stands: 1.25, rolls: 1.2 } as const;

/** Where it is, by the middle between its feet. */
export interface Pose {
  readonly p: Vec3;
  readonly q: Quat;
}
export interface Bearer {
  readonly x: number;
  /** How high the ground is under the table. */
  readonly y: number;
  readonly z: number;
  readonly heading: number;
}
export const newPose = (): Pose => ({ p: vec3(), q: quat() });
/** A copy to keep. */
export const keep = ({ p, q }: Pose): Pose => ({ p: copy3(vec3(), p), q: mulQ(q, quat()) });

const HALF = Math.SQRT1_2;
/** A quarter turn to the left, so that its top looks at whoever has it. */
const LAID = quat(0, 0, HALF, HALF);

/**
 * On its rim, beside somebody, on their right. It goes with them like a wheel: its top looks at them, its legs stick out on
 * the other side, and it has turned by so much.
 */
export const rolling = (o: Pose, who: Bearer, rolled: number): Pose => {
  Object.assign(o.p, { ...fromSite(who, ASIDE.rolls, 0), y: who.y + RIM });
  copyQ(o.q, mulQ(mulQ(headingToQuat(who.heading), LAID), headingToQuat(-rolled)));
  return o;
};
/** Where the lowest point of its rim is then. */
export const wheel = (who: Pick<Bearer, 'x' | 'z' | 'heading'>): { x: number; z: number } =>
  fromSite(who, ASIDE.rolls - HIGH, 0);
/** Where it stands once they have tipped it back onto its legs from there. */
export const downFrom = (who: Bearer, rolled: number): Stood => ({
  ...fromSite(who, ASIDE.stands, 0),
  y: who.y,
  heading: who.heading - rolled,
});
/** Where somebody stands who has it on their right and looks that way. */
export const holder = (
  at: { readonly x: number; readonly z: number },
  heading: number,
): { x: number; z: number; heading: number } => ({
  ...fromSite({ ...at, heading }, -ASIDE.stands, 0),
  heading,
});

/** How far a hand has got with it, 0 while it stands and 1 on its rim. */
export const tipped = ({ at, since }: Pick<TableData, 'at' | 'since'>, time: number): number => {
  if (at === 'rolls') return 1;
  const t = smoothstep(0, TIPS, time - since);
  return at === 'tips' ? t : at === 'sets' ? 1 - t : 0;
};
/** Where that hand is, in the axes of somebody 1.76 m tall: on the edge of it, and then on top of the wheel. */
export const gripAt = (t: number): Vec3 =>
  vec3(0.62 - 0.17 * t, HIGH + 0.02 + (2 * RIM - HIGH) * t, -0.12 + 0.02 * t);

const end = newPose();
const place = (o: Pose, { x, y, z, heading }: Stood): Pose => {
  Object.assign(o.p, { x, y, z });
  copyQ(o.q, headingToQuat(heading));
  return o;
};
/** Where it is at that moment, unless it is slung or there is none. `who` has it in their hands. */
export const poseOf = (
  out: Pose,
  s: Pick<TableData, 'at' | 'since' | 'from' | 'stood' | 'rolled'>,
  time: number,
  who: Bearer | undefined,
): Pose | undefined => {
  switch (s.at) {
    case 'none':
    case 'slung':
      return undefined;
    case 'stands':
      return s.stood ? place(out, s.stood) : undefined;
    case 'rolls':
      return who && rolling(out, who, s.rolled);
    default: {
      // From how it stood onto its rim, or from there onto its legs.
      if (!s.from || !who) return undefined;
      const t = smoothstep(0, TIPS, time - s.since);
      const to = s.at === 'tips' ? rolling(end, who, s.rolled) : s.stood && place(end, s.stood);
      if (!to) return undefined;
      lerp3(out.p, s.from.p, to.p, t);
      nlerpQ(out.q, s.from.q, to.q, t);
      return out;
    }
  }
};
