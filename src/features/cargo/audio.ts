import { clamp, smoothstep, TAU, type World } from '#kernel/index.ts';
import { burst, filter, mix as add, peak, RATE, ring, samples, shape, whiteNoise } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { BEAT, rattle, shards, snap, ticks } from '#audio/glass.ts';
import { lid, slosh, splash } from '#audio/pot.ts';
import { AIRFRAMES, Craft, doorOpen } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { above, BRITTLE, Hold, leftIn, OPEN, trembles } from './api.ts';

/** Metres below the rim at which it lifts the lid, and seconds before that can hop again. */
const LIFTS = 0.012;
const HOPS = 0.42;

/** Crates and doors, soup, and glass. */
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
    ticks,
    rattle,
    snap,
    shards,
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
    const crates = mix.spot(15, 120);
    const loose = mix.loop(sound('ticks'), crates.in);
    const loud = mix.loop(sound('rattle'), crates.in);
    const bits = mix.loop(sound('shards'), crates.in);
    let snaps = 0;
    /** What is brittle aboard. It tells how much the floor shakes before anything breaks. */
    const jingle = (world: World, dt: number): void => {
      const kinds = world.content(BRITTLE);
      snaps = Math.max(0, snaps - dt);
      let [much, gone, speed] = [0, 0, 1];
      for (const [, hold, c, b] of world.query(Hold, Craft, Body)) {
        const all = hold.crates.filter((q) => kinds.has(q.kind));
        if (all.length === 0) continue;
        const { rotor } = world.define(AIRFRAMES, c.airframe);
        crates.place(b.p.x, b.p.y, b.p.z);
        much = trembles(c.read);
        gone = all.reduce((n, q) => n + kinds.get(q.kind)!.holds - leftIn(world, q), 0);
        speed = clamp((c.rotor.speed * rotor.blades) / TAU / BEAT, 0.5, 1.2);
        break;
      }
      loose.set(0.7 * smoothstep(0.02, 0.4, much), speed, 0.1);
      loud.set(1.2 * smoothstep(0.25, 1.1, much) ** 1.3, speed, 0.1);
      bits.set(0.8 * smoothstep(0, 8, gone) * smoothstep(0.05, 1, much), speed, 0.1);
    };
    return {
      frame({ world, dt }) {
        if (dt > 0) {
          swill(world, dt);
          jingle(world, dt);
        }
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
        if (e.type === 'cargo:broken') {
          const b = ctx.sim.world.get(e.data.craft, Body);
          // Several at once are heard one after the other, or they would sound like one.
          if (b && snaps < 0.5)
            mix.shot(sound('snap'), {
              at: b.p,
              near: 15,
              gain: 0.9,
              speed: 0.9 + 0.25 * Math.random(),
              after: snaps,
            });
          snaps += 0.09;
          return;
        }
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
        loose.set(0);
        loud.set(0);
        bits.set(0);
        hop = gush = snaps = 0;
      },
    };
  },
});
