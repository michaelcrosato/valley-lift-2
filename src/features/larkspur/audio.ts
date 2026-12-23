import { siteSpot } from '#world/site.ts';
import { burst, filter, hiss, level, mix as add, RATE, ring, samples, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import type { Loop, Spot } from '#audio/mixer.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { things } from './layout.ts';

/** The camp when nobody is flying: a generator that needs a service, and a fire. */
export default defineAudio({
  id: 'larkspur',
  sounds: {
    // One cylinder, 1500 turns a minute: twelve and a half bangs a second, and one in five is weak.
    generator: () => {
      const beats = 50;
      const x = samples(beats / 12.5);
      const next = hiss(3);
      const bang = add(
        burst(0.09, 4, { from: 50, to: 420, dies: 0.014, rise: 0.002 }),
        ring(0.09, [
          { hertz: 92, gain: 0.7, dies: 0.02 },
          { hertz: 268, gain: 0.3, dies: 0.012 },
        ]),
        0.5,
      );
      for (let k = 0; k < beats; k++)
        add(
          x,
          bang,
          k % 5 === 2 ? 0.45 : 0.9 + 0.15 * next(),
          Math.round((k / 12.5 + 0.0016 * next()) * RATE),
          true,
        );
      add(x, level(filter(whiteNoise(beats / 12.5, 9), 'band', 1800, 0.6), 0.012));
      return level(x, 0.12);
    },
    fire: () => {
      const seconds = 6;
      const x = level(filter(filter(whiteNoise(seconds, 5), 'low', 420, 0.5), 'high', 90), 0.02);
      const next = hiss(12);
      const snaps = [0, 1, 2].map((k) =>
        burst(0.03, 20 + k, { from: 900 + 700 * k, to: 7000, dies: 0.0016 + 0.001 * k, rise: 0.0003 }),
      );
      for (let k = 0; k < seconds * 13; k++)
        add(
          x,
          snaps[k % 3]!,
          0.06 + 0.5 * Math.abs(next()) ** 4,
          Math.floor((0.5 + 0.5 * next()) * (x.length - 1)),
          true,
        );
      return level(x, 0.05);
    },
  },
  create({ mix, sound, sim }) {
    const { world } = sim;
    const place = world.content(PLACES).get('larkspur')!;
    const base = world.use(Ground).height(place.x, place.z);
    const loop = (
      name: 'generator' | 'fire',
      near: number,
      reach: number,
      up: number,
    ): { spot: Spot; loop: Loop } => {
      const spot = mix.spot(near, reach);
      const t = things.find((q) => q.what === name);
      const at = siteSpot(place, base + up, t?.x, t?.z);
      spot.place(at.x, at.y, at.z);
      return { spot, loop: mix.loop(sound(name), spot.in) };
    };
    loop('generator', 7, 260, 0.7).loop.set(0.36);
    loop('fire', 5, 90, 0.4).loop.set(0.7);
    return {};
  },
});
