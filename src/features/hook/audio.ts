import { clamp01, damp, smoothstep } from '#kernel/index.ts';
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
import { Body } from '#features/physics/api.ts';
import { Slung } from './api.ts';

/** A steel jaw under the floor: the catch gives, and the jaw falls open against its stop. */
const clunk = (): Samples => {
  const x = samples(0.7);
  const jaw = (gain: number, at: number, pitch: number): void => {
    add(
      x,
      burst(0.05, 1051 + at * 100, { from: 700, to: 7000, dies: 0.004 }),
      0.5 * gain,
      Math.round(at * RATE),
    );
    add(
      x,
      ring(0.5, [
        { hertz: 164 * pitch, gain: 0.7, dies: 0.05 },
        { hertz: 417 * pitch, gain: 0.5, dies: 0.06 },
        { hertz: 983 * pitch, gain: 0.34, dies: 0.045 },
        { hertz: 1730 * pitch, gain: 0.2, dies: 0.03 },
        { hertz: 3120 * pitch, gain: 0.1, dies: 0.018 },
      ]),
      gain,
      Math.round(at * RATE),
    );
  };
  jaw(0.55, 0, 1.3);
  jaw(1, 0.07, 1);
  return peak(x, 0.8);
};

/** Timber runners and a loose axle: it stands, rocks, and rattles. */
const stand = (): Samples => {
  const x = samples(0.95);
  peak(add(x, burst(0.6, 1055, { from: 34, to: 240, dies: 0.055, rise: 0.003 })), 0.7);
  add(
    x,
    ring(0.6, [
      { hertz: 71, gain: 0.55, dies: 0.09 },
      { hertz: 143, gain: 0.4, dies: 0.06 },
      { hertz: 262, gain: 0.26, dies: 0.04 },
    ]),
  );
  const next = hiss(1056);
  for (const [k, at] of [0.03, 0.11, 0.17, 0.26, 0.31, 0.43].entries()) {
    const hertz = 540 + 420 * Math.abs(next());
    add(
      x,
      ring(0.3, [
        { hertz, gain: 0.3, dies: 0.035 },
        { hertz: hertz * 2.7, gain: 0.18, dies: 0.02 },
        { hertz: hertz * 4.1, gain: 0.08, dies: 0.012 },
      ]),
      0.8 * 0.72 ** k,
      Math.round(at * RATE),
    );
  }
  return peak(x, 0.85);
};

/** A thick rope takes up its slack. It has no note, only a blow, and then the lay of it tightens. */
const tighten = (): Samples => {
  const x = samples(0.9);
  add(
    x,
    ring(0.7, [
      { hertz: 46, gain: 0.8, dies: 0.12 },
      { hertz: 93, gain: 0.5, dies: 0.09 },
      { hertz: 171, gain: 0.2, dies: 0.05 },
    ]),
  );
  const next = hiss(1058);
  let at = 0.03;
  for (let k = 0; k < 34 && at < 0.8; k++) {
    add(
      x,
      ring(0.03, [
        { hertz: 380 + 70 * next(), gain: 0.4, dies: 0.006 },
        { hertz: 1010 + 180 * next(), gain: 0.26, dies: 0.003 },
      ]),
      0.8 * (1 - at / 0.8),
      Math.round(at * RATE),
    );
    at += 0.009 + 0.0011 * k;
  }
  return peak(x, 0.75);
};

/** Rope and eye as they work under a load that swings: rows of small slips, now and then, for as long as it goes on. */
const strain = (): Samples => {
  const seconds = 6;
  const x = samples(seconds);
  const next = hiss(1061);
  for (let at = 0.1; at < seconds; at += 0.35 + 0.5 * Math.abs(next())) {
    const hertz = 300 + 210 * Math.abs(next());
    const slips = 9 + Math.floor(12 * Math.abs(next()));
    let t = at;
    for (let k = 0; k < slips; k++) {
      add(
        x,
        ring(0.035, [
          { hertz: hertz * (1 + k * 0.006), gain: 0.5, dies: 0.007 },
          { hertz: hertz * 2.63, gain: 0.3, dies: 0.004 },
          { hertz: hertz * 5.2, gain: 0.12, dies: 0.002 },
        ]),
        Math.sin((Math.PI * (k + 0.5)) / slips),
        Math.round(t * RATE),
        true,
      );
      t += 0.011 + 0.004 * Math.abs(next());
    }
  }
  return peak(x, 0.6);
};

