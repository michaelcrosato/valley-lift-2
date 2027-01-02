import { clamp01, damp, smoothstep, TAU, type Entity, type World } from '#kernel/index.ts';
import type { GroundKind } from '#world/terrain.ts';
import {
  burst,
  filter,
  hiss,
  level,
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
import type { Loop, Spot } from '#audio/mixer.ts';
import { AIRFRAMES, Craft, type CraftData } from '#features/flight/api.ts';
import { Ground, type GroundService } from '#features/ground/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { Fire } from './fire.ts';

type Stereo = readonly [Samples, Samples];

/** Seconds in each loop, and how often in it the blades push. They are near enough to the rotor's own beat. */
const LONG = 3;
const PUSHES = 60;

/** Air driven along over something, from one pitch to another. It comes in waves, and each blade gives it a push. */
const rush = (seed: number, from: number, to: number, beat: number): Samples => {
  const x = filter(filter(whiteNoise(LONG, seed), 'high', from), 'low', to);
  const waves = level(filter(whiteNoise(LONG, seed + 1), 'low', 3), 0.32);
  return shape(x, (_, i) => {
    const push = 0.5 + 0.5 * Math.cos((TAU * PUSHES * i) / x.length);
    return Math.max(0.12, 1 + waves[i]!) * (1 - beat + beat * push);
  });
};

/** Many small hard things hitting something, anywhere in the loop. Few of them are loud. */
const patter = (x: Samples, seed: number, count: number, bits: readonly Samples[], gain: number): Samples => {
  const next = hiss(seed);
  for (let k = 0; k < count; k++)
    add(
      x,
      bits[k % bits.length]!,
      gain * Math.abs(next()) ** 2.6,
      Math.floor((0.5 + 0.5 * next()) * (x.length - 1)),
      true,
    );
  return x;
};
const both = (make: (seed: number) => Samples, seed: number, loud: number): Stereo =>
  level([make(seed), make(seed + 10)] as const, loud);

/** How loud all of it is, right under a hovering rotor. You should hear how low you are without looking. */
const LOUD = 0.95;

/** Which sound each kind of ground makes, and how much of it. */
const HEARD: Readonly<Record<GroundKind, readonly [Name, number]>> = {
  grass: ['grass', 0.85],
  forest: ['leaves', 0.8],
  dirt: ['grit', 0.7],
  gravel: ['grit', 1],
  rock: ['grit', 0.45],
  snow: ['grass', 0.5],
  water: ['spray', 1],
};
const NAMES = ['grass', 'leaves', 'grit', 'spray'] as const;
type Name = (typeof NAMES)[number];
type Shares = Record<Name, number>;

/** Things in a fire that burst, dry and small. */
const pop = (seed: number): Samples =>
  add(
    burst(0.05, seed, { from: 900, to: 9000, dies: 0.0018, rise: 0.0002 }),
    burst(0.09, seed + 1, { from: 140, to: 900, dies: 0.007, rise: 0.0006 }),
    0.9,
  );

/** Something that burns, and its place. */
interface Burning {
  readonly fire: Fire;
  spot?: Spot;
  loop?: Loop;
}

interface Voice {
  readonly spot: Spot;
  readonly loops: Readonly<Record<Name, Loop>>;
  readonly share: Shares;
  /** The loudest each may be now, on its way to `share`. */
  readonly now: Shares;
  wait: number;
}

/** Looks at what lies under the rotor, and at the treetops it blows into. */
const look = (
  out: Shares,
  ground: GroundService,
  c: Readonly<CraftData>,
  b: Readonly<BodyData>,
  radius: number,
): void => {
  for (const n of NAMES) out[n] = 0;
  const { wash, blow } = c.read;
  if (blow < 0.02) return;
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * TAU;
    // Most of the wind is under the tips and just outside them.
    const r = i === 8 ? 0 : radius * 1.05;
    const [name, much] = HEARD[ground.kind(b.p.x + Math.cos(a) * r, b.p.z + Math.sin(a) * r, b.p.y)];
    out[name] += (much * wash) / 9;
  }
  // Crowns can be a long way up from the ground.
  let crowns = 0;
  for (const t of ground.trees(b.p.x, b.p.z, radius * 1.5)) {
    const under = b.p.y + 1.7 - (t.y + t.height);
    crowns +=
      Math.exp(-((under / (radius * 1.5)) ** 2)) *
      smoothstep(radius * 1.5, radius * 0.7, Math.hypot(t.x - b.p.x, t.z - b.p.z));
  }
  out.leaves = Math.max(out.leaves, 1.15 * blow * clamp01(crowns * 0.6));
};

