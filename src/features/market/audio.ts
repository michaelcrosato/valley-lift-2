import { vec3 } from '#kernel/index.ts';
import { flaps } from '#audio/cloth.ts';
import { defineAudio } from '#audio/feature.ts';
import { Ground } from '#features/ground/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Market, type Ware } from './api.ts';
import { rattles, shoves, table, tears } from './audio/table.ts';
import { POLE, poles } from './stalls.ts';

/** What each ware sounds like when it is set out, and when the wind has it. */
const SETS = { peaches: 'tins', carved: 'spoons', cloth: 'folds', cheese: 'wheels' } as const;
const GOES = { peaches: 'tumbles', carved: 'clatters', cloth: 'sails', cheese: 'drops' } as const;
/** Small things, metres away. And in your own cabin, where a rotor may be turning over it. */
const [NEAR, ABOARD] = [7, 9] as const;
/** So fast they beat, and so loud they are, for something as small as a flag. */
const FLAGS = { pace: 1.1, gain: 0.5 } as const;

/** Tins on a cloth, coins in a box, and what you have done if you come down too close. */
export default defineAudio({
  id: 'market',
  sounds: { ...table, rattles, shoves, tears },
  create({ mix, sound, stage }) {
    const strings = [0, 1].map((k) => {
      const spot = mix.spot(6, 110);
      return { spot, loop: mix.loop(sound('rattles'), spot.in), pitch: 1 - 0.09 * k };
    });
    const [wind, wash] = [vec3(), vec3()];
    let hung = false;
    const puts = (ware: Ware, e: { x: number; y: number; z: number }, gain: number, after = 0): void => {
      mix.shot(sound(SETS[ware]), { at: e, near: NEAR, reach: 110, gain, after });
    };
    return {
      frame({ world, dt }) {
        if (dt === 0) return;
        const { out } = world.state(Market);
        if (out && !hung) {
          const ends = poles(world);
          for (const [i, { spot }] of strings.entries()) {
            const [a, b] = [ends[i]!, ends[i + 1]!];
            const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
            spot.place(x, world.use(Ground).height(x, z) + POLE.high - 0.5, z);
          }
        }
        hung = out;
        for (const { spot, loop, pitch } of strings) {
          const { at } = spot;
          if (out) {
            stage.wash(wash, at.x, at.y, at.z);
            windAt(wind, world, at);
          }
          const [gain, pace] = out ? flaps(Math.hypot(wind.x + wash.x, wind.z + wash.z)) : [0, 1];
          loop.set(FLAGS.gain * gain, FLAGS.pace * pitch * pace, 0.15);
        }
      },
      event(e) {
        if (e.type === 'market:stands') puts(e.data.ware, e.data, 0.7);
        else if (e.type === 'market:sold') {
          mix.shot(sound('coins'), {
            at: e.data,
            near: NEAR,
            reach: 90,
            gain: 0.6,
            speed: 0.94 + 0.12 * Math.random(),
          });
        } else if (e.type === 'market:blown')
          mix.shot(sound(GOES[e.data.ware]), { at: e.data, near: 14, reach: 220, gain: 0.95 });
        else if (e.type === 'market:ties')
          mix.shot(sound('tears'), { at: e.data, near: ABOARD, reach: 60, gain: 0.7, after: 0.4 });
        else if (e.type === 'market:given')
          mix.shot(sound('shoves'), { at: e.data, near: ABOARD, reach: 120, gain: 0.8 });
      },
    };
  },
});
