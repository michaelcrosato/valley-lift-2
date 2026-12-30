import { lerp, smoothstep, TAU } from '#kernel/index.ts';
import { burst, filter, hiss, mix as add, peak, RATE, ring, samples, type Samples } from '#audio/dsp.ts';

interface Voice {
  readonly seconds: number;
  /** Hertz where it begins and where it ends. In between it is a little higher. */
  readonly from: number;
  readonly to: number;
  /** How often a second it shakes, and how hard, 0 to 1. */
  readonly shakes: number;
  readonly hard: number;
  /** How long its throat is: 1 for a ewe, less for a lamb, and all it says is higher. */
  readonly long: number;
  readonly seed: number;
}

/** What a throat and a mouth do to a voice: at which pitches they ring, how wide, and how loud. An "e" said through the nose. */
const RINGS = [
  [520, 110, 1],
  [1450, 160, 0.62],
  [2450, 240, 0.4],
  [3500, 380, 0.16],
] as const;

/**
 * A sheep says "meh": it hums with its mouth shut, opens it, and shakes all the way to the end. That is a buzz from the
 * throat, and a mouth in front of it.
 */
export const bleat = ({ seconds, from, to, shakes, hard, long, seed }: Voice): Samples => {
  const buzz = samples(seconds + 0.08);
  const next = hiss(seed);
  let phase = 0;
  let rough = 0;
  for (let i = 0; i < buzz.length; i++) {
    const s = i / RATE;
    const t = Math.min(1, s / seconds);
    // It takes a moment before the shaking starts, and it gets slower.
    const shake = Math.sin(TAU * shakes * s * (1 - 0.1 * t)) * hard * smoothstep(0.1, 0.3, t);
    rough += (next() - rough) * 0.004;
    const pitch = lerp(from, to, t) * (1 + 0.1 * Math.sin(Math.PI * t) + 0.05 * shake + 1.4 * rough);
    phase = (phase + pitch / RATE) % 1;
    // The cords open slowly and slap shut, and some breath gets through while they are open.
    const pulse = phase < 0.62 ? (phase / 0.62) ** 2 : -1.6 * Math.exp(-(phase - 0.62) * 24);
    const breath = 0.16 * next() * (phase < 0.62 ? 1 : 0.2);
    const loud = smoothstep(0, 0.07, t) * smoothstep(1, 0.82, t) * (0.62 + 0.38 * Math.sin(Math.PI * t));
    buzz[i] = (pulse - 0.18 + breath) * loud * (1 + 0.62 * shake);
  }
  const open = samples(seconds + 0.08);
  for (const [hertz, wide, gain] of RINGS) {
    const h = hertz / long;
    add(open, filter(Float32Array.from(buzz), 'band', h, h / (wide / long), false), gain);
  }
  // Behind closed lips only the low part of it gets out, through the nose.
  const shut = filter(filter(buzz, 'low', 420 / long, 0.9, false), 'high', 110, 0.7, false);
  for (let i = 0; i < open.length; i++) {
    const mouth = smoothstep(0.1, 0.24, i / RATE / seconds);
    open[i] = open[i]! * mouth + shut[i]! * lerp(0.55, 0.12, mouth);
  }
  return peak(open, 0.7);
};

/** Grass torn off with a jerk of the head. */
export const bite = (seed: number): Samples => {
  const x = samples(0.32);
  const next = hiss(seed);
  for (let k = 0; k < 9; k++) {
    const at = 0.02 + 0.011 * k + 0.006 * next();
    add(
      x,
      burst(0.09, seed + k, { from: 1500 + 500 * next(), to: 6500, dies: 0.008 + 0.002 * k, rise: 0.003 }),
      0.35 + 0.65 * Math.sin((Math.PI * (k + 1)) / 10),
      Math.round(at * RATE),
    );
  }
  return peak(x, 0.5);
};

/** A bell of beaten sheet iron on the neck of the one that leads. It clanks more than it rings. */
export const clank = (seed: number): Samples => {
  const next = hiss(seed);
  const tones = [
    [612, 1, 0.16],
    [1015, 0.7, 0.12],
    [1490, 0.55, 0.075],
    [2230, 0.4, 0.05],
    [3170, 0.25, 0.03],
  ] as const;
  const x = ring(
    0.75,
    tones.map(([hertz, gain, dies]) => ({
      hertz: hertz * (1 + 0.004 * next()),
      gain: gain * (1 + 0.35 * next()),
      dies,
    })),
  );
  add(x, burst(0.02, seed, { from: 1200, to: 7000, dies: 0.003 }), 0.5);
  return peak(x, 0.6);
};

/** Many small hooves on turf, for as long as a loop. */
export const trample = (seconds: number, seed: number): Samples => {
  const x = samples(seconds);
  const next = hiss(seed);
  const hoof = add(
    ring(0.12, [
      { hertz: 92, gain: 1, dies: 0.02 },
      { hertz: 171, gain: 0.4, dies: 0.012 },
    ]),
    burst(0.05, seed + 1, { from: 300, to: 1700, dies: 0.008 }),
    0.35,
  );
  for (let k = 0; k < seconds * 46; k++)
    add(x, hoof, 0.25 + 0.75 * Math.abs(next()), Math.floor((0.5 + 0.5 * next()) * (x.length - 1)), true);
  return peak(x, 0.6);
};
