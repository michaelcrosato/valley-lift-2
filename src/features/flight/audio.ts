import { clamp01, damp, smoothstep } from '#kernel/index.ts';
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
} from '#audio/dsp.ts';
import type { Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { Craft, playerCraft } from './api.ts';
import { clank, crunch, grind, rake, underSkids } from './audio/skids.ts';

const thud = (): Samples => {
  const x = burst(0.7, 61, { from: 30, to: 190, dies: 0.06, rise: 0.004 });
  peak(x, 0.7);
  return peak(
    add(
      x,
      ring(0.7, [
        { hertz: 58, gain: 0.7, dies: 0.1 },
        { hertz: 127, gain: 0.35, dies: 0.07 },
        { hertz: 344, gain: 0.12, dies: 0.05 },
        { hertz: 910, gain: 0.05, dies: 0.03 },
      ]),
    ),
    0.9,
  );
};

/** Skids are springs. They creak when the weight comes on. */
const creak = (): Samples => {
  const x = samples(0.5);
  const next = hiss(77);
  let t = 0.01;
  // A creak is a row of little slips, slower and slower.
  for (let k = 0; k < 26 && t < 0.45; k++) {
    add(
      x,
      ring(0.03, [
        { hertz: 520 + 60 * next(), gain: 0.5, dies: 0.006 },
        { hertz: 1240 + 90 * next(), gain: 0.35, dies: 0.004 },
        { hertz: 2310, gain: 0.15, dies: 0.003 },
      ]),
      1 - k / 30,
      Math.round(t * RATE),
    );
    t += 0.008 + k * 0.0009;
  }
  return peak(x, 0.35);
};

const crash = (): Samples => {
  const x = samples(3.2);
  const next = hiss(13);
  add(x, burst(2, 1, { from: 24, to: 150, dies: 0.4, rise: 0.006 }), 3.2);
  add(x, burst(1.4, 2, { from: 120, to: 1600, dies: 0.17, rise: 0.003 }), 1.1);
  add(x, burst(0.8, 3, { from: 900, to: 6000, dies: 0.1, rise: 0.002 }), 0.5);
  // Sheet metal, folding and falling for some time after.
  for (let k = 0; k < 22; k++) {
    const after = k < 5 ? 0.02 + k * 0.05 : 0.3 + 1.9 * Math.abs(next()) ** 1.4;
    const low = 170 + 520 * Math.abs(next());
    const dies = 0.03 + 0.16 * Math.abs(next());
    add(
      x,
      ring(0.8, [
        { hertz: low, gain: 0.5, dies },
        { hertz: low * 2.31, gain: 0.32, dies: dies * 0.7 },
        { hertz: low * 3.87, gain: 0.2, dies: dies * 0.5 },
        { hertz: low * 6.1, gain: 0.12, dies: dies * 0.3 },
      ]),
      0.5 * Math.exp(-after * 0.9),
      Math.round(after * RATE),
    );
  }
  return peak(x, 0.98);
};

/** Metal that gives way a little more. */
const crumple = (): Samples => {
  const x = burst(1.1, 111, { from: 40, to: 420, dies: 0.08, rise: 0.003 });
  peak(x, 0.8);
  add(x, burst(0.5, 112, { from: 700, to: 5200, dies: 0.05, rise: 0.001 }), 0.3);
  const next = hiss(113);
  for (let k = 0; k < 9; k++) {
    const after = 0.012 * k + 0.5 * Math.abs(next()) ** 2;
    const low = 210 + 640 * Math.abs(next());
    const dies = 0.02 + 0.07 * Math.abs(next());
    add(
      x,
      ring(0.4, [
        { hertz: low, gain: 0.4, dies },
        { hertz: low * 2.43, gain: 0.26, dies: dies * 0.6 },
        { hertz: low * 4.1, gain: 0.14, dies: dies * 0.4 },
      ]),
      0.7 * Math.exp(-after * 2),
      Math.round(after * RATE),
    );
  }
  return peak(x, 0.85);
};

/** Blades that hit something, twenty a second, each a little shorter than the last, and their ends whirling off. */
const shatter = (): Samples => {
  const x = samples(2.2);
  const next = hiss(121);
  let at = 0;
  for (let k = 0; k < 7; k++) {
    const hard = 1 - 0.1 * k;
    const place = Math.round(at * RATE);
    add(
      x,
      burst(0.3, 122 + k, { from: 260, to: 8000, dies: 0.013 + 0.008 * Math.abs(next()), rise: 0.0005 }),
      hard,
      place,
    );
    add(x, burst(0.4, 132 + k, { from: 32, to: 230, dies: 0.05, rise: 0.0015 }), 2.6 * hard, place);
    add(
      x,
      ring(0.25, [
        { hertz: 290 + 80 * next(), gain: 0.42, dies: 0.03 },
        { hertz: 760 + 190 * next(), gain: 0.3, dies: 0.019 },
        { hertz: 1810 + 420 * next(), gain: 0.18, dies: 0.011 },
      ]),
      hard,
      place,
    );
    at += 0.046 + 0.013 * next();
  }
  // Two ends, not in step.
  for (const [seed, from, pitch, late] of [
    [141, 12.5, 700, 0.16],
    [142, 9.3, 460, 0.24],
  ] as const) {
    let turns = 0;
    const whirl = shape(filter(whiteNoise(1.8, seed), 'band', pitch, 0.9, false), (t) => {
      turns += (from * Math.exp(-0.35 * t)) / RATE;
      return (0.5 + 0.5 * Math.cos(Math.PI * 2 * turns)) ** 3 * smoothstep(0, 0.08, t) * Math.exp(-t / 0.55);
    });
    add(x, peak(whirl, 0.36), 1, Math.round(late * RATE));
  }
  return peak(x, 0.95);
};

const splash = (): Samples => {
  const x = burst(2.4, 21, { from: 120, to: 3800, dies: 0.42, rise: 0.03 });
  return peak(add(x, burst(1.2, 22, { from: 30, to: 130, dies: 0.2, rise: 0.01 }), 2.4), 0.95);
};

/** Everything that is loose, rattling. */
const rattle = (): Samples => {
  const seconds = 2.6;
  const x = samples(seconds);
  const next = hiss(5);
  const bits = [
    burst(0.04, 31, { from: 700, to: 2600, dies: 0.004 }),
    burst(0.05, 32, { from: 300, to: 1100, dies: 0.007 }),
    burst(0.03, 33, { from: 1800, to: 5200, dies: 0.0025 }),
  ];
  for (let k = 0; k < seconds * 80; k++) {
    // In time with the blades, near enough.
    const beat = Math.floor(((next() + 1) / 2) * seconds * 20) / 20;
    add(
      x,
      bits[k % 3]!,
      0.3 + 0.7 * Math.abs(next()),
      Math.round((beat + 0.012 * Math.abs(next())) * RATE),
      true,
    );
  }
  return level(x, 0.13);
};

/**
 * Blades that catch air they have just stirred up: the whole skin drums, twice a turn and never twice alike, until the
 * machine flies clear of it.
 */
const buffet = (): Samples => {
  const seconds = 2.8;
  const beats = 28;
  const next = hiss(63);
  const hard = Array.from({ length: beats }, () => 0.35 + 0.65 * Math.abs(next()));
  const late = Array.from({ length: beats }, () => 0.16 * next());
  const skin = filter(filter(whiteNoise(seconds, 64), 'low', 330), 'high', 45);
  const tin = filter(whiteNoise(seconds, 65), 'band', 720, 1.1);
  add(skin, tin, 0.5);
  return level(
    shape(skin, (t) => {
      const beat = (t / seconds) * beats;
      const k = Math.floor(beat);
      const u = beat - k - 0.3 - late[k % beats]!;
      return 0.1 + hard[k % beats]! * Math.exp(-((u / (u < 0 ? 0.1 : 0.24)) ** 2));
    }),
    0.2,
  );
};

/** A panel that has lost its screws. It claps once every turn of the rotor, never twice alike, and bounces. */
const TURNS = 9;
const TURN = 0.2;
const panel = (): Samples => {
  const x = samples(TURNS * TURN);
  const next = hiss(97);
  const some = (): number => Math.abs(next());
  const clap = (pitch: number): Samples =>
    add(
      burst(0.12, 95, { from: 260, to: 3200, dies: 0.009, rise: 0.001 }),
      ring(0.12, [
        { hertz: 214 * pitch, gain: 0.5, dies: 0.03 },
        { hertz: 547 * pitch, gain: 0.42, dies: 0.024 },
        { hertz: 1130 * pitch, gain: 0.26, dies: 0.014 },
        { hertz: 2480 * pitch, gain: 0.12, dies: 0.007 },
      ]),
      0.8,
    );
  for (let k = 0; k < TURNS; k++) {
    const hard = 0.45 + 0.55 * some();
    let at = (k + 0.05 * next()) * TURN;
    let gap = 0.05 + 0.02 * some();
    for (let hop = hard; hop > 0.16; hop *= 0.5) {
      add(x, clap(0.94 + 0.12 * some()), hop, Math.round(at * RATE), true);
      at += gap;
      gap *= 0.62;
    }
  }
  return level(x, 0.12);
};

/** Air, skids, and what a pilot does not want to hear. The machine's own voice is with the machine. */
export default defineAudio({
  id: 'flight',
  sounds: {
    wind: () => {
      const one = (seed: number): Samples => {
        const x = filter(filter(whiteNoise(4, seed), 'low', 520, 0.6), 'high', 70);
        return add(x, filter(whiteNoise(4, seed + 1), 'band', 1500, 0.5), 0.12);
      };
      return level([one(81), one(91)] as const, 0.2);
    },
    rattle,
    buffet,
    panel,
    scrape: () => {
      const x = filter(whiteNoise(2.2, 41), 'band', 1500, 0.45);
      const catches = filter(whiteNoise(2.2, 42), 'low', 26);
      level(catches, 0.4);
      return level(
        shape(x, (_, i) => Math.max(0.05, 0.5 + 1.6 * catches[i]!)),
        0.2,
      );
    },
    // Rotor speed is too low. Real ones have this very horn.
    horn: () => {
      const x = samples(0.8);
      for (let i = 0; i < x.length; i++) {
        const t = i / RATE;
        x[i] =
          Math.tanh(2.2 * Math.sin(2 * Math.PI * 660 * t)) *
          smoothstep(0, 0.01, t % 0.4) *
          smoothstep(0.24, 0.23, t % 0.4);
      }
      return level(filter(x, 'low', 2400), 0.12);
    },
    rake,
    grind,
    thud,
    crunch,
    clank,
    creak,
    shatter,
    crash,
    crumple,
    splash,
    knock: () =>
      peak(
        add(
          burst(0.4, 51, { from: 60, to: 900, dies: 0.05 }),
          ring(0.4, [
            { hertz: 233, gain: 0.5, dies: 0.06 },
            { hertz: 611, gain: 0.3, dies: 0.04 },
          ]),
        ),
        0.8,
      ),
  },
  create(ctx) {
    const { mix, sound, stage } = ctx;
    const { world: bus } = mix.bus;
    const wind = mix.loop(sound('wind'), bus);
    const shaking = mix.loop(sound('rattle'), bus);
    const loose = mix.loop(sound('panel'), bus);
    const drumming = mix.loop(sound('buffet'), bus);
    const scrape = mix.loop(sound('scrape'), bus);
    const raking = mix.loop(sound('rake'), bus);
    const grinding = mix.loop(sound('grind'), bus);
    const horn = mix.loop(sound('horn'), bus);
    let shake = 0;
    let quiet = 0;
    return {
      frame({ dt, world }) {
        const p = playerCraft(world);
        if (!p || dt === 0) return;
        const { read, rotor, wrecked, engine, condition } = p.craft;
        const v = world.need(p.entity, Body).v;
        const inside = smoothstep(6, 3, stage.camera.position.distanceTo(world.need(p.entity, Body).p));
        const rush = clamp01(read.airspeed / 62);
        // What tumbles whistles more than what flies.
        wind.set((wrecked ? 1.5 : 0.75 + 0.35 * inside) * rush ** 1.9, 0.75 + 0.5 * rush, 0.12);
        const bump = Math.abs(read.bump);
        shake = damp(shake, wrecked ? 0 : read.shake + 0.16 * bump, 6, dt);
        // A good jolt makes the whole airframe groan.
        quiet -= dt;
        if (bump > 1.3 && quiet < 0) {
          quiet = 0.7 + Math.random();
          mix.shot(sound('creak'), {
            at: world.need(p.entity, Body).p,
            near: 15,
            gain: 0.12 + 0.12 * Math.min(bump, 4),
            speed: 1.1 + 0.3 * Math.random(),
          });
        }
        shaking.set(0.9 * smoothstep(0.08, 0.9, shake), 0.9 + 0.15 * rush);
        // Not while it stands: then the skids hold it still.
        drumming.set(wrecked || read.landed ? 0 : 0.62 * read.passing, 0.9 + 0.25 * read.rotor * rush, 0.1);
        const spin = wrecked ? 0 : smoothstep(0.12, 0.7, read.rotor);
        loose.set(0.75 * spin * smoothstep(0.95, 0.25, condition), Math.max(0.2, read.rotor));
        const here = world.need(p.entity, Body).p;
        const ground = world.use(Ground);
        const dragging = wrecked && here.y - ground.top(here.x, here.z, here.y) < 2;
        const slide = read.landed || dragging ? Math.hypot(v.x, v.z) : 0;
        const loud = (dragging ? 1 : 0.7) * smoothstep(0.25, 3, slide);
        const pitch = (dragging ? 0.6 : 0.8) + 0.3 * smoothstep(0, 5, slide);
        const on = loud > 0 ? underSkids(ground, p.craft.skids, here) : undefined;
        scrape.set(on ? loud * (1 - on.steel - 0.6 * on.stones) : 0, pitch);
        raking.set(on ? loud * on.stones : 0, pitch);
        grinding.set(on ? 0.7 * loud * on.steel : 0, pitch);
        const slow =
          !wrecked && !read.landed && engine !== 'starting' && read.rotor < 0.92 && rotor.speed > 5;
        horn.set(slow ? 0.5 : 0, 1, 0.02);
      },
      event(e) {
        if (!e.type.startsWith('flight:') || !('data' in e)) return;
        const { world } = ctx.sim;
        if (!('craft' in e.data)) return;
        const craft = world.get(e.data.craft, Craft);
        const body = world.get(e.data.craft, Body);
        if (!craft || !body) return;
        const here = { at: body.p, near: 15 };
        if (e.type === 'flight:touchdown') {
          const hit = smoothstep(0.1, 3.2, e.data.speed);
          mix.shot(sound('thud'), {
            ...here,
            gain: 0.22 + 0.75 * hit,
            speed: 1.1 - 0.25 * hit,
            echo: 0.3 * hit,
          });
          mix.shot(sound('creak'), { ...here, gain: 0.4 + 0.5 * hit, after: 0.05, speed: 1.05 - 0.2 * hit });
          const on = underSkids(world.use(Ground), craft.skids, body.p);
          const says = (name: 'clank' | 'crunch' | 'splash', much: number, speed: number): void => {
            if (much > 0)
              mix.shot(sound(name), { ...here, gain: much * (0.3 + 0.7 * hit), speed, echo: 0.3 * hit });
          };
          says('clank', 0.6 * on.steel, 1.08 - 0.16 * hit);
          says('crunch', 0.8 * on.stones, 1.1 - 0.2 * hit);
          says('splash', 0.4 * on.water, 1.2);
        } else if (e.type === 'flight:liftoff') {
          mix.shot(sound('creak'), { ...here, gain: 0.3, speed: 1.2 });
          // The planks spring back.
          const { steel } = underSkids(world.use(Ground), craft.skids, body.p);
          if (steel > 0) mix.shot(sound('clank'), { ...here, gain: 0.12 * steel, speed: 1.15 });
        } else if (e.type === 'flight:damage')
          mix.shot(sound('knock'), { ...here, gain: 0.3 + 0.7 * clamp01(e.data.amount * 3), echo: 0.3 });
        // Blades that stand still break nothing.
        else if (e.type === 'flight:crash' && craft.read.rotor > 0.25)
          mix.shot(sound('shatter'), { ...here, gain: 1.4, echo: 1 });
        else if (e.type === 'flight:impact') {
          const hit = smoothstep(1, 14, e.data.speed);
          const wet = world.use(Ground).kind(body.p.x, body.p.z, body.p.y) === 'water';
          if (wet) mix.shot(sound('splash'), { ...here, gain: 0.45 + 0.5 * hit, echo: 0.4 * hit });
          if (hit > 0.3) {
            mix.shot(sound('crash'), {
              ...here,
              gain: (wet ? 0.5 : 1) * (0.5 + 1.2 * hit),
              speed: (wet ? 0.85 : 1.14) - 0.14 * hit,
              echo: hit,
            });
            // Three tonnes, felt more than heard.
            mix.shot(sound('thud'), { ...here, gain: (wet ? 0.8 : 2.4) * hit, speed: 0.6, echo: 0.6 * hit });
          } else
            mix.shot(sound('crumple'), {
              ...here,
              gain: (wet ? 0.4 : 1) * (0.3 + 1.2 * hit),
              speed: 0.85 + 0.3 * Math.random(),
              echo: 0.3,
            });
        }
      },
    };
  },
});
