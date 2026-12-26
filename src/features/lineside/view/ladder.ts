import {
  clamp,
  headingToQuat,
  lerp,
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
import { RUNG } from '#world/ladder.ts';
import { toSite, type Site } from '#world/site.ts';
import { SHOULDER } from '#view/figure.ts';
import type { Does } from '../api.ts';
import { shove, SLIDES } from '../steps.ts';
import { HALF, type Ladder } from '../stops.ts';

/**
 * Where the ladder is: its lower half stands or lies with its foot at `p`, runs up along its own y axis and is climbed on
 * its z side. The upper half has been pushed up along it by so many metres.
 */
export interface LadderAt {
  readonly p: Vec3;
  readonly q: Quat;
  readonly slid: number;
}

/** Somebody or something on the ground that looks some way. */
export interface Stands {
  readonly at: Readonly<Vec3>;
  readonly heading: number;
}

const about = (axis: 'x' | 'z', angle: number): Quat => {
  const q = quat(0, 0, 0, Math.cos(angle / 2));
  q[axis] = Math.sin(angle / 2);
  return q;
};
const spot = ({ at, heading }: Stands, x: number, y: number, z: number): Vec3 => {
  const p = rotate3(vec3(), headingToQuat(heading), vec3(x, y, z));
  return vec3(at.x + p.x, at.y + p.y, at.z + p.z);
};
/** Upright, facing somebody who looks along `heading`, and leaning so far away from them. */
const upright = (heading: number, lean: number): Quat => mulQ(headingToQuat(heading), about('x', -lean));

/** On the cart: the height of the lower half, and where its middle lies. */
const LIES = { y: 1.112, z: -0.75 } as const;
/** On the left shoulder. The same numbers are in assets/places/freight.py, where it hangs on a figure. */
const HANGS = { out: (-38 * Math.PI) / 180, y: -0.176, z: -1.85 } as const;
/** On edge, its foot ahead and its top behind. */
const EDGEWISE = quat(0.5, -0.5, -0.5, 0.5);
/** While he stands it up: how far it leans towards him, first beside him and then before him, and how far beside him. */
const UNDER = { lean: (28 * Math.PI) / 180, aside: -0.34 } as const;
const UP = (-2 * Math.PI) / 180;

const onCart = (cart: Stands, along: number): LadderAt => {
  const middle = spot(cart, 0, LIES.y, LIES.z);
  const p = spot({ at: middle, heading: along }, 0, 0, -HALF / 2);
  return { p, q: upright(along + Math.PI, Math.PI / 2), slid: 0 };
};
export const onShoulder = (him: Stands): LadderAt => {
  const down = about('z', HANGS.out);
  const { x, y, z } = rotate3(vec3(), down, vec3(0, HANGS.y, HANGS.z));
  return {
    p: spot(him, SHOULDER[0] + x, SHOULDER[1] + y, SHOULDER[2] + z),
    q: mulQ(mulQ(headingToQuat(him.heading), down), EDGEWISE),
    slid: 0,
  };
};
const between = (a: LadderAt, b: LadderAt, t: number, high = 0): LadderAt => {
  const p = lerp3(vec3(), a.p, b.p, t);
  p.y += high * Math.sin(Math.PI * t);
  return { p, q: nlerpQ(quat(), a.q, b.q, t), slid: lerp(a.slid, b.slid, t) };
};

/** How far its upper half has to go up. */
const reaches = ({ long }: Ladder): number => clamp(RUNG * Math.ceil((long - HALF) / RUNG - 0.01), 0, 3.3);

const leaning = (l: Ladder): LadderAt => ({
  p: l.foot,
  q: upright(Math.atan2(l.up.x, -l.up.z), Math.acos(l.up.y)),
  slid: reaches(l),
});

/** What he does with it, how much of that is done, and where he and his cart stand meanwhile. */
export const ladderAt = (
  does: Does,
  share: number,
  cart: Stands & { readonly along: number },
  him: Stands,
  ladder: Ladder | undefined,
): LadderAt => {
  const lies = onCart(cart, cart.along);
  if (!ladder) return lies;
  const { foot, heading } = ladder;
  const standing: LadderAt = { p: foot, q: upright(heading, UP), slid: 0 };
  /** From the shoulder to where it stands by itself: its foot goes down ahead of him, then it comes up. */
  const rises = (t: number): LadderAt => {
    const here = { at: him.at, heading };
    const under: LadderAt = {
      p: spot({ at: foot, heading }, UNDER.aside, 0, 0),
      q: mulQ(mulQ(headingToQuat(heading), about('x', UNDER.lean - Math.PI / 2)), EDGEWISE),
      slid: 0,
    };
    const first = smoothstep(0, 0.55, t);
    const then = smoothstep(0.5, 1, t);
    return then > 0 ? between(under, standing, then) : between(onShoulder(here), under, first);
  };
  const slides = (t: number): LadderAt => {
    const end = leaning(ladder);
    const lean = smoothstep(SLIDES, 1, t);
    return { ...between(standing, end, lean), slid: end.slid * shove(t / SLIDES).far };
  };
  switch (does) {
    case 'takes':
      return between(lies, onShoulder({ at: him.at, heading: cart.along }), smoothstep(0.36, 1, share), 0.12);
    case 'stows':
      return between(onShoulder({ at: him.at, heading: cart.along }), lies, smoothstep(0, 0.64, share), 0.12);
    case 'brings':
    case 'returns':
      return onShoulder(him);
    case 'leans':
      return rises(share);
    case 'lifts':
      return rises(1 - share);
    case 'slides':
      return slides(share);
    case 'lowers':
      return slides(1 - share);
    case 'climbs':
    case 'hauls':
    case 'twists':
    case 'steps':
    case 'marks':
    case 'descends':
      return leaning(ladder);
    default:
      return lies;
  }
};

/** The middle of the bundle on the cart, in the axes of that, and how high it is in somebody's arms, and how far ahead. */
const LOADED = vec3(0.235, 0.655, -0.25);
const ARMS = { high: 0.98, ahead: 0.36 } as const;
/** How far it has to go, in the axes of the cart, into the arms of somebody who stands beside that and looks at it. */
export const inArms = (cart: Site, him: { readonly x: number; readonly z: number }): Vec3 => {
  const at = toSite(cart, him.x, him.z);
  return vec3(at.x - Math.sign(at.x) * ARMS.ahead - LOADED.x, ARMS.high - LOADED.y, at.z - LOADED.z);
};

/** Half the angle between the crossed legs of the stool, open and folded. The same measures as in assets/blender/parts.py. */
const OPEN = Math.atan2(0.34, 0.44);
const SHUT = 0.05;
/** How much of its height and of its depth it has when it is so far open. */
export const unfolds = (share: number): { readonly high: number; readonly deep: number } => {
  const a = lerp(SHUT, OPEN, smoothstep(0.1, 0.9, share));
  return { high: Math.cos(a) / Math.cos(OPEN), deep: Math.sin(a) / Math.sin(OPEN) };
};
