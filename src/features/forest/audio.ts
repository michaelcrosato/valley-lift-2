import { damp, smoothstep, TAU } from '#kernel/index.ts';
import { burst, filter, hiss, peak, mix as add, RATE, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Rush, whoosh } from '#audio/rush.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground, type TreeSpot } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';

/** One whistled note sliding from one pitch to another, in hertz. */
const note = (
  x: Samples,
  at: number,
  seconds: number,
  from: number,
  to: number,
  gain: number,
  wobble = 0,
): void => {
  const first = Math.round(at * RATE);
  const n = Math.round(seconds * RATE);
  let phase = 0;
  for (let i = 0; i < n && first + i < x.length; i++) {
    const t = i / n;
    phase += ((from + (to - from) * t) * (1 + wobble * Math.sin((TAU * 31 * i) / RATE))) / RATE;
    const swell = Math.sin(Math.PI * t) ** 0.7;
    x[first + i]! += gain * swell * (Math.sin(TAU * phase) + 0.12 * Math.sin(2 * TAU * phase));
  }
};
const phrase = (seconds: number, sing: (x: Samples, next: () => number) => void, seed: number): Samples => {
  const x = samples(seconds);
  sing(x, hiss(seed));
  return peak(x, 0.6);
};

const BIRDS = ['tit', 'warbler', 'finch', 'thrush', 'crow', 'pecker'] as const;

/** Tallest tree there is, and some more. Higher up there is nothing to rush past. */
const TALL = 42;
const crown = (t: TreeSpot): { x: number; z: number; top: number; wide: number } => ({
  x: t.x,
  z: t.z,
  top: t.y + t.height,
  wide: t.crown * 0.4,
});

/** Birds. They stop when a helicopter comes and take their time to start again. And trees, when you fly between them. */
export default defineAudio({
  id: 'forest',
  sounds: {
    whoosh: () => whoosh(501),
    tit: () =>
      phrase(
        1.5,
        (x) => {
          for (let k = 0; k < 6; k++) {
            note(x, k * 0.225, 0.085, 4650, 4400, 0.8);
            note(x, k * 0.225 + 0.105, 0.09, 3500, 3350, 1);
          }
        },
        1,
      ),
    warbler: () =>
      phrase(
        2.4,
        (x, next) => {
          for (let k = 0; k < 17; k++) {
            const high = 5400 - k * 145 + 120 * next();
            note(
              x,
              k * 0.125 + k * k * 0.0009,
              0.075,
              high,
              high - 700,
              0.45 + 0.55 * Math.sin((Math.PI * (k + 2)) / 19),
            );
          }
        },
        2,
      ),
    finch: () =>
      phrase(
        2.3,
        (x, next) => {
          let t = 0;
          for (let k = 0; k < 13; k++) {
            note(x, t, 0.06, 4300 - k * 90, 3000 - k * 60, 0.4 + k * 0.045, 0.02);
            t += 0.17 - k * 0.0065;
          }
          note(x, t + 0.02, 0.12, 2600, 4400, 0.9);
          note(x, t + 0.16, 0.19, 4200, 2300, 1, 0.05 + 0.01 * next());
        },
        3,
      ),
    thrush: () =>
      phrase(
        3.4,
        (x) => {
          note(x, 0, 0.3, 2100, 2550, 0.9);
          note(x, 0.34, 0.2, 2900, 2350, 0.8, 0.02);
          note(x, 0.95, 0.42, 2450, 2450, 1);
          note(x, 1.42, 0.12, 3500, 2700, 0.6, 0.05);
          note(x, 1.56, 0.12, 3500, 2700, 0.6, 0.05);
          note(x, 2.3, 0.34, 1950, 2300, 0.9);
          note(x, 2.7, 0.5, 2700, 1900, 0.8, 0.012);
        },
        4,
      ),
    crow: () => {
      const x = samples(2.2);
      const next = hiss(6);
      for (const at of [0, 0.55, 1.2]) {
        const n = Math.round(0.34 * RATE);
        let phase = 0;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          phase += (430 - 150 * t) / RATE;
          // A torn edge, not a note.
          const rough = 1 + 0.55 * Math.sin((TAU * 74 * i) / RATE) + 0.3 * next();
          x[Math.round(at * RATE) + i]! += Math.sin(Math.PI * t) ** 0.5 * rough * (((phase % 1) - 0.5) * 1.4);
        }
      }
      return peak(filter(filter(x, 'band', 1250, 0.8, false), 'low', 3600, 0.7, false), 0.6);
    },
    pecker: () => {
      const x = samples(1.4);
      const knock = add(
        ring(0.05, [
          { hertz: 780, gain: 1, dies: 0.008 },
          { hertz: 1530, gain: 0.5, dies: 0.004 },
        ]),
        burst(0.02, 9, { from: 900, to: 4000, dies: 0.002 }),
        0.5,
      );
      for (let k = 0; k < 17; k++)
        add(x, knock, 0.4 + 0.6 * Math.sin((Math.PI * (k + 3)) / 22), Math.round((k * 0.056 + 0.02) * RATE));
      return peak(x, 0.6);
    },
  },
  create({ mix, sound }) {
    let wait = 1.5;
    let calm = 1;
    const rush = new Rush(mix, sound('whoosh'), { gain: 0.75, reach: 22 });
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const { ear } = mix;
        const woods = world.use(Ground);
        const low = ear.y - woods.height(ear.x, ear.z) < TALL;
        rush.frame(dt, (x, z, reach) => (low ? woods.trees(x, z, reach).map(crown) : []));
        let noise = 0;
        for (const [, c, b] of world.query(Craft, Body)) {
          const away = Math.hypot(b.p.x - ear.x, b.p.z - ear.z);
          noise = Math.max(noise, c.read.rotor * smoothstep(500, 120, away));
        }
        calm = noise > 0.15 ? damp(calm, 0, 2, dt) : damp(calm, 1, 0.12, dt);
        wait -= dt;
        if (wait > 0) return;
        wait = 1.2 + Math.random() * 5.5;
        if (calm < 0.3) return;
        const ground = world.use(Ground);
        if (ear.y - ground.height(ear.x, ear.z) > 90) return;
        // Somewhere near, but only where there is a tree to sit in.
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * TAU;
          const r = 22 + Math.random() * 120;
          const [tree] = ground.trees(ear.x + Math.cos(a) * r, ear.z + Math.sin(a) * r, 14);
          if (!tree) continue;
          const who = BIRDS[Math.floor(Math.random() * BIRDS.length)]!;
          mix.shot(sound(who), {
            at: { x: tree.x, y: tree.y + tree.height * 0.7, z: tree.z },
            near: 16,
            reach: 260,
            gain: calm * (who === 'crow' ? 0.3 : 0.2) * (0.6 + 0.4 * Math.random()),
            speed: 0.93 + Math.random() * 0.14,
            echo: 0.25,
          });
          break;
        }
      },
      reset() {
        rush.reset();
        wait = 1.5;
        calm = 1;
      },
    };
  },
});
