import { burst, mix, peak, ring, type Samples } from './dsp.ts';
import type { UiSound } from '#ui/sounds.ts';

const click = (hertz: number, seed: number, loud: number): Samples =>
  peak(
    mix(
      ring(0.09, [
        { hertz, gain: 1, dies: 0.007 },
        { hertz: hertz * 2.7, gain: 0.35, dies: 0.003 },
      ]),
      burst(0.03, seed, { from: 1400, to: 6000, dies: 0.0015, rise: 0.0003 }),
      0.8,
    ),
    loud,
  );

/** Switches on an old instrument panel. */
export const clicks: Readonly<Record<UiSound, () => Samples>> = {
  move: () => click(900, 1, 0.35),
  change: () => click(1250, 2, 0.5),
  yes: () => mix(click(520, 3, 0.8), click(760, 4, 0.5), 1, 1900),
  no: () => click(330, 5, 0.7),
};
