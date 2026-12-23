import { burst, filter, hiss, mix as add, peak, RATE, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Rush, whoosh, type Upright } from '#audio/rush.ts';
import { Body } from '#features/physics/api.ts';
import { PIN_HEIGHT } from '#world/line.ts';
import { Telegraph } from './api.ts';

/**
 * A blow running along a wire. High notes travel faster than low ones in a stiff wire, so far away the knock has become a
 * whistle that dives, and it comes back from the next pole, and from the one after that.
 */
const chirp = (seconds: number, metres: number, seed: number): Samples => {
  const x = samples(seconds);
  const next = hiss(seed);
  const rough = 0.02 * next();
  let phase = 0;
  // Bending waves in 4 mm of copper: metres a second for each square root of a hertz.
  const quick = 9.6;
  const first = metres / (quick * Math.sqrt(9000));
  for (let i = 0; i < x.length; i++) {
    const t = first + i / RATE;
    const hertz = Math.max(70, (metres / (quick * t)) ** 2);
    phase += (2 * Math.PI * hertz * (1 + rough)) / RATE;
    // Low notes arrive spread out, and so more softly.
    const loud = Math.min(1, i / (0.0012 * RATE)) * (hertz / 9000) ** 0.36 * Math.exp((-i / RATE) * 4.2);
    x[i] = Math.sin(phase) * loud * Math.min(1, (x.length - i) / 960);
  }
  return x;
};

/** The wire itself, let go all at once: a slack, tuneless string. */
const snap = (): Samples => {
  const x = samples(1.7);
  add(x, burst(0.12, 701, { from: 900, to: 9000, dies: 0.006 }), 1);
  add(x, chirp(1.2, 14, 702), 0.75, Math.floor(0.004 * RATE));
  add(x, chirp(1.2, 47, 703), 0.4, Math.floor(0.06 * RATE));
  add(x, chirp(1.1, 92, 704), 0.22, Math.floor(0.17 * RATE));
  add(
    x,
    ring(1.6, [
      { hertz: 58, gain: 0.5, dies: 0.3 },
      { hertz: 87.5, gain: 0.34, dies: 0.24 },
      { hertz: 151, gain: 0.2, dies: 0.17 },
      { hertz: 233, gain: 0.12, dies: 0.12 },
    ]),
    0.5,
  );
  for (let i = 0; i < 2400; i++) x[x.length - 1 - i]! *= i / 2400;
  return peak(x, 0.85);
};

/** The loose end coming past. */
const lash = (): Samples => {
  const x = filter(
    burst(0.5, 711, { from: 700, to: 5200, dies: 0.09, rise: 0.07 }),
    'band',
    2100,
    0.9,
    false,
  );
  return peak(x, 0.7);
};

/** Metal under strain, about to give. */
const creak = (): Samples => {
  const x = samples(0.6);
  const next = hiss(721);
  let at = 0;
  let gap = 0.03;
  while (at < 0.5) {
    const k = 0.4 + 0.6 * Math.abs(next());
    add(
      x,
      ring(0.06, [
        { hertz: 640 + 900 * (at / 0.5), gain: k, dies: 0.012 },
        { hertz: 1710 + 1500 * (at / 0.5), gain: k * 0.6, dies: 0.008 },
      ]),
      1,
      Math.floor(at * RATE),
    );
    at += gap;
    gap = Math.max(0.006, gap * 0.86);
  }
  return peak(x, 0.7);
};

/** What the wires have to say about it, and the poles as you go past. */
export default defineAudio({
  id: 'telegraph',
  sounds: { snap, lash, creak, whoosh: () => whoosh(731) },
  create(ctx) {
    const { mix, sound } = ctx;
    // Thin and close: over almost before it is there.
    const rush = new Rush(mix, sound('whoosh'), { gain: 0.6, pitch: 1.6, reach: 16 });
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const { poles } = world.use(Telegraph).line;
        rush.frame(dt, (x, z, reach) => {
          const near: Upright[] = [];
          for (const p of poles)
            if (Math.abs(p.x - x) < reach && Math.abs(p.z - z) < reach)
              near.push({ x: p.x, z: p.z, top: p.y + PIN_HEIGHT, wide: 0.6 });
          return near;
        });
      },
      reset: () => rush.reset(),
      event(e) {
        if (e.type === 'telegraph:caught') {
          const { x, y, z } = e.data;
          mix.shot(sound('creak'), {
            at: { x, y, z },
            near: 12,
            gain: 0.45,
            speed: 0.9 + 0.12 * e.data.wire,
          });
        } else if (e.type === 'telegraph:cut') {
          const { x, y, z, wire, by, craft } = e.data;
          const at = { x, y, z };
          // Each wire has its own length and its own note.
          const speed = [0.94, 1.06, 0.87, 1.13][wire]!;
          mix.shot(sound('snap'), { at, near: 18, gain: by === 'rotor' ? 0.95 : 0.8, speed, echo: 0.7 });
          const b = ctx.sim.world.get(craft, Body);
          if (b) mix.shot(sound('lash'), { at: b.p, near: 10, gain: 0.4, speed, after: 0.08 + 0.05 * wire });
        }
      },
    };
  },
});
