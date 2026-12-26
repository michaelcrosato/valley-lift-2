import { dist3, type World } from '#kernel/index.ts';
import { hoursAt, nextAt } from '#features/clock/api.ts';
import { BRACKETS } from '#features/narrows/api.ts';
import type { Strand } from '#features/telegraph/api.ts';
import { Wire, type Strung } from './api.ts';
import { seenFrom } from './drum.ts';
import { across, sagOf } from './paying.ts';

/** What the wire across the gap is called once it hangs there and somebody runs into it. */
export const GAP = 'six-arch gap';
/** When it hangs there again after a night, and from how far off nobody sees how it is done. */
const MENDED = 7.4;
const UNSEEN = 420;

const NONE: readonly Strand[] = [];
const known = new WeakMap<Strung, readonly Strand[]>();
/** The wire across the gap, as long as both its ends are fast. */
export const overGap = (world: World): readonly Strand[] => {
  const { strung } = world.state(Wire);
  if (!strung?.fast || !strung.last) return NONE;
  let s = known.get(strung);
  if (!s) {
    const { first: from, last: to, out } = strung;
    s = [{ id: GAP, from, to, sag: sagOf(out, dist3(from, to)), drawn: true }];
    known.set(strung, s);
  }
  return s;
};

/** Somebody has flown into it. */
export const tear = (world: World): void => {
  const s = world.state(Wire);
  s.strung = null;
  s.torn = hoursAt(world);
};

/** It takes them a night and a morning. */
export const mend = (world: World): void => {
  const s = world.state(Wire);
  if (s.torn === null || s.strung || hoursAt(world) < nextAt(s.torn + 1, MENDED)) return;
  const [first, last] = [BRACKETS.far.at, BRACKETS.hers.at];
  if (seenFrom(world, last) < UNSEEN) return;
  s.torn = null;
  s.strung = { first: { ...first }, tied: true, last: { ...last }, fast: true, out: across(first, last) };
};
