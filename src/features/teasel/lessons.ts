import { lerp, type World } from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { said } from '#features/talk/api.ts';
import { Teasel, TEASEL } from './api.ts';
import { signals, type Sign } from './mirror.ts';

/** Seconds in which she tries it out on her blanket before she tries it on you. */
const TRIES = 14;
/** How high her window is over the green, metres. */
const WINDOW = 6;
/** Metres from which you can tell a short one from a long one. */
const READS = 2200;

/** She has been told about the long one that everybody forgets. */
const knowsV = (world: World): boolean => said('teasel.v.none')(world) || said('teasel.word.oser')(world);

/** What the girl at the window sends. It follows from what has been said on the air, and down on their green. */
export const signOf = (world: World): Sign => {
  if (said('teasel.breakfast', 3)(world) || said('teasel.breakfast.dare', 3)(world)) return 'TILDA';
  if (said('teasel.lesson.er', TRIES)(world)) return knowsV(world) ? 'OVER' : 'OSER';
  if (knowsV(world)) return 'V';
  // The first time she leaves it out as well, and then it is the letter she has always sent.
  if (said('teasel.lesson.v', TRIES)(world)) return 'S';
  return said('teasel.lesson.o', TRIES)(world) ? 'O' : 'S';
};

/** Whether there is no hill between her window and you. */
const clear = (world: World): boolean => {
  const you = playerAt(world);
  if (!you) return false;
  const ground = world.use(Ground);
  const { x, z } = world.define(PLACES, TEASEL);
  if (Math.hypot(you.x - x, you.z - z) > READS) return false;
  const y = ground.height(x, z) + WINDOW;
  for (let t = 0.04; t < 0.97; t += 0.06)
    if (ground.height(lerp(x, you.x, t), lerp(z, you.z, t)) > lerp(y, you.y, t)) return false;
  return true;
};

/** Counts for how long you could have seen what she sends. */
export const look = (world: World, dt: number): void => {
  const s = world.state(Teasel);
  const sign = signOf(world);
  if (s.seen.sign !== sign) s.seen = { sign, seconds: 0 };
  if (signals(world) && clear(world)) s.seen.seconds += dt;
};

/** Condition: she sends this, and you could have read it so many times over. */
export const reads =
  (sign: Sign, seconds: number) =>
  (world: World): boolean => {
    const { seen } = world.state(Teasel);
    return seen.sign === sign && seen.seconds >= seconds && signals(world) && clear(world);
  };
