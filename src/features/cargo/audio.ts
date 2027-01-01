import { smoothstep, type World } from '#kernel/index.ts';
import { burst, filter, mix as add, peak, RATE, ring, samples, shape, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { lid, slosh, splash } from '#audio/pot.ts';
import { Craft, doorOpen } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { above, Hold, OPEN } from './api.ts';

/** Metres below the rim at which it lifts the lid, and seconds before that can hop again. */
const LIFTS = 0.012;
const HOPS = 0.42;

/** Crates and doors, and soup. */
export default defineAudio({
  id: 'cargo',
  sounds: {
    crate: () =>
      peak(
        add(
          peak(burst(0.5, 71, { from: 50, to: 700, dies: 0.035, rise: 0.002 }), 0.6),
          ring(0.5, [
            { hertz: 118, gain: 0.8, dies: 0.05 },
            { hertz: 205, gain: 0.5, dies: 0.04 },
            { hertz: 391, gain: 0.24, dies: 0.025 },
            { hertz: 702, gain: 0.1, dies: 0.015 },
          ]),
        ),
        0.8,
      ),
    // Rollers in a dry rail, and the stop at the end.
    door: () => {
      const seconds = 0.8;
      const x = filter(filter(whiteNoise(seconds, 73), 'band', 900, 0.8, false), 'high', 250, 0.7, false);
      shape(
        x,
        (t) =>
          Math.sin((Math.PI * Math.min(t, 0.62)) / 0.62) ** 0.6 *
          (0.7 + 0.3 * Math.sin(2 * Math.PI * 34 * t)),
      );
      peak(x, 0.35);
      const all = add(samples(1.1), x);
      const stop = ring(0.3, [
        { hertz: 164, gain: 0.6, dies: 0.05 },
        { hertz: 498, gain: 0.35, dies: 0.03 },
        { hertz: 1290, gain: 0.15, dies: 0.015 },
      ]);
      return peak(add(all, stop, 0.8, Math.round(0.6 * RATE)), 0.7);
    },
    slosh,
    lid,
    splash,
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const open = new Map<number, number>();
    const pot = mix.spot(15, 120);
    const soup = mix.loop(sound('slosh'), pot.in);
    let hop = 0;
    let gush = 0;
    /** What slops about aboard, one pot at a time. Loud enough to be a warning beside a rotor: nobody looks at a gauge. */
    const swill = (world: World, dt: number): void => {
      const kinds = world.content(OPEN);
      hop -= dt;
      gush -= dt;
      for (const [, hold, b] of world.query(Hold, Body)) {
        const c = hold.crates.find((q) => kinds.has(q.kind) && q.wave && q.condition > 0.02);
        if (!c?.wave) continue;
        const of = kinds.get(c.kind)!;
        const gap = -above(of, c.wave, c.condition);
        pot.place(b.p.x, b.p.y, b.p.z);
        soup.set(1.15 * smoothstep(0.2, 2.4, Math.hypot(c.wave.vx, c.wave.vz)), 0.94, 0.12);
        if (!of.bare && gap < LIFTS && hop <= 0) {
          hop = HOPS;
          const gain = 0.5 + 0.6 * smoothstep(LIFTS, -0.012, gap);
          mix.shot(sound('lid'), { at: b.p, near: 15, gain, speed: 0.94 + 0.12 * Math.random() });
        }
        if (gap < 0 && gush <= 0) {
          gush = 0.5;
          const gain = 0.7 + 0.5 * smoothstep(0, -0.02, gap);
          mix.shot(sound('splash'), { at: b.p, near: 15, gain, speed: 0.92 + 0.16 * Math.random() });
        }
        return;
      }
      soup.set(0);
    };
    return {
      frame({ world, dt }) {
        if (dt > 0) swill(world, dt);
        for (const [e, c, b] of world.query(Craft, Body)) {
          const was = open.get(e);
          const now = Number(doorOpen(c, -1)) + Number(doorOpen(c, 1));
          if (was === now) continue;
          open.set(e, now);
          if (was !== undefined)
            mix.shot(sound('door'), { at: b.p, near: 15, gain: 0.45, speed: now < was ? 1.08 : 0.96 });
        }
      },
      event(e) {
        if (e.type !== 'cargo:loaded' && e.type !== 'cargo:unloaded' && e.type !== 'cargo:hurt') return;
        const b = ctx.sim.world.get(e.data.craft, Body);
        if (!b) return;
        const hurt = e.type === 'cargo:hurt';
        mix.shot(sound('crate'), {
          at: b.p,
          near: 15,
          gain: hurt ? 0.8 : e.type === 'cargo:loaded' ? 0.6 : 0.45,
          speed: hurt ? 1.25 : 0.95 + Math.random() * 0.12,
        });
      },
      reset() {
        open.clear();
        soup.set(0);
        hop = gush = 0;
      },
    };
  },
});
