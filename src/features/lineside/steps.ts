import { clamp01, smoothstep, type World } from '#kernel/index.ts';
import { leftIn } from '#features/cargo/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { SOUP, type Does, type LinesideData } from './api.ts';

/** Seconds that these take. The others last until he is there. */
const LASTS: Partial<Record<Does, number>> = {
  pulls: 5,
  ties: 7,
  raises: 15,
  binds: 7,
  takes: 2.2,
  leans: 3,
  slides: 4.4,
  hauls: 6.5,
  twists: 7.5,
  marks: 4,
  lowers: 3,
  lifts: 2.4,
  stows: 2,
  unloads: 1.8,
  pitches: 14,
  lights: 9,
  opens: 1.8,
  folds: 1.6,
  packs: 10,
  loads: 1.2,
  rises: 0.9,
  collects: 1.1,
  counts: 6.4,
  serves: 3.6,
  clears: 0.9,
};
/** How much of what he is at is done, 0 to 1. */
export const shareOf = (world: World, { does, since }: LinesideData): number =>
  Math.min(1, (world.time - since) / (LASTS[does] ?? 1));
export const isDone = (world: World, { does, since }: LinesideData): boolean =>
  world.time - since >= (LASTS[does] ?? 0);

/** While he counts: the lid goes off, he counts from the one share to the other, and it goes on again. */
export const COUNTS = [0.22, 0.86] as const;
/** How far off the lid of the pot is, 0 on it to 1 leaning against the box. */
export const lidOff = (world: World, s: LinesideData): number => {
  const share = shareOf(world, s);
  if (s.does === 'counts') return smoothstep(0.08, 0.2, share) * (1 - smoothstep(0.89, 0.98, share));
  if (s.does === 'serves') return smoothstep(0.08, 0.3, share);
  return s.box?.open ? 1 : 0;
};
/** Spoons he has counted so far. */
export const counted = (world: World, s: LinesideData): number => {
  if (s.does !== 'counts') return s.fed?.spoons ?? 0;
  const all = s.box ? leftIn(world, { kind: SOUP, condition: s.box.left }) : 0;
  return Math.round(all * clamp01((shareOf(world, s) - COUNTS[0]) / (COUNTS[1] - COUNTS[0])));
};

/** On the day after a whole pot of soup everything goes that much quicker. After half a pot, half as much. */
const QUICKER = 0.3;
export const vigour = (world: World, { fed }: LinesideData, hours = hoursAt(world)): number =>
  1 +
  (fed?.day === Math.floor(hours / 24)
    ? (QUICKER * fed.spoons) / leftIn(world, { kind: SOUP, condition: 1 })
    : 0);

/** Seconds of work at an iron arm with the way there, and at a pole with a ladder, without the way with the cart. */
export const AT_ARM = 24;
export const AT_POLE = 92;
export const NEW_POLE = 36;
export const FROM_GROUND = LASTS.hauls!;

/** The part of `slides` in which the upper half goes up. After that the ladder leans over against the pole. */
export const SLIDES = 0.78;
/** It goes up in a few long shoves: how far it is after a share of them, and how high the hands are, both 0 to 1. */
export const shove = (share: number): { readonly far: number; readonly hands: number } => {
  const n = 4;
  const k = Math.min(share, 1) * n;
  const i = Math.min(Math.floor(k), n - 1);
  const t = k - i;
  const up = Math.sin(Math.min(1, t / 0.7) * (Math.PI / 2));
  return { far: (i + up) / n, hands: t < 0.7 ? up : (1 - t) / 0.3 };
};