/** The whole line coming down on itself. */
const fall = (): Samples => {
  const x = filter(whiteNoise(0.8, 1064), 'band', 1500, 0.6, false);
  shape(x, (t) => Math.min(1, t / 0.18) * Math.exp(-Math.max(0, t - 0.18) / 0.11));
  peak(x, 0.4);
  const next = hiss(1065);
  for (let k = 0; k < 14; k++)
    add(
      x,
      burst(0.08, 1070 + k, { from: 120, to: 1400, dies: 0.012 }),
      0.35 + 0.3 * Math.abs(next()),
      Math.round((0.16 + 0.03 * k) * RATE),
    );
  return peak(x, 0.6);
};

/** Metres. The one who listens is behind the machine and above the load, with a rotor in between. */
const NEAR = 26;

/** What the line, the hook and the load have to say about it. */
export default defineAudio({
  id: 'hook',
  sounds: { clunk, stand, tighten, strain, fall },
  create(ctx) {
    const { mix, sound } = ctx;
    const spot = mix.spot(NEAR, 220);
    const works = mix.loop(sound('strain'), spot.in);
    let was = 0;
    let swing = 0;
    const quiet = (): void => {
      was = swing = 0;
      works.set(0);
    };
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        for (const [, slung, body] of world.query(Slung, Body)) {
          if (slung.craft === null || slung.pull < 200) continue;
          // It is the change in what it carries that makes a rope creak.
          const change = Math.abs(slung.pull - was) / dt / 1000;
          was = slung.pull;
          swing = damp(swing, Math.min(6, change), 2.5, dt);
          spot.place(body.p.x, body.p.y + 3, body.p.z);
          works.set(0.75 * smoothstep(0.12, 2.4, swing), 0.86 + 0.1 * clamp01(slung.pull / 9000), 0.15);
          return;
        }
        quiet();
      },
      reset: quiet,
      event(e) {
        if (!e.type.startsWith('hook:') || !('data' in e)) return;
        const { world } = ctx.sim;
        const load = 'load' in e.data ? world.get(e.data.load, Body) : undefined;
        if (!load) return;
        const here = { at: load.p, near: NEAR };
        const craft = 'craft' in e.data ? world.get(e.data.craft, Body) : undefined;
        const above = { at: craft?.p ?? load.p, near: NEAR };
        if (e.type === 'hook:hooked') mix.shot(sound('clunk'), { ...above, gain: 0.5, speed: 1.12 });
        else if (e.type === 'hook:freed') {
          const torn = e.data.how === 'snapped';
          mix.shot(sound('clunk'), {
            ...above,
            gain: torn ? 1 : 0.7,
            speed: torn ? 0.8 : 1,
            echo: torn ? 0.6 : 0.2,
          });
          // The rope takes a moment to come down.
          mix.shot(sound('fall'), { ...here, gain: 0.5, after: 0.25 });
        } else if (e.type === 'hook:taut')
          mix.shot(sound('tighten'), {
            ...here,
            gain: 0.3 + 0.6 * smoothstep(0.2, 2.5, e.data.speed),
            speed: 1.08 - 0.2 * smoothstep(0.5, 3, e.data.speed),
          });
        else if (e.type === 'hook:set') mix.shot(sound('stand'), { ...here, gain: 0.9 });
        else if (e.type === 'hook:struck') {
          const hit = smoothstep(0.3, 6, e.data.speed);
          const wet =
            e.data.against === 'ground' && world.use(Ground).kind(load.p.x, load.p.z, load.p.y) === 'water';
          mix.shot(sound('stand'), {
            ...here,
            gain: (wet ? 0.4 : 1) * (0.35 + 1.1 * hit),
            speed: 1.12 - 0.35 * hit,
            echo: 0.5 * hit,
          });
        }
      },
    };
  },
});
