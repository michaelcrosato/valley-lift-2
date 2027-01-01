import { hashString, vec3, type Vec3, type World } from '#kernel/index.ts';
import { burst, filter, hiss, mix as add, peak, RATE, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Rush, whoosh, type Upright } from '#audio/rush.ts';
import { chirp, Hum, hum } from '#audio/wire.ts';
import { Body } from '#features/physics/api.ts';
import { windAt } from '#features/weather/api.ts';
import { PIN_HEIGHT, type Span } from '#world/line.ts';
import { Telegraph, type TelegraphService } from './api.ts';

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

/** Metres from which a pole is heard at all, and seconds until the ear looks for another one. */
const HEARD = 70;
const LOOKS = 0.25;

/** The top of the nearest pole that still carries a wire, and that wire. Nobody has used it for years. The wind does. */
const singing = (
  { line, up }: TelegraphService,
  ear: Readonly<Vec3>,
): { at: Vec3; span: Span } | undefined => {
  let found: { at: Vec3; span: Span } | undefined;
  let least = HEARD;
  for (const [i, span] of line.spans.entries()) {
    if (!up[i]) continue;
    for (const k of [span.from, span.to]) {
      const { x, y, z } = line.poles[k]!;
      const far = Math.hypot(x - ear.x, y + PIN_HEIGHT - ear.y, z - ear.z);
      if (far >= least) continue;
      least = far;
      found = { at: { x, y: y + PIN_HEIGHT, z }, span };
    }
  }
  return found;
};

/** From 0 to 1, always the same for the same wire. */
const own = (id: string): number => (hashString(id) % 101) / 100;

/** What the wires have to say about it, and the poles as you go past. */
export default defineAudio({
  id: 'telegraph',
  sounds: { snap, lash, creak, whoosh: () => whoosh(731), hum: () => hum(1120) },
  create(ctx) {
    const { mix, sound } = ctx;
    // Thin and close: over almost before it is there.
    const rush = new Rush(mix, sound('whoosh'), { gain: 0.6, pitch: 1.6, reach: 16 });
    const wind = new Hum(mix, sound('hum'), { near: 5, reach: HEARD, gain: 0.55 });
    const air = vec3();
    let looks = 0;
    const listen = (world: World): void => {
      const near = singing(world.use(Telegraph), mix.ear);
      if (!near) {
        wind.quiet();
        return;
      }
      const { poles } = world.use(Telegraph).line;
      const [a, b] = [poles[near.span.from]!, poles[near.span.to]!];
      windAt(air, world, near.at);
      const [x, z] = [b.x - a.x, b.z - a.z];
      const long = Math.max(1, Math.hypot(x, z));
      // Mostly it blows along the road, and so along the wire. But never quite, and never for long.
      wind.frame(near.at, (Math.abs(air.x * z - air.z * x) + 0.3 * Math.abs(air.x * x + air.z * z)) / long);
    };
    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        looks -= dt;
        if (looks <= 0) {
          looks = LOOKS;
          listen(world);
        }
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
            speed: 0.9 + 0.36 * own(e.data.id),
          });
        } else if (e.type === 'telegraph:cut') {
          const { x, y, z, id, by, craft, rope } = e.data;
          const at = { x, y, z };
          // Each wire has its own length and its own note. Hemp is a dull one.
          const speed = rope ? 0.52 : 0.87 + 0.26 * own(id);
          mix.shot(sound('snap'), { at, near: 18, gain: by === 'rotor' ? 0.95 : 0.8, speed, echo: 0.7 });
          const b = ctx.sim.world.get(craft, Body);
          if (b && !rope)
            mix.shot(sound('lash'), { at: b.p, near: 10, gain: 0.4, speed, after: 0.08 + 0.15 * own(id) });
        }
      },
    };
  },
});
