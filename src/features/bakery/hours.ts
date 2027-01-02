import type { World } from '#kernel/index.ts';
import { HOUR, hoursAt } from '#features/clock/api.ts';
import { findPerson, type Errand, type PersonData } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import type { BakeryData } from './api.ts';
import { byTurns, comes, free, placeIn, TALKS } from './line.ts';
import { BAKES, loavesOf, sells } from './oven.ts';
import { BAKER, COUNTER, far, SELLER, spot, wants } from './town.ts';
import { fill, shift } from './work.ts';

/** How finely the hours are gone through that nobody saw. */
const STEP = 0.1;
/** Nobody is put anywhere while somebody is so close that they would see it, metres. */
const SEEN = 600;

const put = (p: PersonData, { x, z, heading }: Errand): void => {
  Object.assign(p, { x, z, x0: x, z0: z, y: null, heading, face: heading, way: [] });
};

/** So many hours went by at once. Batches were baked and sold in them, and everybody stands where they would by now. */
export const catchUp = (world: World, s: BakeryData, hours: number): void => {
  const now = hoursAt(world);
  for (let t = now - hours; t <= now; t += STEP) if (wants(world, s, t)) fill(world, s, t);
  s.line = [];
  s.news = null;
  s.deal = 'waits';
  if (!s.batch) return;
  const { from, to } = sells(s.batch.lit);
  s.out = now >= s.batch.lit + BAKES;
  s.open = s.out && now >= from && now < to;
  s.loaves = s.out && now < to ? loavesOf(s.batch.kg) : 0;
  if (now >= to) return;
  const turns = byTurns(world).filter((p) => comes(s, p.who) <= now);
  // Each of them takes as long at the counter as they would have.
  const each = ((TALKS[0] + TALKS[1]) / 2 + 4) / HOUR;
  const served = s.open ? Math.min(turns.length, Math.floor((now - from) / each)) : 0;
  s.had = turns.slice(0, served).map((p) => p.who);
  s.loaves -= s.open ? served : 0;
  s.line = turns
    .slice(served)
    .filter((p) => free(world, p))
    .map((p) => p.who);
  const you = playerAt(world);
  if (you && far(you, spot(world, COUNTER)) < SEEN) return;
  for (const [i, who] of s.line.entries()) {
    const p = findPerson(world, who);
    if (p) put(p, placeIn(world, i));
  }
  for (const who of [BAKER, SELLER]) {
    const p = findPerson(world, who);
    const at = p && free(world, p) ? shift(world, s, p) : undefined;
    if (p && at) put(p, at);
  }
};
