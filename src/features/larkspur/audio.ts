import { vec3 } from '#kernel/index.ts';
import { siteSpot } from '#world/site.ts';
import { Cloth, flapping } from '#audio/cloth.ts';
import { burst, filter, hiss, level, mix as add, RATE, ring, samples, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { crackle } from '#audio/fire.ts';
import type { Loop, Spot } from '#audio/mixer.ts';
import { rainOnCanvas, rainOnFire } from '#audio/rain.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { windAt } from '#features/weather/api.ts';
import { fire } from './fire.ts';
import { things } from './layout.ts';

const TENTS = ['ops-tent', 'sleep-tent'] as const;

/** The camp when nobody is flying: a generator that needs a service, a fire, rain on the tents, and the wind in them. */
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
    fire: () => crackle(6, 5),
    canvas: () => rainOnCanvas(961),
    hiss: () => rainOnFire(975),
    flaps: () => flapping(985),
  },
  create({ mix, sound, sim, stage }) {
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
    // The pad is eighteen metres away, and they let you know when you use it.
    const cloths = TENTS.map((what, i) => {
      const t = things.find((q) => q.what === what)!;
      const at = siteSpot(place, base + 1.8, t.x, t.z);
      const cloth = new Cloth(mix, sound('flaps'), 0.84 + 0.07 * i);
      cloth.at.place(at.x, at.y, at.z);
      return cloth;
    });
    const wind = vec3();
    const wash = vec3();
    let wait = 0;
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        for (const cloth of cloths) {
          const { at } = cloth.at;
          stage.wash(wash, at.x, at.y, at.z);
          cloth.blow(windAt(wind, world, at), wash);
        }
        if ((wait -= dt) > 0) return;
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
