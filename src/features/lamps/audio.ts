import type { Vec3 } from '#kernel/index.ts';
import {
  burst,
  filter,
  hiss,
  mix as add,
  peak,
  RATE,
  ring,
  samples,
  shape,
  whiteNoise,
  type Samples,
} from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Ground } from '#features/ground/api.ts';
import type { Point } from '#features/people/api.ts';
import { Lamps, type Round } from './api.ts';
import { FLAME, lampAt, onStreet, tapAt } from './posts.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** The little door in the glass, pushed open with the tip of a pole. It swings back against its frame. */
const opens = (): Samples => {
  const x = samples(0.55);
  const pane = ring(0.24, [
    { hertz: 655, gain: 0.3, dies: 0.02 },
    { hertz: 1490, gain: 0.6, dies: 0.02 },
    { hertz: 3140, gain: 0.4, dies: 0.013 },
    { hertz: 5230, gain: 0.16, dies: 0.007 },
  ]);
  add(x, pane, 0.9, at(0.01));
  add(x, burst(0.02, 1186, { from: 900, to: 7000, dies: 0.002 }), 0.5, at(0.01));
  add(x, pane, 0.32, at(0.21));
  return peak(x, 0.6);
};

/** A wick takes the flame: the air behind the glass jumps, flutters, and is quiet. */
const catches = (): Samples => {
  const x = samples(0.95);
  const jump = filter(whiteNoise(0.4, 1187), 'low', 420, 0.9, false);
  add(
    x,
    peak(
      shape(jump, (t) => Math.min(1, t / 0.006) * Math.exp(-t / 0.05)),
      0.9,
    ),
  );
  const flutter = filter(whiteNoise(0.85, 1188), 'band', 270, 1.1, false);
  shape(flutter, (t) => Math.min(1, t / 0.06) * Math.exp(-t / 0.2) * (0.62 + 0.38 * Math.sin(108 * t)));
  add(x, peak(flutter, 0.4), 1, at(0.04));
  const glass = ring(0.5, [
    { hertz: 2330, gain: 0.5, dies: 0.09 },
    { hertz: 3890, gain: 0.3, dies: 0.05 },
    { hertz: 5660, gain: 0.12, dies: 0.03 },
  ]);
  add(x, glass, 0.055, at(0.014));
  return peak(x, 0.65);
};

/** A match along its box, and it flares. */
const match = (): Samples => {
  const x = samples(0.95);
  const scratch = filter(whiteNoise(0.24, 1189), 'band', 3300, 0.8, false);
  shape(scratch, (t) => Math.sin((Math.PI * t) / 0.24) ** 0.7 * (0.65 + 0.35 * Math.sin(560 * t)));
  add(x, peak(scratch, 0.5));
  const flare = filter(whiteNoise(0.72, 1190), 'band', 1400, 0.5, false);
  add(
    x,
    peak(
      shape(flare, (t) => Math.min(1, t / 0.05) * Math.exp(-t / 0.15)),
      0.75,
    ),
    1,
    at(0.2),
  );
  return peak(x, 0.55);
};

/** A thin stream of oil into a can. The fuller that is, the higher it sounds. */
const LONG = 2.9;
const pours = (): Samples => {
  const x = samples(LONG);
  const next = hiss(1191);
  for (let t = 0.04; t < LONG - 0.12; t += 0.009 + 0.019 * Math.abs(next())) {
    const full = t / LONG;
    const hertz = 430 + 560 * full ** 2 + 190 * next();
    add(
      x,
      ring(0.05, [
        { hertz, gain: 0.8, dies: 0.009 },
        { hertz: hertz * 2.31, gain: 0.3, dies: 0.004 },
      ]),
      Math.min(1, t / 0.3, (LONG - t) / 0.35) * (0.15 + 0.6 * next() ** 2),
      at(t),
    );
  }
  const stream = filter(whiteNoise(LONG, 1192), 'band', 2600, 0.6, false);
  add(
    x,
    peak(
      shape(stream, (t) => Math.min(1, t / 0.2, (LONG - t) / 0.3)),
      0.09,
    ),
  );
  return peak(x, 0.5);
};

/** Seconds after they have begun: the can is under the tap, the pole is up at the glass, the match is out of its box. */
const AFTER = { pours: 0.3, opens: 1.2, match: 0.45 } as const;

/** What one hears of somebody who goes round and lights the lamps. */
export default defineAudio({
  id: 'lamps',
  sounds: { opens, catches, match, pours },
  create(ctx) {
    const { mix, sound } = ctx;
    const over = ({ x, z }: Point, high: number): Vec3 => ({
      x,
      y: ctx.sim.world.use(Ground).height(x, z) + high,
      z,
    });
    const flame = (lamp: number): Vec3 =>
      over(lampAt(ctx.sim.world, lamp), FLAME[onStreet(lamp) ? 'post' : 'stake']);
    /** Since when each of them has been at what they are doing. */
    const since = new Map<string, number>();
    const begins = ({ does, lamp }: Round): void => {
      if (does === 'fills')
        mix.shot(sound('pours'), {
          at: over(tapAt(ctx.sim.world), 0.3),
          near: 2,
          reach: 50,
          gain: 0.5,
          after: AFTER.pours,
        });
      else if (does === 'lights' && lamp !== null)
        mix.shot(sound(onStreet(lamp) ? 'opens' : 'match'), {
          at: flame(lamp),
          near: 2.5,
          reach: 70,
          gain: 0.45,
          after: onStreet(lamp) ? AFTER.opens : AFTER.match,
          speed: 0.94 + 0.12 * Math.random(),
        });
    };
    return {
      event(e) {
        if (e.type !== 'lamps:lit') return;
        const { lamp } = e.data;
        mix.shot(sound('catches'), {
          at: flame(lamp),
          near: 4,
          reach: 110,
          gain: onStreet(lamp) ? 0.6 : 0.35,
          speed: (onStreet(lamp) ? 0.95 : 1.25) + 0.1 * Math.random(),
        });
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const { rounds } = world.state(Lamps);
        for (const who of since.keys()) if (!rounds[who]) since.delete(who);
        for (const [who, r] of Object.entries(rounds)) {
          if (r.since === null) since.delete(who);
          else if (since.get(who) !== r.since) {
            since.set(who, r.since);
            if (world.time - r.since < 0.5) begins(r);
          }
        }
      },
      reset() {
        since.clear();
      },
    };
  },
});
