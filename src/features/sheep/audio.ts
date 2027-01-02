import { clamp01, damp, hash2, smoothstep, type Vec3 } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import type { Loop, Spot } from '#audio/mixer.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { dinAt } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { bite, bleat, clank, trample } from './audio/bleat.ts';
import { Flocks, middleOf } from './api.ts';
import type { Flock, Sheep } from './flock.ts';

const EWES = ['ewe', 'old', 'loud'] as const;
const YOUNG = ['lamb', 'lamb2'] as const;

/** How much they have to say at each hour. At night they lie down. */
const TALKS = daily([4.8, 0.05], [6, 1.4], [9, 1], [13, 0.7], [17, 1.3], [19, 0.3], [21, 0.05]);
/** Seconds after a fright in which they go on calling for each other. */
const UPSET = 26;

/** Has this flock a bell? The first of them wears it. */
export const hasBell = (flock: number): boolean => hash2(flock, 5, 671) < 0.45;

/**
 * Sheep: now and then one says something, and after a fright all of them do. With the engine off next to them you hear
 * them tear off the grass, and the bell of the one that leads.
 */
export default defineAudio({
  id: 'sheep',
  sounds: {
    ewe: () => bleat({ seconds: 0.95, from: 172, to: 150, shakes: 9.5, hard: 0.8, long: 1, seed: 711 }),
    old: () => bleat({ seconds: 1.15, from: 138, to: 112, shakes: 8, hard: 0.95, long: 1.09, seed: 712 }),
    loud: () => bleat({ seconds: 0.72, from: 205, to: 178, shakes: 11, hard: 0.7, long: 0.95, seed: 713 }),
    lamb: () => bleat({ seconds: 0.62, from: 338, to: 296, shakes: 12.5, hard: 0.6, long: 0.76, seed: 714 }),
    lamb2: () => bleat({ seconds: 0.8, from: 296, to: 262, shakes: 11, hard: 0.75, long: 0.8, seed: 715 }),
    bite: () => bite(716),
    tear: () => bite(717),
    bell: () => clank(718),
    trample: () => trample(3, 719),
  },
  create({ mix, sound }) {
    /** World time at which each flock was last frightened. */
    const upset = new Map<number, number>();
    /** Strides the one with the bell had taken when it rang last. */
    const rang = new Map<number, number>();
    let wait = 2;
    let bites = 1;
    let runs: { readonly spot: Spot; readonly loop: Loop } | undefined;
    let loud = 0;
    const up = (s: Sheep, y: number): Vec3 => ({
      x: s.x,
      y: y + 0.7,
      z: s.z,
    });
    return {
      event(e) {
        if (e.type === 'sheep:bolt') upset.set(e.data.flock, -1);
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const { ear } = mix;
        const ground = world.use(Ground);
        const din = dinAt(world, ear.x, ear.z);
        let near: { readonly flock: Flock; readonly away: number } | undefined;
        let talk = 0;
        const hour = TALKS(hourOf(world));
        const says: [Flock, number][] = [];
        for (const flock of world.use(Flocks).near.values()) {
          const { id } = flock.fold;
          if (upset.get(id) === -1) upset.set(id, world.time);
          const m = middleOf(flock);
          const away = Math.hypot(m.x - ear.x, ground.top(m.x, m.z) - ear.y, m.z - ear.z);
          if (!near || away < near.away) near = { flock, away };
          if (away > 330) continue;
          const since = world.time - (upset.get(id) ?? -1e9);
          const much = 0.055 * hour + (flock.bolts ? 0.9 : 1.5 * clamp01(1 - since / UPSET));
          talk += much;
          says.push([flock, much]);

          const first = flock.sheep[0]!;
          if (!hasBell(id) || away > 130) continue;
          const last = rang.get(id) ?? first.way;
          const every = first.speed > 2 ? 0.5 : 0.22;
          if (Math.abs(first.way - last) >= every) {
            mix.shot(sound('bell'), {
              at: up(first, ground.top(first.x, first.z)),
              near: 5,
              reach: 150,
              gain: (first.speed > 2 ? 0.42 : 0.2) * (0.6 + 0.4 * Math.random()),
              speed: (0.9 + 0.25 * hash2(id, 6, 671)) * (0.99 + 0.02 * Math.random()),
              echo: 0.15,
            });
            rang.set(id, first.way);
          } else if (!rang.has(id)) rang.set(id, last);
        }

        wait -= dt * talk;
        if (wait <= 0 && talk > 0) {
          wait = -Math.log(1 - 0.98 * Math.random());
          let pick = Math.random() * talk;
          const who = says.find(([, much]) => (pick -= much) < 0)?.[0];
          if (who) {
            const i = Math.floor(Math.random() * who.sheep.length);
            const s = who.sheep[i]!;
            const small = s.luck < 0.3;
            const voice = small ? YOUNG[i % 2]! : EWES[i % 3]!;
            mix.shot(sound(voice), {
              at: up(s, ground.top(s.x, s.z)),
              near: 9,
              reach: 340,
              gain: 0.34 * (0.6 + 0.4 * Math.random()),
              // Everybody has a voice of their own.
              speed: 0.92 + 0.16 * ((s.luck * 7.7) % 1),
              echo: 0.22,
            });
          }
        }

        // Only for somebody who sits still beside them.
        bites -= dt;
        if (bites <= 0) {
          bites = 0.16 + 0.5 * Math.random();
          if (near && din < 0.25 && near.away < 45) {
            const eats = near.flock.sheep.filter((s) => s.head < 0.1);
            const s = eats[Math.floor(Math.random() * eats.length)];
            if (s)
              mix.shot(sound(Math.random() < 0.5 ? 'bite' : 'tear'), {
                at: up(s, ground.top(s.x, s.z) - 0.6),
                near: 1.6,
                reach: 26,
                gain: 0.3,
                speed: 0.85 + 0.35 * Math.random(),
              });
          }
        }

        const fast = near
          ? near.flock.sheep.reduce((a, s) => a + smoothstep(1.8, 5, s.speed), 0) / near.flock.sheep.length
          : 0;
        loud = damp(loud, near && near.away < 170 ? fast : 0, 5, dt);
        if (loud > 0.01 && near) {
          if (!runs) {
            const spot = mix.spot(9, 170);
            runs = { spot, loop: mix.loop(sound('trample'), spot.in) };
          }
          const m = middleOf(near.flock);
          runs.spot.place(m.x, ground.top(m.x, m.z) + 0.1, m.z);
        }
        runs?.loop.set(0.4 * loud);
      },
      reset() {
        upset.clear();
        rang.clear();
        wait = 2;
        loud = 0;
      },
    };
  },
});
