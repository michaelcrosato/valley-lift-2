import {
  dist3,
  lerp3,
  quatToHeading,
  rotate3,
  smoothstep,
  vec3,
  wrapAngle,
  type Quat,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { hoursAt, nextAt } from '#features/clock/api.ts';
import type { Strand } from '#features/telegraph/api.ts';
import { Ferry, ropeId } from './api.ts';
import { boatOf } from './boat.ts';
import { unseen } from './crew.ts';
import { HULL } from './hull.ts';
import { ACROSS, postAt, topOf, type Bank } from './water.ts';

/**
 * The rope from bank to bank, once she goes over. It runs along her side, so it is two ropes to whoever flies into it: one
 * to either post. Low enough to haul on, and high enough to run into.
 */

/** A fork with a roller in it stands at either end of her side that is up the river, as in assets/places/ferry.py. */
const ROLLER = { x: 1.38, y: 1.055, z: 2.6 } as const;
/** How high it is over her boards where somebody hauls on it, and how far in front of him. */
export const LINE_HIGH = 0.98;
export const AHEAD = 0.4;
/** How far it hangs down, as a share of its length. The river pulls at her, so it is never slack. */
export const HANGS = 0.013;
/** Out of the forks as long as she lies across the rope, radians. */
const TURNED = { out: 0.95, in: 0.3 } as const;
/** When it hangs there again after a night. */
const MENDED = 7.4;

export interface Pose {
  readonly p: Vec3;
  readonly q: Quat;
}
const onHer = ({ p, q }: Pose, x: number, y: number, z: number): Vec3 => {
  const o = rotate3(vec3(), q, vec3(x, y, z));
  return vec3(p.x + o.x, p.y + o.y, p.z + o.z);
};
/** Where one stands to haul on a rope that is up the river, however she lies, in her own axes. */
export const haulsAt = ({ q }: Pose): { x: number; z: number; turn: number } => {
  const turn = wrapAngle(ACROSS + Math.PI / 2 - quatToHeading(q));
  return { x: 0.72 * Math.sin(turn), z: -1.9 * Math.cos(turn), turn };
};

/** Where it comes to her from a bank. */
export const comesTo = (pose: Pose, from: Bank): Vec3 => {
  const { x, z, turn } = haulsAt(pose);
  const hands = onHer(pose, x + AHEAD * Math.sin(turn), HULL.deck + LINE_HIGH, z - AHEAD * Math.cos(turn));
  const fork = onHer(pose, ROLLER.x, ROLLER.y, from === 'teasel' ? -ROLLER.z : ROLLER.z);
  const off = Math.abs(wrapAngle(turn - Math.PI / 2));
  return lerp3(vec3(), hands, fork, smoothstep(TURNED.out, TURNED.in, off));
};

const NONE: readonly Strand[] = [];
/** What a helicopter can fly into. */
export const rope = (world: World): readonly Strand[] => {
  const s = world.state(Ferry);
  const b = s.up === null || s.torn !== null ? undefined : boatOf(world);
  if (!b) return NONE;
  return (['teasel', 'sorrel'] as const).map((at) => {
    const [from, to] = [topOf(world, at), comesTo(b.body, at)];
    return { id: ropeId(at), from, to, sag: dist3(from, to) * HANGS, drawn: true, rope: true };
  });
};

/** They splice it in the morning, and nobody has to see how. */
export const mend = (world: World): void => {
  const s = world.state(Ferry);
  if (s.torn === null || s.visit || hoursAt(world) < nextAt(s.torn + 1, MENDED)) return;
  if (unseen(world, postAt('sorrel'), postAt('teasel'))) s.torn = null;
};
