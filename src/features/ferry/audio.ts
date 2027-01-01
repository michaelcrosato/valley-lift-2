import { clamp01, damp, len3, smoothstep, vec3 } from '#kernel/index.ts';
import { defineAudio } from '#audio/feature.ts';
import { slosh } from '#audio/pot.ts';
import { creaking } from '#audio/rope.ts';
import { Ground } from '#features/ground/api.ts';
import { Afloat } from '#features/hook/api.ts';
import { Person } from '#features/people/api.ts';
import { BANKS, Ferry, isRope } from './api.ts';
import { bucketful, falls, froth, grates, plump, ramp, rush, scoop, slaps } from './audio/boat.ts';
import { boatOf } from './boat.ts';
import { lowered } from './look.ts';
import { far, side, spot as onRiver } from './water.ts';

/** Metres. Most of it is heard from the bank, or from a helicopter that stands there with its engine off. */
const NEAR = 7;
const REACH = 190;
/** A bucket goes under at this share of each round, and what was in it takes so many seconds down to the river. */
const DIPS = 0.96;
const FALLS = 0.52;
/** So much of a ramp's way down is left when its end touches the stones. */
const LIES = 0.96;

/** A flat box of boards on a river: what runs under it, what is in it, and what holds it. */
export default defineAudio({
  id: 'ferry',
  sounds: {
    ...{ slaps, rush, froth, grates, scoop, plump, ramp, falls, slosh },
    bucketful: () => bucketful(FALLS),
    creaks: () => creaking(1891),
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const spot = mix.spot(NEAR, REACH);
    const at = vec3();
    const loops = {
      slaps: mix.loop(sound('slaps'), spot.in),
      rush: mix.loop(sound('rush'), spot.in),
      froth: mix.loop(sound('froth'), spot.in),
      grates: mix.loop(sound('grates'), spot.in),
      slosh: mix.loop(sound('slosh'), spot.in),
      creaks: mix.loop(sound('creaks'), spot.in),
    };
    /** How much what is in her is stirred, and how hard somebody is pulling. */
    let stirred = 0;
    let pulls = 0;
    /** Which of his buckets is full, and -1 while nobody bails. */
    let dipped = -1;
    /** The ramps that lie on a bank. Nobody knows at first, and then it makes no sound that they do. */
    let lain: readonly boolean[] | undefined;
    const quiet = (): void => {
      for (const loop of Object.values(loops)) loop.set(0);
      stirred = pulls = 0;
      dipped = -1;
      lain = undefined;
    };
    const here = { at, near: NEAR, reach: REACH };

    return {
      reset: quiet,
      frame({ dt, world }) {
        if (dt === 0) return;
        const b = boatOf(world);
        const wet = b && world.get(b.entity, Afloat);
        if (!b || !wet || far(b.body.p, mix.ear) > REACH) {
          quiet();
          return;
        }
        const s = world.state(Ferry);
        const { p, v, w } = b.body;
        at.x = p.x;
        at.y = p.y + 0.3;
        at.z = p.z;
        spot.place(at.x, at.y, at.z);

        const through = Math.hypot(wet.ahead, wet.aside);
        const floats = smoothstep(0.02, 0.09, wet.deep);
        const fast = smoothstep(0.3, 4.5, through);
        loops.slaps.set(0.55 * floats * (1 - 0.8 * fast), 1, 0.3);
        loops.rush.set(0.8 * floats * fast, 0.86 + 0.3 * clamp01(through / 6), 0.15);
        loops.froth.set(0.9 * floats * smoothstep(2.4, 6, through), 0.9 + 0.25 * clamp01(through / 8), 0.15);

        // Her bottom is on the stones where nothing bears her, and a bit of it where she lies at a bank.
        const down = BANKS.map((bank) => lowered(b.body, bank));
        const moves = len3(v);
        const rubs = Math.max(1 - floats, 0.45 * Math.max(...down));
        loops.grates.set(0.9 * rubs * smoothstep(0.05, 0.9, moves), 0.84 + 0.2 * clamp01(moves / 2), 0.06);

        // Hand over hand, and in between it only has to hold her.
        const ropes = BANKS.filter((bank) => s.ends[bank] !== null).length;
        pulls = damp(pulls, s.pulled && moves > 0.1 ? 1 : 0.28, 2, dt);
        loops.creaks.set(s.torn === null ? 0.3 * ropes * pulls : 0, 0.66, 0.2);

        const lies = down.map((how) => how > LIES);
        for (const [i, bank] of BANKS.entries()) {
          if (!lain || !lies[i] || lain[i]) continue;
          const { x, z } = onRiver(0, side(bank) * 18);
          mix.shot(sound('ramp'), { ...here, at: vec3(x, world.use(Ground).height(x, z), z), gain: 0.8 });
        }
        lain = lies;

        let round = -1;
        for (const [, { deck, works }] of world.query(Person))
          if (deck?.on === b.entity && works?.does === 'bail')
            round = Math.floor((works.turned ?? 0) + 1 - DIPS);
        stirred = damp(stirred, clamp01(len3(w) * 5 + moves * 0.12 + (round < 0 ? 0 : 0.5)), 1.5, dt);
        loops.slosh.set(0.75 * smoothstep(20, 420, wet.aboard) * stirred, 0.6, 0.15);

        if (round > dipped)
          mix.shot(sound('scoop'), {
            ...here,
            gain: 0.55,
            // With less in her he has to scrape it together.
            speed: 1.08 - 0.2 * smoothstep(20, 300, wet.aboard) + 0.08 * Math.random(),
            // He bends down to the first one.
            after: dipped < 0 ? 0.25 : 0,
          });
        dipped = round;
      },
      event(e) {
        if (e.type === 'ferry:bailed')
          mix.shot(sound('bucketful'), { ...here, gain: 0.6, speed: 0.94 + 0.12 * Math.random() });
        else if (e.type === 'ferry:stone') {
          const { stone } = ctx.sim.world.state(Ferry);
          if (stone) mix.shot(sound('plump'), { ...here, at: { ...stone, y: at.y }, gain: 0.9 });
        } else if (e.type === 'telegraph:cut' && isRope(e.data.id))
          mix.shot(sound('falls'), { ...here, at: e.data, gain: 0.8, after: 0.7 });
      },
    };
  },
});
