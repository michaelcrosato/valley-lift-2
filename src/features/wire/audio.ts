import { dist3, smoothstep, sub3, TAU, vec3, type Vec3, type World } from '#kernel/index.ts';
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
import { chirp, comes, Hum, hum } from '#audio/wire.ts';
import { Ground } from '#features/ground/api.ts';
import { BRACKETS } from '#features/narrows/api.ts';
import { findPerson, type PersonData } from '#features/people/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Wire, WOUND, type Top } from './api.ts';
import { drumOf } from './drum.ts';
import { HE, SHE } from './people.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** A drum that weighs as much as four people goes round on an iron axle in a timber frame. */
const rolls = (): Samples => {
  const seconds = 4;
  const x = samples(seconds);
  const next = hiss(1090);
  for (let k = 0; k < 170; k++) {
    const hertz = 88 + 130 * Math.abs(next());
    add(
      x,
      ring(0.16, [
        { hertz, gain: 0.7, dies: 0.032 },
        { hertz: hertz * 2.4, gain: 0.3, dies: 0.018 },
        { hertz: hertz * 5.1, gain: 0.12, dies: 0.008 },
      ]),
      0.3 + 0.7 * Math.abs(next()),
      Math.floor(Math.abs(next()) * x.length),
      true,
    );
  }
  level(x, 0.2);
  // The axle is dry. It grumbles more on one side.
  const iron = filter(whiteNoise(seconds, 1091), 'band', 590, 3.5);
  add(
    x,
    level(
      shape(iron, (t) => (0.55 + 0.45 * Math.sin((TAU * 5 * t) / seconds)) ** 2),
      0.05,
    ),
  );
  return level(x, 0.2);
};

/** One board of it is loose, and says so once in every turn. */
const knock = (): Samples =>
  peak(
    add(
      ring(0.3, [
        { hertz: 243, gain: 0.7, dies: 0.036 },
        { hertz: 418, gain: 0.5, dies: 0.03 },
        { hertz: 905, gain: 0.26, dies: 0.016 },
        { hertz: 1660, gain: 0.12, dies: 0.008 },
      ]),
      burst(0.04, 1092, { from: 300, to: 3600, dies: 0.004 }),
      0.4,
    ),
    0.75,
  );

/** Turn after turn of it comes off the others, and each of them shivers. */
const runs = (): Samples => {
  const seconds = 3;
  const x = samples(seconds);
  const next = hiss(1093);
  for (let k = 0; k < 240; k++) {
    const hertz = 1900 + 3700 * Math.abs(next());
    add(
      x,
      ring(0.07, [
        { hertz, gain: 0.5, dies: 0.013 },
        { hertz: hertz * 1.47, gain: 0.3, dies: 0.008 },
      ]),
      0.2 + 0.8 * Math.abs(next()) ** 2,
      Math.floor(Math.abs(next()) * x.length),
      true,
    );
  }
  level(x, 0.12);
  return level(add(x, level(filter(whiteNoise(seconds, 1094), 'band', 5000, 0.9), 0.05)), 0.13);
};

/** “It sings when you pull.” The strap that holds the drum back does, and the whole wire with it. */
const sings = (): Samples => {
  const seconds = 5;
  const x = samples(seconds);
  // Whole turns in the time it takes, so that its end fits its beginning.
  for (const [hertz, gain, wavers] of [
    [524, 1, 2],
    [527, 0.7, 3],
    [1050, 0.42, 5],
    [1571, 0.2, 4],
    [2633, 0.07, 7],
  ] as const) {
    const often = (TAU * wavers) / seconds;
    const bends = (5 * hertz) / 524;
    for (let i = 0; i < x.length; i++) {
      const t = i / RATE;
      const note = Math.sin(TAU * hertz * t + bends * Math.sin(often * t));
      x[i]! += gain * note * (0.7 + 0.3 * Math.sin(often * t + wavers));
    }
  }
  return level(x, 0.2);
};

/** The end of it was held by a bent nail. */
const ping = (): Samples => {
  const x = samples(0.9);
  add(
    x,
    ring(0.7, [
      { hertz: 1870, gain: 0.5, dies: 0.12 },
      { hertz: 2960, gain: 0.34, dies: 0.09 },
      { hertz: 4320, gain: 0.22, dies: 0.05 },
      { hertz: 6240, gain: 0.12, dies: 0.03 },
    ]),
  );
  add(x, chirp(0.8, 5, 1096), 0.6, at(0.02));
  return peak(x, 0.6);
};

/** Pliers, half a turn: copper gives, in many small steps. */
const twist = (): Samples => {
  const x = samples(0.36);
  const next = hiss(1097);
  for (let t = 0.02; t < 0.28; t += 0.007 + 0.006 * Math.abs(next()))
    add(
      x,
      ring(0.04, [
        { hertz: 820 + 1500 * t, gain: 0.5, dies: 0.008 },
        { hertz: 2140 + 2600 * t, gain: 0.4, dies: 0.005 },
      ]),
      Math.sin((Math.PI * t) / 0.3) * (0.5 + 0.5 * Math.abs(next())),
      at(t),
    );
  return peak(x, 0.6);
};

