import { hash2, lerp, smoothstep, type World } from '#kernel/index.ts';
import { between } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { findPerson, indoors } from '#features/people/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { NELA, TEASEL } from './api.ts';

/** Short is 1 and long is 3, as everywhere in the world. These are the letters somebody nine years old has got so far. */
const MORSE = {
  ...{ S: [1, 1, 1], O: [3, 3, 3], V: [1, 1, 1, 3], E: [1], R: [1, 3, 1] },
  ...{ T: [3], I: [1, 1], L: [1, 3, 1, 1], D: [3, 1, 1], A: [1, 3] },
} as const;
/** What she sends. OSER is what becomes of OVER when somebody forgets the long one in V. */
export type Sign = 'S' | 'O' | 'V' | 'OSER' | 'OVER' | 'TILDA';

/** Seconds a short one lasts. She is nine, and a mirror is heavy after two years. */
export const UNIT = 0.32;
/** How many of those lie between two letters, and seconds until she begins again. */
const GAP = 3;
const REST = 3.6;
/** Seconds in which the mirror turns into the sun. */
const TURNS = 0.07;
/** She does not always hit you: that is how bright the worst of them are. */
const WORST = 0.3;

interface Flash {
  readonly from: number;
  readonly lasts: number;
}
/** Every flash of a word, in seconds from its beginning, and how long all of it takes with the rest behind it. */
const spelt = (word: Sign): { readonly flashes: readonly Flash[]; readonly round: number } => {
  const flashes: Flash[] = [];
  let at = 0;
  for (const letter of word) {
    for (const long of MORSE[letter as keyof typeof MORSE]) {
      flashes.push({ from: at * UNIT, lasts: long * UNIT });
      at += long + 1;
    }
    at += GAP - 1;
  }
  return { flashes, round: (at - GAP) * UNIT + REST };
};
const SPELT: Readonly<Record<Sign, ReturnType<typeof spelt>>> = {
  ...{ S: spelt('S'), O: spelt('O'), V: spelt('V') },
  ...{ OSER: spelt('OSER'), OVER: spelt('OVER'), TILDA: spelt('TILDA') },
};
/** Seconds from the beginning of one to the beginning of the next. */
export const roundOf = (word: Sign): number => SPELT[word].round;

/** How much of the sun the mirror throws at you, 0 to 1. */
export const flash = (time: number, word: Sign): number => {
  const { flashes, round } = SPELT[word];
  const n = Math.floor(time / round);
  const t = time - n * round;
  const i = flashes.findLastIndex((f) => f.from <= t);
  const f = flashes[i];
  if (!f) return 0;
  const u = t - f.from;
  if (u >= f.lasts) return 0;
  return (
    smoothstep(0, TURNS, u) *
    smoothstep(f.lasts, f.lasts - TURNS, u) *
    lerp(WORST, 1, Math.sqrt(hash2(n, i, 71)))
  );
};

/** The sun stands in her window from then on, and until then. */
export const sunny = between(7.2, 17.2);
/** Metres from which one could still see it. Further off she only hears you. */
const FAR = 3400;

/** She has come down, and there is nobody at the window. */
const out = (world: World): boolean => {
  const she = findPerson(world, NELA);
  return she !== undefined && !indoors(world, she);
};
/** Whether she is at it: there is sun, and somebody up there who has not come down yet. */
export const signals = (world: World): boolean => {
  const you = playerAt(world);
  const c = playerCraft(world)?.craft;
  if (!you || !c || c.wrecked || c.read.landed || !sunny(world) || out(world)) return false;
  const { x, z } = world.define(PLACES, TEASEL);
  return Math.hypot(you.x - x, you.z - z) < FAR && rainAt(world, x, z) < 0.05 && !blind(world, TEASEL);
};
