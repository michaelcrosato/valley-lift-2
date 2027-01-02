import {
  burst,
  level,
  mix as add,
  peak,
  RATE,
  ring,
  samples,
  shape,
  whiteNoise,
  filter,
  type Samples,
} from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import type { Loop, Spot } from '#audio/mixer.ts';
import { clamp01, damp } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { Ground } from '#features/ground/api.ts';
import { Matting, padOf, roomOver } from './api.ts';
import { BEATS, spotOn } from './sheets.ts';

/** What a sheet of steel three metres long says when it is hit. The earth under it takes the most of it away. */
const TONES = [
  [141, 0.42, 0.21],
  [233, 0.5, 0.17],
  [388, 0.42, 0.13],
  [617, 0.36, 0.1],
  [941, 0.3, 0.07],
  [1510, 0.2, 0.05],
  [2390, 0.13, 0.032],
  [3870, 0.08, 0.02],
] as const;
const steel = (seconds: number, pitch: number, long: number): Samples =>
  ring(
    seconds,
    TONES.map(([hertz, gain, dies]) => ({ hertz: hertz * pitch, gain, dies: dies * long })),
  );

/** Pegs let go one after the other, and the whole sheet rings. */
const tear = (): Samples => {
  const x = samples(1.5);
  add(x, burst(0.4, 1431, { from: 50, to: 260, dies: 0.07 }), 1);
  for (const [at, gain, pitch] of [
    [0, 0.9, 1],
    [0.055, 0.6, 1.23],
    [0.13, 0.75, 0.87],
    [0.29, 0.34, 1.05],
    [0.4, 0.22, 0.94],
  ] as const) {
    add(x, burst(0.09, 1440 + Math.round(at * 100), { from: 900, to: 8000, dies: 0.012 }), gain * 0.8, at);
    add(x, steel(1, pitch, 1.5), gain, at);
  }
  return peak(x, 0.85);
};

/** A hammer on it, with less and less air under it. */
const blow = (seed: number, pitch: number): Samples => {
  const x = samples(0.7);
  add(x, burst(0.04, seed, { from: 1500, to: 9500, dies: 0.003 }), 0.9);
  add(x, burst(0.16, seed + 1, { from: 60, to: 340, dies: 0.03 }), 0.9);
  add(x, steel(0.69, pitch, 0.62), 0.8);
  return peak(x, 0.8);
};

/** The loose end beats on the earth, six or seven times a second and never quite evenly. */
const rattle = (): Samples => {
  const beats = 13;
  const x = samples(beats / BEATS);
  const one = (seed: number, pitch: number): Samples => {
    const y = samples(0.3);
    add(y, burst(0.05, seed, { from: 700, to: 6000, dies: 0.008 }), 0.7);
    add(y, steel(0.29, pitch, 0.4), 0.8);
    return y;
  };
  const kinds = [one(1461, 1), one(1463, 1.12), one(1465, 0.91)];
  for (let i = 0; i < beats; i++) {
    const late = 0.018 * Math.sin(i * 2.7);
    const at = (i / BEATS + late + x.length / RATE) % (x.length / RATE);
    add(x, kinds[(i * 2) % 3]!, 0.55 + 0.4 * Math.abs(Math.sin(i * 1.9)), at, true);
  }
  // Air goes in and out under it.
  const air = filter(whiteNoise(x.length / RATE, 1471), 'band', 420, 0.8);
  shape(air, (t) => 0.3 + 0.3 * Math.sin(t * BEATS * Math.PI * 2));
  add(x, air, 0.12);
  return level(x, 0.12);
};

/** Stepped on by a boot or a skid, and flat with it. */
const clank = (): Samples => {
  const x = samples(0.5);
  add(x, burst(0.12, 1481, { from: 80, to: 500, dies: 0.025 }), 0.9);
  add(x, steel(0.49, 0.93, 0.35), 0.8);
  return peak(x, 0.6);
};

/** Steel sheets of the pad: torn loose, rattling under a rotor, and hammered down again. */
export default defineAudio({
  id: 'matting',
  sounds: { tear, 'blow.1': () => blow(1450, 1), 'blow.2': () => blow(1455, 1.17), rattle, clank },
  create({ mix, sound, stage }) {
    let shakes: { spot: Spot; loop: Loop } | undefined;
    let loud = 0;
    const pressed = new Map<number, boolean>();
    const wash = { x: 0, z: 0 };
    return {
      event(e) {
        if (e.type === 'matting:loose') {
          const { x, y, z, many } = e.data;
          mix.shot(sound('tear'), {
            ...{ at: { x, y, z }, near: 12, gain: 0.55 + 0.09 * many, echo: 0.5 },
            speed: 0.94 + 0.1 * Math.random(),
          });
        } else if (e.type === 'matting:blow') {
          const { x, y, z, high } = e.data;
          mix.shot(sound(Math.random() < 0.6 ? 'blow.1' : 'blow.2'), {
            ...{ at: { x, y, z }, near: 11, gain: 0.7 + 0.2 * Math.random(), echo: 0.4 },
            // The flatter it lies, the shorter what is left to ring.
            speed: 1.12 - 0.5 * Math.min(high, 0.4) + 0.05 * Math.random(),
          });
        }
      },
      frame({ dt, world }) {
        const { loose } = world.state(Matting);
        if (loose.length === 0) pressed.clear();
        if (dt === 0 || (loose.length === 0 && loud < 0.01)) {
          shakes?.loop.set(0);
          return;
        }
        const pad = padOf(world);
        const lies = world.use(Ground).height(pad.x, pad.z);
        let much = 0;
        for (const l of loose) {
          const end = spotOn(l, 1, 0, l.high);
          const at = { ...fromSite(pad, end.x, end.z), y: lies + end.y };
          const room = roomOver(world, l);
          const down = room < 0.05;
          const was = pressed.get(l.sheet);
          pressed.set(l.sheet, down);
          if (was === false && down)
            mix.shot(sound('clank'), {
              ...{ at, near: 5, gain: 0.4 + 0.2 * Math.random() },
              speed: 0.92 + 0.16 * Math.random(),
            });
          stage.wash(wash, at.x, at.y, at.z);
          much += Math.min(1, Math.hypot(wash.x, wash.z) / 7) * clamp01(room / l.high) * (l.high + 0.15);
        }
        loud = damp(loud, clamp01(much * 1.6), much > loud ? 8 : 4, dt);
        if (loud > 0.02 && !shakes) {
          const spot = mix.spot(7, 260);
          shakes = { spot, loop: mix.loop(sound('rattle'), spot.in) };
        }
        shakes?.spot.place(pad.x, lies + 0.2, pad.z);
        shakes?.loop.set(0.6 * loud, 0.86 + 0.2 * loud);
      },
    };
  },
});
