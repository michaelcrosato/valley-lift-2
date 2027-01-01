import { hiss, mix as add, peak, RATE, ring, samples, type Samples } from './dsp.ts';

/** Hemp and what it is tied to, as they work under a load: rows of small slips, now and then, for as long as it goes on. */
export const creaking = (seed: number): Samples => {
  const seconds = 6;
  const x = samples(seconds);
  const next = hiss(seed);
  for (let at = 0.1; at < seconds; at += 0.35 + 0.5 * Math.abs(next())) {
    const hertz = 300 + 210 * Math.abs(next());
    const slips = 9 + Math.floor(12 * Math.abs(next()));
    let t = at;
    for (let k = 0; k < slips; k++) {
      add(
        x,
        ring(0.035, [
          { hertz: hertz * (1 + k * 0.006), gain: 0.5, dies: 0.007 },
          { hertz: hertz * 2.63, gain: 0.3, dies: 0.004 },
          { hertz: hertz * 5.2, gain: 0.12, dies: 0.002 },
        ]),
        Math.sin((Math.PI * (k + 0.5)) / slips),
        Math.round(t * RATE),
        true,
      );
      t += 0.011 + 0.004 * Math.abs(next());
    }
  }
  return peak(x, 0.6);
};