/** An arm's length of it, over the edge of the stone. */
const haul = (): Samples => {
  const seconds = 0.6;
  const swell = (t: number): number => Math.sin((Math.PI * t) / seconds) ** 1.6;
  const x = shape(filter(whiteNoise(seconds, 1098), 'band', 3300, 1.1, false), swell);
  peak(x, 0.4);
  const next = hiss(1099);
  for (let t = 0.05; t < 0.5; t += 0.012 + 0.014 * Math.abs(next()))
    add(x, ring(0.05, [{ hertz: 2300 + 2100 * Math.abs(next()), gain: 0.5, dies: 0.01 }]), swell(t), at(t));
  return peak(x, 0.55);
};

/** Pliers against the iron of the arm. */
const tap = (): Samples =>
  add(
    ring(0.4, [
      { hertz: 1130, gain: 0.5, dies: 0.05 },
      { hertz: 2710, gain: 0.4, dies: 0.035 },
      { hertz: 4890, gain: 0.2, dies: 0.02 },
    ]),
    burst(0.03, 1100, { from: 1500, to: 9000, dies: 0.003 }),
    0.5,
  );

/** It is made fast, and somebody knocks on it to hear whether it holds. So many metres away it is made fast as well. */
const answers = (metres: number, seconds: number, seed: number): Samples => {
  const x = samples(seconds);
  add(x, tap(), 0.45);
  for (const [k, gain] of [1, 0.55, 0.3].entries()) {
    const way = 2 * metres * (k + 1);
    add(x, chirp(1.5, way, seed + k), gain, at(comes(way)));
  }
  for (let i = 0; i < 4800; i++) x[x.length - 1 - i]! *= i / 4800;
  return peak(x, 0.7);
};

/** Sixty metres of it, off all at once. */
const whip = (): Samples => {
  const x = samples(1.8);
  const lash = burst(0.6, 1106, { from: 600, to: 5600, dies: 0.1, rise: 0.09 });
  peak(add(x, filter(lash, 'band', 1900, 0.8, false)), 0.7);
  add(x, chirp(1.2, 21, 1107), 0.6, at(0.05));
  add(x, chirp(1.2, 74, 1108), 0.4, at(0.14));
  for (let i = 0; i < 4800; i++) x[x.length - 1 - i]! *= i / 4800;
  return peak(x, 0.85);
};

/** A bowl with a spoon in it, a mug and a tin, on boards that are being moved. */
const dishes = (): Samples => {
  const x = samples(0.95);
  for (const [t, hertz, gain, dies] of [
    [0.02, 2380, 0.5, 0.11],
    [0.09, 3190, 0.36, 0.07],
    [0.13, 2395, 0.4, 0.1],
    [0.24, 1740, 0.3, 0.05],
    [0.31, 3170, 0.24, 0.06],
    [0.47, 2370, 0.2, 0.09],
  ] as const)
    add(
      x,
      ring(0.45, [
        { hertz, gain: 0.6, dies },
        { hertz: hertz * 2.32, gain: 0.35, dies: dies * 0.6 },
        { hertz: hertz * 3.87, gain: 0.16, dies: dies * 0.35 },
      ]),
      gain,
      at(t),
    );
  return peak(x, 0.5);
};

/** The boards themselves, laid down flat. */
const boards = (): Samples =>
  peak(
    add(
      burst(0.4, 1110, { from: 60, to: 900, dies: 0.03, rise: 0.002 }),
      ring(0.4, [
        { hertz: 137, gain: 0.7, dies: 0.05 },
        { hertz: 291, gain: 0.5, dies: 0.035 },
        { hertz: 566, gain: 0.3, dies: 0.02 },
      ]),
      0.8,
    ),
    0.6,
  );

/** Metres. The one who listens is behind the machine and above the drum, with a rotor in between. */
const NEAR = 26;
/** Metres from which one hears what somebody's hands are doing. */
const CLOSE = 7;
/** Seconds for each go at it, as long as the hands in the picture take. */
const GOES = { twist: 0.8, haul: 1.18 } as const;

const spot = vec3();
const air = vec3();
const way = vec3();

/** Where the wire is nearest to the ear, if it went straight from one end to the other. */
const nearest = (out: Vec3, a: Vec3, b: Vec3, ear: Readonly<Vec3>): Vec3 => {
  sub3(way, b, a);
  const long = way.x ** 2 + way.y ** 2 + way.z ** 2;
  const k = ((ear.x - a.x) * way.x + (ear.y - a.y) * way.y + (ear.z - a.z) * way.z) / Math.max(0.01, long);
  const t = Math.min(1, Math.max(0, k));
  out.x = a.x + way.x * t;
  out.y = a.y + way.y * t;
  out.z = a.z + way.z * t;
  return out;
};
/** What the wind does across it, m/s. `way` is still where it goes. */
const blows = (world: World, where: Vec3): number => {
  windAt(air, world, where);
  const flat = Math.max(0.01, Math.hypot(way.x, way.z));
  return Math.abs((air.x * way.z - air.z * way.x) / flat);
};
const handsOf = (world: World, p: PersonData): Vec3 => ({
  x: p.x,
  y: (p.y ?? world.use(Ground).height(p.x, p.z)) + 1.4,
  z: p.z,
});

