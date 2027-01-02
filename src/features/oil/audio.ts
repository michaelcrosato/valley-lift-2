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
  whiteNoise,
  type Samples,
} from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Ground } from '#features/ground/api.ts';
import { berth, Oil } from './api.ts';
import { drumAt } from './roll.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** Nearly four hundredweight of oil in steel, over cobbles: a blow for every stone, and hardly a ring. */
const rumble = (): Samples => {
  const seconds = 3;
  const x = samples(seconds);
  const next = hiss(1193);
  const rib = burst(0.03, 1194, { from: 700, to: 4200, dies: 0.003 });
  for (let t = 0; t < seconds; t += 0.07 + 0.09 * Math.abs(next())) {
    const hard = 0.35 + 0.65 * Math.abs(next());
    const blow = ring(0.35, [
      { hertz: 58 + 9 * next(), gain: 0.8, dies: 0.07 },
      { hertz: 127 + 14 * next(), gain: 0.55, dies: 0.05 },
      { hertz: 231 + 30 * next(), gain: 0.3, dies: 0.03 },
      { hertz: 640 + 120 * next(), gain: 0.1, dies: 0.014 },
    ]);
    add(x, blow, hard, at(t), true);
    add(x, rib, 0.22 * hard, at(t), true);
  }
  add(x, level(filter(whiteNoise(seconds, 1195), 'low', 160, 0.8), 0.04));
  return level(x, 0.12);
};

/** A full drum against the one before it. */
const clank = (): Samples => {
  const x = samples(0.9);
  add(x, burst(0.08, 1196, { from: 90, to: 1800, dies: 0.008 }), 0.7);
  const drum = ring(0.8, [
    { hertz: 92, gain: 0.8, dies: 0.09 },
    { hertz: 187, gain: 0.6, dies: 0.1 },
    { hertz: 342, gain: 0.45, dies: 0.08 },
    { hertz: 611, gain: 0.3, dies: 0.06 },
    { hertz: 1270, gain: 0.14, dies: 0.03 },
  ]);
  add(x, drum);
  add(x, drum, 0.3, at(0.13));
  return peak(x, 0.8);
};

/** Metres from which one hears a drum roll, and beyond which one does not. Two can be on their way at once. */
const NEAR = 5;
const REACH = 110;
const HANDS = 2;
/** m/s at which the noise is as it was made. */
const USUAL = 1.05;

/** Drums on their way over the cobbles and into the rack. What the net does while it hangs is heard from the hook. */
export default defineAudio({
  id: 'oil',
  sounds: { rumble, clank },
  create(ctx) {
    const { mix, sound } = ctx;
    const loops = Array.from({ length: HANDS }, () => {
      const spot = mix.spot(NEAR, REACH);
      return { spot, loop: mix.loop(sound('rumble'), spot.in) };
    });
    /** How far over each of them was. */
    const lay = new Map<number, number>();
    return {
      event(e) {
        if (e.type !== 'oil:racked') return;
        const { world } = ctx.sim;
        const { x, z } = berth(world, e.data.count - 1);
        const at = { x, y: world.use(Ground).height(x, z) + 0.45, z };
        mix.shot(sound('clank'), {
          at,
          near: NEAR,
          reach: REACH,
          gain: 0.7,
          speed: 0.92 + 0.16 * Math.random(),
        });
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const { rolls } = world.state(Oil);
        for (const [i, { spot, loop }] of loops.entries()) {
          const r = rolls[i];
          if (!r) {
            loop.set(0);
            continue;
          }
          const { p } = drumAt(world, r);
          spot.place(p.x, p.y, p.z);
          const fast = r.pace / USUAL;
          loop.set(0.8 * Math.min(1, fast) ** 0.8, 0.7 + 0.3 * fast, 0.15);
          // It comes down on its side.
          const was = lay.get(r.drum);
          if (was !== undefined && was < 1 && r.lies === 1)
            mix.shot(sound('clank'), { at: p, near: NEAR, reach: REACH, gain: 0.5, speed: 0.72 });
          lay.set(r.drum, r.lies);
        }
        for (const drum of lay.keys()) if (!rolls.some((r) => r.drum === drum)) lay.delete(drum);
      },
      reset() {
        lay.clear();
        for (const { loop } of loops) loop.set(0);
      },
    };
  },
});
