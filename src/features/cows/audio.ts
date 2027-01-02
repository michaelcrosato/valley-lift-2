import { clamp01, len3, type Vec3 } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import { daily, hourOf } from '#features/clock/api.ts';
import { dinAt, Hanging } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { bell, chew, huff, moo, rattle, tear, tread } from './audio/moo.ts';
import { cowOf, Herd, Temper, type Who } from './api.ts';
import type { Beast } from './herd.ts';
import { slinged } from './sling.ts';

/** How much they have to say at each hour. They say most when somebody ought to come and milk them. */
const TALKS = daily([5, 0.1], [6.2, 2.2], [8, 0.8], [13, 0.5], [16.5, 2], [18.5, 0.7], [21, 0.1]);
/** So often one of them says something by day, 1/s, and so often she only hums. */
const OFTEN = 1 / 75;
const HUMS = 0.4;
/** Metres from which one hears a cow, her bell, and what she does with her mouth and her feet. */
const FAR = { voice: 620, bell: 240, mouth: 24, feet: 45 } as const;
/** Metres she walks from one sound of her bell to the next, and how much of a nod it takes. */
const RINGS = 0.55;
const NOD = 0.22;
/** Seconds until the others call after the one who leaves, or to the one who comes, and how many of them do. */
const ANSWERS = { first: 2.2, every: 2.6, all: 3 } as const;

interface Heard {
  /** Metres she had walked, and how high her head was, when her bell rang last. And when a foot came down last. */
  way: number;
  head: number;
  foot: number;
  lay: boolean;
}

/**
 * The cows: a bell with a pitch of its own for each of them, and a voice. With the engine off one hears them eat. The one
 * on the line has hers with her, and it says how she is getting on.
 */
