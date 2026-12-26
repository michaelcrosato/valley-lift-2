import { clamp, clamp01, damp, lerp, smoothstep, TAU, type Entity } from '#kernel/index.ts';
import type { GroundKind } from '#world/terrain.ts';
import { burst, filter, peak, ring, mix as add } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { detour, type Bounce, type Loop, type Spot } from '#audio/mixer.ts';
import { exhaustRoar, rotorSounds, turbineWhine, type RotorSounds } from '#audio/rotor.ts';
import { Craft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { HERON } from './numbers.ts';

let made: RotorSounds | undefined;
const rotor = (): RotorSounds =>
  (made ??= rotorSounds({
    turns: HERON.rotor.speed / TAU,
    blades: HERON.rotor.blades,
    tailTurns: HERON.tail.gearing,
    tailBlades: 2,
    seed: 1971,
  }));

type LoopName = 'thump' | 'slap' | 'swish' | 'tail' | 'gear' | 'groan' | 'whine' | 'roar';

interface Voice {
  readonly spot: Spot;
  readonly loops: Readonly<Record<LoopName, Loop>>;
  /** All of it again, off the ground between it and you. */
  readonly below: Bounce;
  /** What that ground is, and seconds until it is looked at again. */
  ground: { kind: GroundKind; height: number; wait: number };
  /** Speed of the turbine itself, 0 to 1. It winds up long before the rotor does. */
  core: number;
  slap: number;
  /** Seconds into the start the last time we looked. */
  since: number;
}

/** How loud all of it is together. Loud enough to feel, quiet enough to hear the radio and to leave room for worse. */
const LOUD = 0.5;

/** What the Heron sounds like: deep and loud, with a loose panel. */
export default defineAudio({
  id: 'heron',
  sounds: {
    thump: () => rotor().thump,
    slap: () => rotor().slap,
    swish: () => rotor().swish,
    tail: () => rotor().tail,
    gear: () => rotor().gear,
    groan: () => rotor().groan,
    whine: () => turbineWhine(31),
    roar: () => exhaustRoar(47),
    // The igniters, snapping away until the fuel catches.
    spark: () => peak(burst(0.05, 5, { from: 1800, to: 7000, dies: 0.004, rise: 0.0004 }), 0.5),
    // And then it catches.
    light: () => {
      const x = burst(1.2, 6, { from: 30, to: 260, dies: 0.24, rise: 0.09 });
      return peak(add(x, burst(0.9, 8, { from: 200, to: 900, dies: 0.12, rise: 0.05 }), 0.3), 0.8);
    },
    panel: () =>
      peak(
        filter(
          ring(0.09, [
            { hertz: 410, gain: 1, dies: 0.012 },
            { hertz: 1130, gain: 0.7, dies: 0.008 },
          ]),
          'high',
          200,
          0.7,
          false,
        ),
        0.4,
      ),
  },
  create({ mix, sound, stage }) {
    const voices = new Map<Entity, Voice>();

    const start = (): Voice => {
      const spot = mix.spot(15, 2600);
      spot.in.gain.value = LOUD;
      const all = mix.ctx.createGain();
      all.connect(spot.in);
      // The deep part rolls round the hills. The thin part does not carry that far.
      const beat = mix.ctx.createGain();
      beat.connect(all);
      const send = mix.ctx.createGain();
      send.gain.value = 0.5 * LOUD;
      beat.connect(send).connect(mix.echo);
      const now = mix.ctx.currentTime + 0.02;
      const loop = (name: LoopName): Loop =>
        mix.loop(sound(name), name === 'thump' || name === 'slap' || name === 'swish' ? beat : all, now);
      return {
        spot,
        loops: {
          thump: loop('thump'),
          slap: loop('slap'),
          swish: loop('swish'),
          tail: loop('tail'),
          gear: loop('gear'),
          groan: loop('groan'),
          whine: loop('whine'),
          roar: loop('roar'),
        },
        below: mix.bounce(all, spot.in),
        ground: { kind: 'grass', height: 0, wait: 0 },
        core: 0,
        slap: 0,
        since: 0,
      };
    };

    return {
      frame({ dt, world }) {
        for (const [e, c, b] of world.query(Craft, Body)) {
          if (c.airframe !== 'heron') continue;
          let v = voices.get(e);
          if (!v) voices.set(e, (v = start()));
          v.spot.place(b.p.x, b.p.y, b.p.z);
          if (dt === 0) continue;
          const { read } = c;
          const away = stage.camera.position.distanceTo(b.p);
          const inside = smoothstep(6, 3, away);

          // ---- the ground
          const { ground } = v;
          const { ear } = mix;
          ground.wait -= dt;
          if (ground.wait <= 0) {
            ground.wait = 0.1;
            const g = world.use(Ground);
            // It comes back from the spot that lies between you, nearer to whoever is lower.
            const under = g.top(b.p.x, b.p.z, b.p.y);
            const a = Math.max(0.5, b.p.y - under);
            const share = a / (a + Math.max(0.5, ear.y - under));
            const x = lerp(b.p.x, ear.x, share);
            const z = lerp(b.p.z, ear.z, share);
            ground.height = g.top(x, z, b.p.y);
            ground.kind = g.kind(x, z, b.p.y);
          }
          v.below.set(detour(b.p, ear, ground.height), away, ground.kind);

          // ---- the engine
          const starting = c.engine === 'starting';
          const running = c.engine === 'running';
          const core = running
            ? 0.72 + 0.28 * clamp01(read.torque)
            : starting
              ? 0.22 * smoothstep(0, 2.6, c.since) + 0.5 * smoothstep(2.4, 10.5, c.since)
              : 0;
          v.core = damp(v.core, core, core > v.core ? 2.4 : running ? 1.4 : 0.32, dt);
          // The blades are gone from one moment to the next, and for that moment nothing holds the turbine back.
          if (c.wrecked && c.since < 0.3) v.core = damp(v.core, 1.2, 5, dt);
          if (starting) {
            const beat = (t: number): number => Math.floor(t * 6.5);
            if (c.since > 1.1 && c.since < 3.4 && beat(c.since) !== beat(v.since))
              mix.shot(sound('spark'), { at: b.p, near: 15, gain: 0.3 });
            if (c.since >= 2.5 && v.since < 2.5)
              mix.shot(sound('light'), { at: b.p, near: 15, gain: 0.2, echo: 0.4 });
          }
          v.since = starting ? c.since : 0;
          const lit = running || (starting && c.since > 2.5);
          v.loops.whine.set(0.22 * v.core ** 1.6 * (1 - 0.35 * inside), 0.04 + 0.96 * v.core);
          v.loops.roar.set(
            (lit ? 0.3 * v.core + 0.34 * clamp01(read.torque) : 0) * (1 - 0.4 * inside),
            0.55 + 0.45 * v.core,
            0.5,
          );

          // ---- the rotor
          const n = c.rotor.speed / HERON.rotor.speed;
          const loud = clamp(n, 0, 1.1) ** 3;
          if (c.wrecked) {
            // Stubs do not beat the air. They only swish, over a gearbox full of teeth.
            for (const name of ['thump', 'slap', 'tail'] as const)
              v.loops[name].set(0, Math.max(n, 0.2), 0.02);
            v.loops.swish.set(0.3 * loud, n);
            v.loops.gear.set(0.3 * loud, n);
            v.loops.groan.set(0.4 * loud, 0.7 * n, 0.1);
            continue;
          }
          const load = clamp(c.rotor.thrust / (HERON.grossMax * 9.81), 0, 1.5);
          // Blades crack when they fly through their own wake, which is on the way down, and when they go fast or
          // pull hard.
          const { climb, airspeed } = read;
          const wake =
            smoothstep(0.8, 3.2, -climb) * smoothstep(8, 18, airspeed) * smoothstep(56, 38, airspeed);
          const fast = smoothstep(36, 62, airspeed);
          const pull = smoothstep(1, 1.4, load);
          // On the way out of the hover they run over the edge of it, all four in turn.
          const over = 0.6 * read.passing;
          v.slap = damp(v.slap, 0.3 + 0.7 * Math.max(wake, over, 0.55 * fast, 0.7 * pull), 3.5, dt);
          v.loops.thump.set(loud * (0.3 + 0.75 * load) * (1 + 0.3 * read.passing) * (1 - 0.2 * inside), n);
          v.loops.slap.set(loud * n * v.slap * (1 - 0.6 * inside), n);
          v.loops.swish.set(
            loud * (0.42 + 0.3 * load + 0.3 * smoothstep(5, 50, airspeed)) * (1 - 0.4 * inside),
            n,
          );
          v.loops.tail.set(loud * (0.12 + 0.34 * clamp01(Math.abs(c.tail.thrust) / HERON.tail.thrustMax)), n);
          v.loops.gear.set(loud * (0.035 + 0.05 * clamp01(read.torque) + 0.16 * inside), n);
          // The needle is on its way into the red, and the gearbox knows it first.
          v.loops.groan.set(loud * 0.34 * smoothstep(0.88, 1.12, read.torque) * (1 + 0.4 * inside), n, 0.15);

          // The loose panel Dagny keeps hearing.
          if (n > 0.3 && Math.random() < dt * (0.5 + 7 * read.shake) * n)
            mix.shot(sound('panel'), {
              at: b.p,
              near: 15,
              gain: 0.1 + 0.25 * read.shake,
              speed: 0.9 + Math.random() * 0.25,
            });
        }
      },
      reset() {
        for (const v of voices.values()) for (const l of Object.values(v.loops)) l.stop();
        voices.clear();
      },
    };
  },
});
