import { hash2, lerp, smoothstep, type World } from '#kernel/index.ts';
import { between } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { TEASEL } from './api.ts';

/** Short is 1 and long is 3, as everywhere in the world. It is the one letter she knows. */
const S = [1, 1, 1];
/** Seconds a short one lasts. She is nine, and a mirror is heavy after two years. */
export const UNIT = 0.32;
/** And seconds until she begins again. */
const REST = 3.6;
/** Seconds in which the mirror turns into the sun. */
const TURNS = 0.07;
/** She does not always hit you: that is how bright the worst of them are. */
const WORST = 0.3;

const LETTER = S.reduce((sum, long) => sum + long + 1, 0) * UNIT;
const ROUND = LETTER + REST;

/** How much of the sun the mirror throws at you, 0 to 1. */
export const flash = (time: number): number => {
  const round = Math.floor(time / ROUND);
  let t = time - round * ROUND;
  for (const [i, long] of S.entries()) {
    const lasts = long * UNIT;
    if (t < 0) return 0;
    if (t < lasts)
      return (
        smoothstep(0, TURNS, t) *
        smoothstep(lasts, lasts - TURNS, t) *
        lerp(WORST, 1, Math.sqrt(hash2(round, i, 71)))
      );
    t -= lasts + UNIT;
  }
  return 0;
};

/** The sun stands in her window from then on, and until then. */
export const sunny = between(7.2, 17.2);
/** Metres from which one could still see it. Further off she only hears you. */
const FAR = 3400;

/** Whether she is at it: there is sun, and somebody up there who has not come down yet. */
export const signals = (world: World): boolean => {
  const you = playerAt(world);
  const c = playerCraft(world)?.craft;
  if (!you || !c || c.wrecked || c.read.landed || !sunny(world)) return false;
  const { x, z } = world.define(PLACES, TEASEL);
  return Math.hypot(you.x - x, you.z - z) < FAR && rainAt(world, x, z) < 0.05 && !blind(world, TEASEL);
};
