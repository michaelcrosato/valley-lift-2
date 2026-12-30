/** What the skids stand on, and what it has to say about that. Earth and grass say nothing: there it only thuds. */
import {
  burst,
  filter,
  hiss,
  level,
  mix as add,
  peak,
  RATE,
  ring,
  samples,
  shape,
  whiteNoise,
  type Samples,
} from '#audio/dsp.ts';
import { grains } from '#audio/stones.ts';
import type { GroundService, Tread } from '#features/ground/api.ts';
import type { CraftData } from '../api.ts';

/** How much of what carries the skids is each of these, 0 to 1. */
export interface Under {
  steel: number;
  stones: number;
  water: number;
}
const SAYS: Readonly<Record<Tread, readonly [what: keyof Under, much: number] | undefined>> = {
  steel: ['steel', 1],
  gravel: ['stones', 1],
  rock: ['stones', 0.75],
  dirt: ['stones', 0.35],
  water: ['water', 1],
  grass: undefined,
  forest: undefined,
  snow: undefined,
};

/** Asks at every point of the skids that touches. In the middle of a bounce none does, and then it is right below. */
export const underSkids = (
  ground: Pick<GroundService, 'tread'>,
  skids: CraftData['skids'],
  at: { readonly x: number; readonly y: number; readonly z: number },
): Under => {
  const out: Under = { steel: 0, stones: 0, water: 0 };
  const on = skids.filter((s) => s.on);
  const points = on.length ? on : [at];
  for (const { x, z } of points) {
    const says = SAYS[ground.tread(x, z, at.y)];
    if (says) out[says[0]] += says[1] / points.length;
  }
  return out;
};

/** Three tonnes settle into loose stones. */
export const crunch = (): Samples => {
  const seconds = 0.6;
  const x = grains(samples(seconds), {
    ...{ many: 420, seed: 1201, from: 0, to: 0.5 },
    loud: (t) => Math.exp(-t / 0.09) + 0.3 * Math.exp(-(((t - 0.17) / 0.05) ** 2)),
  });
  peak(x, 0.8);
  add(x, burst(0.4, 1202, { from: 260, to: 2400, dies: 0.07, rise: 0.006 }), 0.9);
  return peak(x, 0.85);
};

/** Steel planks, hooked into each other and never flat: the one that is hit rings, and the rest clatter after it. */
export const clank = (): Samples => {
  const x = samples(1.4);
  const next = hiss(1211);
  const plank = (pitch: number, dies: number): Samples =>
    ring(1, [
      { hertz: 236 * pitch, gain: 0.55, dies: dies * 1.2 },
      { hertz: 641 * pitch, gain: 0.5, dies },
      { hertz: 1247 * pitch, gain: 0.34, dies: dies * 0.75 },
      { hertz: 2093 * pitch, gain: 0.2, dies: dies * 0.5 },
      { hertz: 3370 * pitch, gain: 0.1, dies: dies * 0.3 },
    ]);
  add(x, burst(0.1, 1212, { from: 500, to: 6000, dies: 0.006, rise: 0.0006 }), 0.7);
  add(x, plank(1, 0.3), 1);
  for (let k = 0; k < 11; k++) {
    const after = 0.018 + 0.3 * Math.abs(next()) ** 1.5;
    add(
      x,
      plank(0.88 + 0.5 * Math.abs(next()), 0.03 + 0.07 * Math.abs(next())),
      0.5 * Math.exp(-after * 6),
      Math.round(after * RATE),
    );
  }
  return peak(x, 0.8);
};

/** Goes and comes as an edge catches and lets go. */
const catches = (x: Samples, seed: number, hertz: number, much: number): Samples => {
  const pull = level(filter(whiteNoise(x.length / RATE, seed), 'low', hertz), 0.4);
  return shape(x, (_, i) => Math.max(0.05, 0.5 + much * pull[i]!));
};

/** Skids drawn through stones. */
export const rake = (): Samples => {
  const seconds = 2.4;
  const x = samples(seconds);
  grains(x, { many: 1500, seed: 1221, from: 0, to: seconds, loud: () => 1, circle: true });
  level(x, 0.12);
  add(x, level(filter(filter(whiteNoise(seconds, 1222), 'low', 1500), 'high', 240), 0.1));
  return level(catches(x, 1223, 9, 0.9), 0.2);
};

/** Skids drawn over steel, which shrieks a little and is full of holes. */
export const grind = (): Samples => {
  const seconds = 2.6;
  const x = level(filter(whiteNoise(seconds, 1231), 'band', 2650, 5), 0.1);
  add(x, level(filter(whiteNoise(seconds, 1232), 'band', 1240, 7), 0.1));
  add(x, level(filter(whiteNoise(seconds, 1233), 'band', 410, 3), 0.07));
  catches(x, 1234, 14, 1.4);
  const next = hiss(1235);
  for (let k = 0; k < 34; k++)
    add(
      x,
      ring(0.12, [
        { hertz: 640 + 130 * next(), gain: 0.5, dies: 0.018 },
        { hertz: 1810 + 400 * next(), gain: 0.4, dies: 0.011 },
      ]),
      0.5 * Math.abs(next()),
      Math.round(((next() + 1) / 2) * (x.length - 1)),
      true,
    );
  return level(x, 0.2);
};