/** The drum as the wire runs off it, the wire in the wind, and the hands at both ends. */
export default defineAudio({
  id: 'wire',
  sounds: {
    rolls,
    knock,
    runs,
    sings,
    hum: () => hum(1111),
    ping,
    twist,
    haul,
    near: () => answers(8, 1.2, 1101),
    over: () => answers(66, 2.4, 1103),
    whip,
    dishes,
    boards,
  },
  create(ctx) {
    const { mix, sound } = ctx;
    const drum = mix.spot(NEAR, 240);
    const wood = mix.loop(sound('rolls'), drum.in);
    const copper = mix.loop(sound('runs'), drum.in);
    const strap = mix.loop(sound('sings'), drum.in);
    const wind = new Hum(mix, sound('hum'), { near: 6, reach: 180, gain: 0.4 });
    let turned: number | undefined;
    let top: Top | undefined;
    /** Seconds until they are at it again. */
    const due = { [HE]: 0, [SHE]: 0 };

    const table = (world: World): void => {
      const { on } = world.state(Wire).top;
      const was = top;
      top = on;
      const p =
        was !== undefined && was !== on && (was === 'arms' || on === 'arms') && findPerson(world, 'dagny');
      if (!p) return;
      const here = {
        at: { ...handsOf(world, p), y: handsOf(world, p).y - (on === 'awning' ? 1.2 : 0.2) },
        near: 9,
      };
      mix.shot(sound('dishes'), {
        ...here,
        gain: on === 'arms' ? 0.45 : 0.6,
        speed: on === 'arms' ? 1.05 : 0.97,
      });
      if (on !== 'arms') mix.shot(sound('boards'), { ...here, gain: 0.5 });
    };
    const hands = (world: World, dt: number): void => {
      for (const who of [HE, SHE] as const) {
        const p = findPerson(world, who);
        const does = p?.works?.does;
        if (!p || (does !== 'twist' && does !== 'haul')) {
          due[who] = 0;
          continue;
        }
        due[who] -= dt;
        if (due[who] > 0) continue;
        due[who] = GOES[does] * (0.92 + 0.16 * Math.random());
        const speed = 0.9 + 0.22 * Math.random();
        mix.shot(sound(does), {
          at: handsOf(world, p),
          near: CLOSE,
          gain: does === 'twist' ? 0.65 : 0.7,
          speed,
        });
      }
    };
    const still = (): void => {
      for (const l of [wood, copper, strap]) l.set(0);
    };

    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        const s = world.state(Wire);
        const { strung } = s;
        table(world);
        hands(world, dt);
        const went = s.turned - (turned ?? s.turned);
        turned = s.turned;
        const d = strung && !strung.last ? drumOf(world) : undefined;
        if (d) {
          const { p } = d.body;
          drum.place(p.x, p.y + WOUND.axle, p.z);
          // Metres of wire in a second.
          const fast = (went / dt) * WOUND.radius;
          wood.set(0.6 * smoothstep(0.05, 3.5, fast), 0.7 + 0.1 * Math.min(fast, 7), 0.12);
          copper.set(0.45 * smoothstep(0.1, 4, fast), 0.85 + 0.06 * Math.min(fast, 7), 0.12);
          strap.set(0.3 * smoothstep(1.5, 5, fast), 0.8 + 0.07 * Math.min(fast, 7), 0.2);
          if (went > 0 && Math.floor(s.turned / TAU) !== Math.floor((s.turned - went) / TAU))
            mix.shot(sound('knock'), {
              at: p,
              near: NEAR,
              gain: 0.25 + 0.4 * smoothstep(0.3, 4, fast),
              speed: 0.95 + 0.1 * Math.random(),
            });
        } else still();
        const last = strung && (strung.last ?? d?.body.p);
        if (!strung || !last || dist3(strung.first, last) < 4) {
          wind.quiet();
          return;
        }
        nearest(spot, strung.first, last, mix.ear);
        wind.frame(spot, blows(world, spot));
      },
      reset() {
        turned = top = undefined;
        still();
        wind.quiet();
      },
      event(e) {
        const { world } = ctx.sim;
        if (e.type === 'wire:taken') {
          const p = findPerson(world, e.data.who);
          if (p) mix.shot(sound('ping'), { at: handsOf(world, p), near: 12, gain: 0.5 });
        } else if (e.type === 'wire:tied')
          mix.shot(sound(e.data.bank === 'hers' ? 'over' : 'near'), {
            at: BRACKETS[e.data.bank].at,
            near: 12,
            gain: e.data.bank === 'hers' ? 0.9 : 0.6,
            echo: e.data.bank === 'hers' ? 0.5 : 0.15,
          });
        else if (e.type === 'wire:off') {
          const d = drumOf(world);
          mix.shot(sound('whip'), { ...(d && { at: d.body.p }), near: NEAR, gain: 0.8, echo: 0.6 });
        }
      },
    };
  },
});
