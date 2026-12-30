import { clamp01, damp } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import type { Loop, Spot } from '#audio/mixer.ts';
import { dinAt } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Dog } from './api.ts';
import { flap, pant, tick, whine, woof } from './audio/woof.ts';

const BARKS = ['bark', 'bark2', 'bark3'] as const;

/** The dog: it barks at whoever comes, whines a little at your door, and its claws click on the steel. */
export default defineAudio({
  id: 'dog',
  sounds: {
    bark: () => woof({ seconds: 0.17, top: 540, hoarse: 0.55, seed: 811 }),
    bark2: () => woof({ seconds: 0.2, top: 500, hoarse: 0.7, seed: 812 }),
    bark3: () => woof({ seconds: 0.14, top: 610, hoarse: 0.45, seed: 813 }),
    whine: () => whine(0.55, 814),
    pant: () => pant(14, 815),
    flap: () => flap(1.5, 816),
    tick: () => tick(817),
  },
  create({ mix, sound }) {
    let breath: { readonly spot: Spot; readonly loop: Loop } | undefined;
    let loud = 0;
    let paws = 0;
    let wait = 4;
    let last = -1;
    return {
      event(e) {
        if (e.type === 'dog:barks') {
          // Never the same one twice running.
          last = (last + 1 + Math.floor(Math.random() * 2)) % BARKS.length;
          mix.shot(sound(BARKS[last]!), {
            at: { x: e.data.x, y: mix.ear.y, z: e.data.z },
            ...{ near: 9, reach: 420, gain: 0.55, speed: 0.96 + 0.08 * Math.random(), echo: 0.35 },
          });
        } else if (e.type === 'dog:shakes')
          mix.shot(sound('flap'), {
            at: { x: e.data.x, y: mix.ear.y, z: e.data.z },
            ...{ near: 3, reach: 60, gain: 0.4 },
          });
      },
      frame({ dt, world }) {
        const d = world.state(Dog);
        if (dt === 0 || d.stage === 'hidden') {
          breath?.loop.set(0);
          return;
        }
        const { ear } = mix;
        const y = world.use(Ground).top(d.x, d.z);
        const away = Math.hypot(d.x - ear.x, y - ear.y, d.z - ear.z);
        const at = { x: d.x, y: y + 0.6, z: d.z };

        loud = damp(loud, away < 34 ? clamp01(d.pants * 1.3) : 0, 3, dt);
        if (loud > 0.02 && !breath) {
          const spot = mix.spot(1.8, 34);
          breath = { spot, loop: mix.loop(sound('pant'), spot.in) };
        }
        breath?.spot.place(at.x, at.y, at.z);
        breath?.loop.set(0.3 * loud);

        // Two feet come down together or nearly, so two clicks for each stride are enough.
        const now = Math.floor(d.way * 2);
        if (now !== paws && d.speed > 0.4 && away < 26 && world.use(Ground).tread(d.x, d.z) === 'steel')
          mix.shot(sound('tick'), {
            at: { ...at, y },
            ...{ near: 1.6, reach: 26, gain: 0.16 + 0.05 * d.speed, speed: 0.9 + 0.25 * Math.random() },
          });
        paws = now;

        // It sits there and has something on its mind.
        wait -= dt;
        if (wait > 0) return;
        wait = 5 + 9 * Math.random();
        const asks = (d.goal === 'door' || d.goal === 'greets') && d.path.length === 0 && d.pants < 0.2;
        if (asks && dinAt(world, ear.x, ear.z) < 0.2)
          mix.shot(sound('whine'), {
            at,
            ...{ near: 2, reach: 30, gain: 0.2, speed: 0.92 + 0.2 * Math.random() },
          });
      },
      reset() {
        loud = 0;
        wait = 4;
      },
    };
  },
});
