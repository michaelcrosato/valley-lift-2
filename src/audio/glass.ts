import { Rng } from '#kernel/index.ts';
import { burst, filter, level, mix as add, peak, RATE, ring, samples, type Samples } from '#audio/dsp.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** How often in a second a rotor knocks at the floor for which these are made. At another speed they are played faster. */
export const BEAT = 10.8;

/**
 * A pane that stands on edge in a slot of wood and knocks against it. `sings` is for how long it rings: hardly at all
 * while it is held, and longer the looser it is.
 */
const knock = (rng: Rng, hertz: number, sings: number): Samples =>
  add(
    ring(
      Math.max(0.03, sings * 6),
      // What a plate rings with is not in tune with itself.
      [1, 1.73, 2.64, 3.87].map((k, n) => ({
        hertz: hertz * k * rng.range(0.97, 1.03),
        gain: [0.7, 1, 0.6, 0.3][n]! * rng.range(0.6, 1),
        dies: sings / (1 + 0.55 * n),
      })),
    ),
    burst(0.012, Math.floor(rng.next() * 1e6), { from: 1500, to: 9000, dies: 0.0016 }),
    0.35,
  );

/** Two dozen panes, each with a voice of its own. */
const voices = (rng: Rng): number[] => Array.from({ length: 24 }, () => 1500 * 2 ** rng.range(0, 1.25));

/** Panes in their crates on a floor that trembles: a tick here and there, in time with the rotor. Without a seam. */
export const ticks = (): Samples => {
  const rng = new Rng(1209);
  const beats = 40;
  const x = samples(beats / BEAT);
  const all = voices(rng);
  for (let n = 0; n < beats * 2; n++)
    add(
      x,
      knock(rng, rng.pick(all), rng.range(0.004, 0.011)),
      rng.range(0.25, 1) ** 2,
      Math.floor((((n / 2 + rng.range(0, 0.22)) % beats) / BEAT) * RATE),
      true,
    );
  return level(x, 0.05);
};

/** All of them at once, as hard as they can without breaking. */
export const rattle = (): Samples => {
  const rng = new Rng(1210);
  const beats = 40;
  const x = samples(beats / BEAT);
  const all = voices(rng);
  for (let n = 0; n < beats; n++)
    for (const [k, hertz] of all.entries())
      if (rng.chance(0.62))
        add(
          x,
          knock(rng, hertz, rng.range(0.006, 0.026)),
          rng.range(0.2, 1) ** 1.6 * (n % 2 === 0 ? 1 : 0.6),
          // Most of them at the same moment, and some on the rebound.
          Math.floor(
            (((n + (k % 3 === 0 ? rng.range(0.3, 0.6) : rng.range(0, 0.16))) % beats) / BEAT) * RATE,
          ),
          true,
        );
  return level(x, 0.12);
};

/** A pane goes: it cracks, and the pieces drop to the bottom of the crate. */
export const snap = (): Samples => {
  const rng = new Rng(1211);
  const x = samples(1.15);
  add(x, peak(burst(0.06, 1212, { from: 1200, to: 14000, dies: 0.005 }), 1));
  add(x, knock(rng, 2350, 0.07), 0.9);
  add(x, knock(rng, 3900, 0.045), 0.6, at(0.006));
  for (let n = 0; n < 26; n++) {
    const t = 0.05 + 0.75 * rng.next() ** 1.7;
    add(
      x,
      knock(rng, 2600 * 2 ** rng.range(0, 1.5), rng.range(0.008, 0.045)),
      0.5 * Math.exp(-t / 0.3) * rng.next(),
      at(t),
    );
  }
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.85);
};

/** What is left of them slides about at the bottom of the crate. Without a seam. */
export const shards = (): Samples => {
  const rng = new Rng(1213);
  const beats = 40;
  const x = samples(beats / BEAT);
  for (let n = 0; n < beats * 7; n++)
    add(
      x,
      knock(rng, 3300 * 2 ** rng.range(0, 1.2), rng.range(0.003, 0.02)),
      rng.next() ** 3,
      Math.floor((((n / 7 + rng.range(0, 0.1)) % beats) / BEAT) * RATE),
      true,
    );
  return level(filter(x, 'high', 2200), 0.06);
};
