import type { World } from '#kernel/index.ts';
import { between, isDark } from '#features/clock/api.ts';
import { blind } from '#features/fog/api.ts';
import { findPerson, wave, type Errand, type PersonData } from '#features/people/api.ts';
import { PLACES, playerAt, standAt } from '#features/places/api.ts';
import { Glass, TOWN } from './api.ts';
import { far } from './windows.ts';

/**
 * The first window that gets its glass is the one before Tilda's radio. From then on she sits there by day, sees you come,
 * and is seen: the room behind it is `desk` in assets/places/sorrel.py.
 */
export const WATCHER = 'tilda';
const SPOT = 'desk';
const DAY = between(7.6, 17.8);
/** So many seconds after you have landed she comes out to you, as she always has. */
const GREETS = 14;
/** The first time she runs in to look out of it, m/s. She sets off within so many seconds, or has better things to do. */
const RUNS = 3;
const STARTS = 2;
const TAKES = 24;
/** And looks for so long. */
const LOOKS = 9;
/** She waves to whoever is nearer than this, metres, for so many seconds at a time. */
const SEES = 170;
const WAVES = 3.2;
const RESTS = 2.6;

const deskAt = (world: World): Errand => {
  const place = world.define(PLACES, TOWN);
  return standAt(place, place.spots![SPOT]!);
};

/** Where she would be. */
export const atDesk = (world: World, p: PersonData): Errand | undefined => {
  const { glass, look } = world.state(Glass);
  if (p.who !== WATCHER || glass === 0) return undefined;
  const at = { ...deskAt(world), stays: true } as const;
  if (look !== null) return at;
  const you = playerAt(world);
  const waited = you?.place === TOWN && you.craft.read.landed && you.craft.read.landedFor > GREETS;
  return DAY(world) && !waited ? { ...at, idle: true } : undefined;
};

/** The first pane is in, and whoever brought it stands outside. */
export const calledIn = (world: World): void => {
  const you = playerAt(world);
  const s = world.state(Glass);
  if (you?.place === TOWN && you.craft.read.landed && !s.looked && !isDark(world) && !blind(world, TOWN))
    s.look = world.time;
};

/** Ten times a second: what she does there. */
export const lookOut = (world: World): void => {
  const s = world.state(Glass);
  const p = findPerson(world, WATCHER);
  const at = deskAt(world);
  const there = p?.busy === null && p.way.length === 0 && far(p, at) < 0.2;
  s.desk = there ? (s.desk ?? world.time) : null;
  if (s.look !== null) {
    const ago = world.time - s.look;
    const comes = p !== undefined && (there || far(p.way.at(-1) ?? p, at) < 0.3);
    const enough = s.desk !== null && world.time - s.desk > LOOKS;
    if (enough || ago > TAKES || (ago > STARTS && !comes)) s.look = null;
    else if (p && p.way.length > 0) p.pace = RUNS;
  }
  if (!there) return;
  const you = playerAt(world);
  if (!you || far(you, at) > SEES || isDark(world) || blind(world, TOWN)) return;
  if (!s.looked && you.place === TOWN && you.craft.read.landed) {
    s.looked = true;
    world.emit('glass:looks', {});
  }
  if (world.time > p.waves + RESTS) wave(world, WATCHER, WAVES);
};
