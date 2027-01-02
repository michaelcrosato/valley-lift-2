import { clamp01, smoothstep, type GameEvents, type World } from '#kernel/index.ts';
import { trembles } from '#features/cargo/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { workingOn } from '#features/jobs/api.ts';
import { findPerson, seated } from '#features/people/api.ts';
import { Butter, BUTTER, TALKS } from './api.ts';

/** So little of it is rocking, and more is rattling. */
const ROCKS = 0.5;
/** Seconds of rocking that it takes, and of rattling until she is as wide awake as before. */
const DROPS = 13;
const ROUSES = 9;
/** What gets through to somebody who sleeps, and for how long it may before she wakes up, seconds of the shudder. */
const THROUGH = 0.6;
const STANDS = 3;
/** How quickly she settles again, 1/s. */
const SETTLES = 0.2;
/** Seconds on the ground. It is the quiet that wakes them. */
const QUIET = 4.5;

/** On the way home she tells you that she is not tired. Fly calmly, and she is asleep before she has finished. */
export const nap = (world: World, dt: number): void => {
  const s = world.state(Butter);
  const p = findPerson(world, TALKS);
  const you = playerCraft(world);
  const along = workingOn(BUTTER, 'home')(world) && p && you && seated(p, you.entity);
  if (!along) {
    if (s.nap && p) delete p.drowsy;
    s.nap = null;
    return;
  }
  const n = (s.nap ??= { drowsy: 0, asleep: false, stirs: 0, quiet: 0 });
  const { read } = you.craft;
  const much = trembles(read);
  if (n.asleep) {
    n.quiet = read.landed ? n.quiet + dt : 0;
    n.stirs = clamp01(n.stirs + (much > THROUGH ? (much - THROUGH) / STANDS : -SETTLES) * dt);
    if (n.stirs >= 1) wake(world, 'shaken');
    else if (n.quiet > QUIET) wake(world, 'quiet');
  } else if (!read.landed) {
    n.drowsy = clamp01(n.drowsy + (much < ROCKS ? dt / DROPS : -dt / ROUSES));
    if (n.drowsy >= 1) {
      Object.assign(n, { asleep: true, stirs: 0, quiet: 0 });
      world.emit('butter:asleep', { asleep: true });
    }
  }
  p.drowsy = n.asleep ? 1 - 0.35 * n.stirs : 0.72 * smoothstep(0.35, 1, n.drowsy);
};

export const wake = (world: World, by: GameEvents['butter:awake']['by']): void => {
  const { nap: n } = world.state(Butter);
  if (!n?.asleep) return;
  Object.assign(n, { asleep: false, drowsy: 0, stirs: 0, quiet: 0 });
  world.emit('butter:awake', { by });
};
/** Nobody sleeps through a bump from below. */
export const bumped = (world: World, e: GameEvents['flight:touchdown']): void => {
  if (mine(world, e) && e.grade !== 'soft') wake(world, 'bump');
};
