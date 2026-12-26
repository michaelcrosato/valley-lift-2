import { damp, TAU } from '#kernel/index.ts';
import { burst, filter, hiss, peak, mix as add, RATE, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Rush, whoosh } from '#audio/rush.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { dinAt } from '#features/flight/api.ts';
import { Ground, type TreeSpot } from '#features/ground/api.ts';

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

/** Who sings, how loud, and how much of it there is at each hour. */
const SINGERS = {
  // All of them at once when it gets light, and hardly anybody at noon.
  tit: { loud: 0.2, when: daily([5.4, 0], [6, 1.5], [8, 1], [13, 0.6], [17.4, 0.8], [18.2, 0]) },
  warbler: { loud: 0.2, when: daily([5.3, 0], [5.9, 1.8], [8, 1], [13, 0.4], [17.4, 0.7], [18.2, 0]) },
  finch: { loud: 0.2, when: daily([5.6, 0], [6.2, 1.3], [9, 1], [13, 0.7], [17.2, 0.5], [18, 0]) },
  // First in the morning, last in the evening.
  thrush: {
    loud: 0.2,
    when: daily([4.9, 0], [5.4, 2.4], [7, 1.2], [12, 0.4], [16.5, 0.8], [18, 2.2], [18.8, 0]),
  },
  crow: { loud: 0.3, when: daily([5.7, 0], [6.4, 0.9], [9, 1], [16, 0.9], [17.8, 1.6], [18.3, 0]) },
  pecker: { loud: 0.2, when: daily([6, 0], [7, 1.2], [10, 1], [15, 0.6], [17, 0]) },
  owl: { loud: 0.3, when: daily([0, 0.5], [4.8, 0.45], [5.4, 0], [18.3, 0], [19.2, 0.75], [22, 0.6]) },
  answer: { loud: 0.26, when: daily([0, 0.35], [4.8, 0.35], [5.4, 0], [18.6, 0], [20, 0.3]) },
} as const;
const NAMES = Object.keys(SINGERS) as (keyof typeof SINGERS)[];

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
    // A long call, a breath, and then the shaking one that everybody knows.
    owl: () =>
      phrase(
        4.4,
        (x) => {
          note(x, 0, 0.72, 760, 735, 0.75, 0.004);
          note(x, 1.75, 0.13, 720, 700, 0.3);
          for (let k = 0; k < 5; k++) note(x, 2.1 + k * 0.105, 0.115, 765, 745, 0.42 + 0.08 * k);
          note(x, 2.6, 1.15, 770, 725, 1, 0.007);
        },
        841,
      ),
    // The other one answers.
    answer: () =>
      phrase(
        0.8,
        (x) => {
          note(x, 0, 0.12, 1250, 2050, 0.7, 0.03);
          note(x, 0.15, 0.3, 2350, 1500, 1, 0.045);
        },
        842,
      ),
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
        calm = dinAt(world, ear.x, ear.z) > 0.15 ? damp(calm, 0, 2, dt) : damp(calm, 1, 0.12, dt);
        wait -= dt;
        if (wait > 0) return;
        // The more there are to choose from, the sooner the next one.
        const hour = hourOf(world);
        const all = NAMES.map((n) => SINGERS[n].when(hour));
        const sum = all.reduce((n, v) => n + v, 0);
        wait = (1.2 + Math.random() * 5.5) * Math.min(6 / Math.max(sum, 0.2), 6);
        if (calm < 0.3) return;
        let pick = Math.random() * sum;
        const who = NAMES[all.findIndex((v) => (pick -= v) < 0)];
        if (!who) return;
        const ground = world.use(Ground);
        if (ear.y - ground.height(ear.x, ear.z) > 90) return;
        // Somewhere near, but only where there is a tree to sit in.
        for (let k = 0; k < 6; k++) {
          const a = Math.random() * TAU;
          const r = 22 + Math.random() * 120;
          const [tree] = ground.trees(ear.x + Math.cos(a) * r, ear.z + Math.sin(a) * r, 14);
          if (!tree) continue;
          mix.shot(sound(who), {
            at: { x: tree.x, y: tree.y + tree.height * 0.7, z: tree.z },
            near: 16,
            reach: 260,
            gain: calm * SINGERS[who].loud * (0.6 + 0.4 * Math.random()),
            speed: 0.93 + Math.random() * 0.14,
            // What calls at night is heard across half the valley.
            echo: who === 'owl' ? 0.5 : 0.25,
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
