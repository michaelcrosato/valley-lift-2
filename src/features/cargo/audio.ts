import { burst, filter, mix as add, peak, RATE, ring, samples, shape, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Craft, doorOpen } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';

/** Crates and doors. */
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
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const open = new Map<number, number>();
    return {
      frame({ world }) {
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
      reset: () => open.clear(),
    };
  },
});
