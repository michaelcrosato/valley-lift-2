import { lerp, smoothstep } from '#kernel/index.ts';

/**
 * The day of an oven. All of it is sums about hours, so that the hours can also go by at once.
 */

/** One crate of flour is one batch, kg. With less than the least it is not worth the wood. */
export const BATCH = 330;
export const LEAST = 90;
/** So many loaves come out of a whole one, two kilos each. */
const LOAVES = 240;
export const loavesOf = (kg: number): number => Math.round((kg / BATCH) * LOAVES);

/**
 * He gets up before everybody else, so that his smoke stands over the fog when you wake up, and there is a queue when the
 * first job of the day gets you there. At noon he lights it once more, if there is enough for tomorrow too.
 */
export const MORNING = 5.5;
const NOON = 12.6;
/** Later than this nobody would get any of it today. */
const LAST = 15.5;
/** From the first flame to the first loaf, hours: the stones have to get hot, and then the fire comes out. */
export const BAKES = 2.2;
/** So many of them later the oven is shut, with the bread in it. */
export const SHUT = 1.75;
/** So long after it came out the rest of it is gone too. */
export const SELLS = 2.4;
/** After so many hours without bread, they come at once when there is some. */
export const LONG = 26;

/**
 * Whether he lights it now, at `now` hours, when he last did at `last`, with so much flour in the cellar. Bread that is
 * still to be baked today comes first, and bread for tomorrow before a second batch.
 */
export const lights = (now: number, last: number, flour: number): boolean => {
  const hour = now % 24;
  if (hour < MORNING || hour > LAST || now - last < BAKES + 0.3) return false;
  const today = Math.floor(last / 24) === Math.floor(now / 24);
  return today ? hour >= NOON && last % 24 < NOON && flour >= 2 * BATCH : flour >= LEAST;
};

/**
 * How hard the fire burns so many hours after it was lit, 0 to 1. It is raked out before the bread goes in, and what is
 * left in the ash goes on smoking for hours.
 */
export const heat = (hours: number): number => {
  if (hours < 0 || hours > 11) return 0;
  const up = smoothstep(0, 0.12, hours);
  const raked = smoothstep(1.3, 1.9, hours);
  const cold = smoothstep(4.5, 11, hours);
  return up * lerp(lerp(1, 0.5, raked), 0, cold);
};

/** When the shutters open and when they close for a batch, in the same hours. */
export const sells = (lit: number): { readonly from: number; readonly to: number } => ({
  from: lit + BAKES,
  to: lit + BAKES + SELLS,
});