/** What a rotor stirs up, for the ears: grass that hisses, leaves, grit against tin, and water torn into spray. */
export default defineAudio({
  id: 'smoke',
  sounds: {
    grass: () => both((s) => add(rush(s, 1300, 5200, 0.42), rush(s + 3, 420, 1300, 0.55), 0.5), 401, 0.2),
    leaves: () => {
      const bits = [0, 1, 2, 3].map((k) =>
        burst(0.02, 420 + k, {
          from: 1500 + 700 * k,
          to: 6500 + 900 * k,
          dies: 0.0022 + 0.0011 * k,
          rise: 0.0004,
        }),
      );
      return both((s) => patter(level(rush(s, 260, 3300, 0.34), 0.2), s + 5, 900, bits, 1.1), 421, 0.2);
    },
    grit: () => {
      const bits = [
        ring(0.02, [
          { hertz: 2700, gain: 0.8, dies: 0.0016 },
          { hertz: 4300, gain: 0.5, dies: 0.0011 },
        ]),
        ring(0.02, [
          { hertz: 1650, gain: 0.8, dies: 0.0026 },
          { hertz: 3150, gain: 0.4, dies: 0.0015 },
        ]),
        burst(0.02, 441, { from: 2200, to: 9000, dies: 0.0016, rise: 0.0003 }),
      ];
      return both((s) => patter(level(rush(s, 170, 1700, 0.5), 0.2), s + 5, 420, bits, 1.5), 442, 0.2);
    },
    spray: () => {
      const bits = [0, 1, 2].map((k) => {
        // A drop closing over its own hole.
        const x = samples(0.03);
        let phase = 0;
        for (let i = 0; i < x.length; i++) {
          phase += (900 + 500 * k + 26000 * (i / RATE)) / RATE;
          x[i] = Math.sin(TAU * phase) * Math.exp(-i / RATE / 0.006) * Math.min(1, i / 40);
        }
        return x;
      });
      return both(
        (s) =>
          patter(
            level(add(rush(s, 850, 9500, 0.3), rush(s + 3, 110, 520, 0.62), 0.8), 0.2),
            s + 5,
            520,
            bits,
            0.5,
          ),
        461,
        0.2,
      );
    },
    // Small flames. They flap more than they roar.
    fire: () => {
      const x = filter(filter(whiteNoise(4.4, 481), 'high', 70), 'low', 520);
      const flaps = level(filter(whiteNoise(4.4, 482), 'low', 7), 0.42);
      add(x, filter(filter(whiteNoise(4.4, 483), 'high', 900), 'low', 4200), 0.22);
      return level(
        shape(x, (_, i) => Math.max(0.08, 0.8 + flaps[i]!)),
        0.16,
      );
    },
    pop: () => peak(pop(491), 0.6),
    snap: () => peak(add(pop(493), pop(495), 0.7), 0.6),
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const burning = new Map<Entity, Burning>();
    const burningOf = (e: Entity): Burning => {
      let b = burning.get(e);
      if (!b) burning.set(e, (b = { fire: new Fire() }));
      return b;
    };
    const putOut = (e: Entity): void => {
      burning.get(e)?.loop?.stop();
      burning.delete(e);
    };
    const burn = (
      dt: number,
      e: Entity,
      world: World,
      c: Readonly<CraftData>,
      b: Readonly<BodyData>,
    ): void => {
      const a = burningOf(e);
      a.fire.step(dt, world, c, b);
      const { flames } = a.fire;
      if (flames <= 0 && !a.loop) return;
      a.spot ??= mix.spot(9, 260);
      a.loop ??= mix.loop(sound('fire'), a.spot.in);
      a.spot.place(b.p.x, b.p.y + 0.8, b.p.z);
      a.loop.set(0.55 * flames, 0.9 + 0.2 * flames, 0.3);
      // Never the same twice, or the ear finds the loop.
      if (Math.random() < dt * 11 * flames)
        mix.shot(sound(Math.random() < 0.7 ? 'pop' : 'snap'), {
          at: b.p,
          near: 9,
          reach: 260,
          gain: 0.08 + 0.5 * Math.random() ** 3,
          speed: 0.6 + 0.9 * Math.random(),
        });
    };
    const voices = new Map<Entity, Voice>();
    const start = (): Voice => {
      const spot = mix.spot(14, 420);
      const loop = (name: Name): Loop => mix.loop(sound(name), spot.in);
      return {
        spot,
        loops: { grass: loop('grass'), leaves: loop('leaves'), grit: loop('grit'), spray: loop('spray') },
        share: { grass: 0, leaves: 0, grit: 0, spray: 0 },
        now: { grass: 0, leaves: 0, grit: 0, spray: 0 },
        wait: 0,
      };
    };
    return {
      event(e) {
        if (e.type === 'flight:crash') burningOf(e.data.craft).fire.fall();
        if (e.type !== 'flight:impact') return;
        const b = ctx.sim.world.get(e.data.craft, Body);
        if (b) burningOf(e.data.craft).fire.land(ctx.sim.world, b);
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const ground = world.use(Ground);
        for (const [e, c, b] of world.query(Craft, Body)) {
          let v = voices.get(e);
          if (!v) voices.set(e, (v = start()));
          v.spot.place(b.p.x, ground.top(b.p.x, b.p.z, b.p.y), b.p.z);
          if (c.wrecked) burn(dt, e, world, c, b);
          else if (burning.has(e)) putOut(e);
          v.wait -= dt;
          if (v.wait <= 0) {
            v.wait = 0.12;
            look(v.share, ground, c, b, world.define(AIRFRAMES, c.airframe).rotor.radius);
          }
          for (const n of NAMES) {
            v.now[n] = damp(v.now[n], v.share[n], 5, dt);
            // Harder wind is louder and brighter.
            v.loops[n].set(LOUD * v.now[n] ** 1.2, 0.86 + 0.2 * v.now[n]);
          }
        }
      },
      reset() {
        for (const v of voices.values()) for (const l of Object.values(v.loops)) l.stop();
        voices.clear();
        for (const e of [...burning.keys()]) putOut(e);
      },
    };
  },
});
