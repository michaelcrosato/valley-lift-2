import { siteSpot } from '#world/site.ts';
import { burst, filter, hiss, level, mix as add, RATE, ring, samples, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import type { Loop, Spot } from '#audio/mixer.ts';
import { rainOnCanvas, rainOnFire } from '#audio/rain.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { fire } from './fire.ts';
import { things } from './layout.ts';

const TENTS = ['ops-tent', 'sleep-tent'] as const;

/** The camp when nobody is flying: a generator that needs a service, a fire, and rain on the tents. */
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
    canvas: () => rainOnCanvas(961),
    hiss: () => rainOnFire(975),
  },
  create({ mix, sound, sim }) {
    const { world } = sim;
    const place = world.content(PLACES).get('larkspur')!;
    const base = world.use(Ground).height(place.x, place.z);
    const loop = (
      name: 'generator' | 'fire' | 'canvas' | 'hiss',
      near: number,
      reach: number,
      up: number,
      of: string = name,
    ): { spot: Spot; loop: Loop } => {
      const spot = mix.spot(near, reach);
      const t = things.find((q) => q.what === of);
      const at = siteSpot(place, base + up, t?.x, t?.z);
      spot.place(at.x, at.y, at.z);
      return { spot, loop: mix.loop(sound(name), spot.in) };
    };
    loop('generator', 7, 260, 0.7).loop.set(0.36);
    const flames = loop('fire', 5, 90, 0.4).loop;
    const hissing = loop('hiss', 5, 70, 0.4, 'fire').loop;
    const tents = TENTS.map((t) => loop('canvas', 7, 130, 2, t).loop);
    let wait = 0;
    return {
      frame({ dt, world }) {
        if (dt === 0 || (wait -= dt) > 0) return;
        wait = 0.25;
        const { burns, rain } = fire(world);
        flames.set(0.7 * burns, 1, 0.8);
        hissing.set(1.1 * Math.min(1, 3 * rain) * burns, 1, 0.5);
        const hard = rainAt(world, place.x, place.z);
        tents.forEach((t, i) => t.set(hard ** 0.8, 0.9 + 0.12 * hard + 0.05 * i, 0.4));
      },
    };
  },
});