export default defineAudio({
  id: 'cows',
  sounds: {
    moo: () =>
      moo({ seconds: 1.9, from: 98, top: 148, to: 112, open: 0.9, opens: 0.18, rough: 0.15, seed: 761 }),
    hum: () =>
      moo({ seconds: 0.9, from: 92, top: 104, to: 86, open: 0.08, opens: 0.3, rough: 0.1, seed: 762 }),
    call: () =>
      moo({ seconds: 1.5, from: 150, top: 232, to: 168, open: 1, opens: 0.05, rough: 0.7, seed: 763 }),
    huff: () => huff(764),
    tear: () => tear(765),
    chew: () => chew(766),
    bell: () => bell(767),
    tread: () => tread(768),
    rattle: () => rattle(769),
  },
  create({ mix, sound }) {
    const known = new Map<Who, Heard>();
    /** Who still has something to say to the one on the line, and how long until then. */
    let answers = 0;
    let wait = 0;
    let bites = 1;
    let swings = 1;
    /** What happened since the last picture to the one who hangs there. */
    let kicked = 0;
    let does: 'huff' | 'call' | undefined;

    const ring = (who: Who, at: Vec3, hard: number): void => {
      mix.shot(sound('bell'), {
        ...{ at, near: 5, reach: FAR.bell, echo: 0.18 },
        gain: hard * (0.55 + 0.45 * Math.random()),
        speed: cowOf(who).bell * (0.995 + 0.01 * Math.random()),
      });
    };
    const says = (who: Who, what: 'moo' | 'hum' | 'call', at: Vec3, gain: number): void => {
      mix.shot(sound(what), {
        ...{ at, near: 16, reach: FAR.voice, echo: 0.3, gain: gain * (0.75 + 0.25 * Math.random()) },
        // Heavy ones are deep ones.
        speed: cowOf(who).voice * (0.97 + 0.06 * Math.random()),
      });
    };
    /** Where the mouth of one is who stands on the grass. */
    const mouth = (b: Beast, y: number): Vec3 => {
      const { x, z, heading, head, lies } = b;
      return {
        ...{ x: x + 1.3 * Math.sin(heading), z: z - 1.3 * Math.cos(heading) },
        y: y + 0.2 + 1.2 * head * (1 - 0.4 * lies),
      };
    };
    return {
      event(e) {
        if (e.type === 'cows:kick') kicked++;
        else if (e.type === 'cows:mood') {
          if (e.data.mood === 'uneasy') does = 'huff';
          else if (e.data.mood === 'kicks') does = 'call';
        } else if (e.type === 'rig:on' || e.type === 'cows:down') {
          answers = ANSWERS.all;
          wait = ANSWERS.first;
        }
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const { ear } = mix;
        const ground = world.use(Ground);
        const din = dinAt(world, ear.x, ear.z);
        const hour = TALKS(hourOf(world));
        const all = [...world.use(Herd).all].map(([who, b]) => {
          const y = ground.top(b.x, b.z);
          return { who, b, y, away: Math.hypot(b.x - ear.x, y + 1 - ear.y, b.z - ear.z) };
        });

        for (const { who, b, y, away } of all) {
          let h = known.get(who);
          if (!h) known.set(who, (h = { way: b.way, head: b.head, foot: b.way, lay: b.lies > 0.5 }));
          const at = mouth(b, y);
          if (Math.abs(b.way - h.way) > RINGS || Math.abs(b.head - h.head) > NOD) {
            if (away < FAR.bell) ring(who, at, 0.14 + 0.1 * Math.min(1, b.speed));
            Object.assign(h, { way: b.way, head: b.head });
          }
          if (b.way - h.foot > 0.42) {
            if (away < FAR.feet && din < 0.3)
              mix.shot(sound('tread'), {
                ...{ at: { x: b.x, y, z: b.z }, near: 3, reach: FAR.feet },
                ...{ gain: 0.16, speed: 0.9 + 0.2 * Math.random() },
              });
            h.foot = b.way;
          }
          const lies = b.lies > 0.5;
          // It is a long way down, and then she lets go of all her breath.
          if (lies && !h.lay && away < 80)
            mix.shot(sound('huff'), { ...{ at, near: 4, reach: 80, gain: 0.3, speed: 0.72 } });
          h.lay = lies;
          if (away < FAR.voice && Math.random() < dt * OFTEN * hour)
            says(who, Math.random() < HUMS ? 'hum' : 'moo', at, 0.42);
        }

        // Those who stay call after the one who leaves, and those who are there already call to the one who comes.
        if (answers > 0) {
          wait -= dt;
          if (wait <= 0) {
            const near = all.filter(({ away }) => away < FAR.voice);
            const who = near[Math.floor(Math.random() * near.length)];
            if (who) says(who.who, 'call', mouth(who.b, who.y), 0.5);
            answers--;
            wait = ANSWERS.every * (0.5 + Math.random());
          }
        }

        // Only for somebody who sits still beside them.
        bites -= dt;
        if (bites <= 0) {
          bites = 0.25 + 0.5 * Math.random();
          const near = all.filter(({ away }) => away < FAR.mouth);
          const one = near[Math.floor(Math.random() * near.length)];
          if (one && din < 0.25) {
            const eats = one.b.head < 0.15;
            mix.shot(sound(eats ? 'tear' : 'chew'), {
              ...{ at: mouth(one.b, one.y), near: 1.8, reach: FAR.mouth },
              ...{ gain: eats ? 0.34 : 0.2, speed: 0.88 + 0.24 * Math.random() },
            });
          }
        }

        const held = slinged(world);
        if (held) {
          const { who, entity, slung, body } = held;
          const { x, y, z } = body.p;
          const at = { x, y: y + 1.3, z };
          const nerve = world.get(entity, Temper)?.nerve ?? 0;
          const line = slung.craft === null ? undefined : world.get(slung.craft, Hanging);
          const turns = Math.abs(body.w.y);
          // It rings with every turn of her head, with the swing of the line, and the more the less she likes it.
          const much = slung.up
            ? 0.5 + 1.6 * nerve + 1.4 * clamp01(turns) + 2 * clamp01(line ? len3(line.swing) / 4 : 0)
            : 0.25;
          swings -= dt * much;
          if (swings <= 0) {
            swings = -Math.log(1 - 0.98 * Math.random());
            ring(who, at, slung.up ? 0.34 + 0.3 * nerve : 0.16);
          }
          if (kicked > 0) {
            ring(who, at, 0.85);
            mix.shot(sound('rattle'), {
              ...{ at, near: 6, reach: 150, gain: 0.6, speed: 0.92 + 0.16 * Math.random() },
            });
          }
          if (does === 'huff') mix.shot(sound('huff'), { ...{ at, near: 7, reach: 120, gain: 0.6 } });
          else if (does === 'call') says(who, 'call', at, 0.8);
          else if (slung.up && Math.random() < dt * OFTEN * (1 + 3 * nerve)) says(who, 'moo', at, 0.6);
        }
        kicked = 0;
        does = undefined;
      },
      reset() {
        known.clear();
        answers = 0;
        kicked = 0;
        does = undefined;
      },
    };
  },
});
