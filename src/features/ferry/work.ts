import type { World } from '#kernel/index.ts';
import { dayOf } from '#features/clock/api.ts';
import { engage, findPerson, letGo, sendHome, type PersonData } from '#features/people/api.ts';
import { hears } from '#features/teasel/api.ts';
import { Ferry } from './api.ts';
import { boatOf, put, type Boat } from './boat.ts';
import { BY, LUKA, OLEG, unseen } from './crew.ts';
import { theirs } from './luka.ts';
import { his } from './oleg.ts';
import { STONES } from './water.ts';

/** Who works on her, from the moment somebody has asked for you until she goes over, and how all that ends. */

const home = (world: World, p: PersonData | undefined): void => {
  if (p?.busy !== BY) return;
  p.holds = null;
  p.chats = 0;
  sendHome(world, p);
};

/** Everything is as it was: she lies on the stones, and nobody has been near her. */
export const afresh = (world: World): void => {
  const s = world.state(Ferry);
  put(world, 'stones');
  const since = world.time;
  s.his = { does: 'waits', since };
  s.theirs = { does: 'away', since };
  Object.assign(s, { ends: { teasel: null, sorrel: null }, short: 0, wet: 0, buckets: 0 });
  home(world, findPerson(world, LUKA));
};
export const begin = (world: World): void => {
  afresh(world);
  engage(world, OLEG, BY);
};

/** Ten times a second, while you work for him. */
export const work = (world: World, b: Boat, seconds: number): void => {
  his(world, b, seconds);
  if (world.state(Ferry).up === null) theirs(world, b);
};

/**
 * It came to nothing. Whoever sits in your helicopter gets out when it lands. Whoever is out there stays where he is until
 * nobody sees how he gets home.
 */
export const stop = (world: World): void => {
  const s = world.state(Ferry);
  if (s.up !== null) return;
  const p = findPerson(world, OLEG);
  if (p?.busy !== BY) return;
  p.works = null;
  p.tool = null;
  p.hand = null;
  const b = boatOf(world);
  if (b) b.slung.held = false;
  s.thrown = null;
  if (!p.aboard) return;
  p.holds = null;
  letGo(world, OLEG, BY);
};

/** Every two seconds. */
export const tidy = (world: World, on: boolean): void => {
  const s = world.state(Ferry);
  if (s.heard === null && hears()(world)) s.heard = dayOf(world);
  if (on || s.up !== null) return;
  const b = boatOf(world);
  if (!b) {
    put(world, 'stones');
    return;
  }
  const [him, her] = [findPerson(world, OLEG), findPerson(world, LUKA)];
  const out = [him, her].filter((p) => p?.busy === BY);
  const moved = s.at !== 'stones' || out.length > 0 || s.his.does !== 'waits';
  if (!moved || b.slung.craft !== null) return;
  if (!unseen(world, b.body.p, STONES, ...out.map((p) => p!))) return;
  home(world, him);
  afresh(world);
};
