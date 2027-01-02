import { vec3 } from '#kernel/index.ts';
import { siteSpot } from '#world/site.ts';
import { Cloth, flapping } from '#audio/cloth.ts';
import { filter, level, mix as add, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { crackle } from '#audio/fire.ts';
import { bubbles } from '#audio/water.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Teasel, TEASEL } from './api.ts';
import { frames, spots } from './layout.ts';

/** Where the flume lets go of its water, behind the dye house, and how high that is. In the place's own axes. */
const SPOUT = { x: -9.19, z: 22.5, up: 0.5 } as const;
/** So many frames have a sound of their own: the first of each row nearest to the green. */
const HEARD = frames.filter((_, i) => i % 4 === 2);

/** Quiet is most of it: water falling into a stone trough, the fire under the copper, and cloth on a hill in the wind. */
export default defineAudio({
  id: 'teasel',
  sounds: {
    spout: () => {
      const x = level(bubbles(4, 340, 520, 2600, 41), 0.11);
      add(x, level(filter(whiteNoise(4, 42), 'band', 1900, 0.6), 0.05));
      return level(x, 0.14);
    },
    fire: () => crackle(5, 43),
    flaps: () => flapping(44),
  },
  create({ mix, sound, sim, stage }) {
    const { world } = sim;
    const place = world.define(PLACES, TEASEL);
    const ground = world.use(Ground);
    const spot = (x: number, z: number, up: number, near: number, reach: number) => {
      const at = siteSpot(place, 0, x, z);
      const s = mix.spot(near, reach);
      s.place(at.x, ground.height(at.x, at.z) + up, at.z);
      return s;
    };
    mix.loop(sound('spout'), spot(SPOUT.x, SPOUT.z, SPOUT.up, 4, 90).in).set(0.5);
    mix.loop(sound('fire'), spot(spots.vats.x, spots.vats.z + 2, 0.5, 4, 60).in).set(0.45, 0.92);
    const cloths = HEARD.map((f, i) => {
      const at = siteSpot(place, 0, f.x, f.z);
      const cloth = new Cloth(mix, sound('flaps'), 1.02 + 0.09 * i);
      cloth.at.place(at.x, ground.height(at.x, at.z) + 1.3, at.z);
      return cloth;
    });
    const wind = vec3();
    const wash = vec3();
    const still = vec3();
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const { out } = world.state(Teasel);
        for (const cloth of cloths) {
          const { at } = cloth.at;
          stage.wash(wash, at.x, at.y, at.z);
          cloth.blow(out ? windAt(wind, world, at) : still, out ? wash : still);
        }
      },
    };
  },
});
