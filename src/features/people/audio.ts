import { clamp01, TICK, vec3, type World } from '#kernel/index.ts';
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
import { dip } from '#audio/pot.ts';
import { grains } from '#audio/stones.ts';
import { chatter } from '#audio/voice.ts';
import { Ground, type Tread } from '#features/ground/api.ts';
import {
  atHand,
  BRUSH,
  indoors,
  PEOPLE,
  Person,
  RUNG,
  SHOVE,
  shoves,
  strokeAt,
  type Handiwork,
  type PersonData,
} from './api.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** A boot on loose stones: the heel, and then the rest of it. */
const gravel = (): Samples => {
  const x = samples(0.26);
  const two = (t: number): number =>
    Math.exp(-(((t - 0.02) / 0.022) ** 2)) + 0.75 * Math.exp(-(((t - 0.115) / 0.045) ** 2));
  grains(x, { many: 60, seed: 1125, from: 0, to: 0.22, loud: two });
  peak(x, 0.7);
  add(x, burst(0.12, 1126, { from: 45, to: 190, dies: 0.018 }), 0.5);
  return peak(x, 0.75);
};

/** The same boot in grass, which has little to say. */
const grass = (): Samples => {
  const seconds = 0.24;
  const x = filter(filter(whiteNoise(seconds, 1127), 'band', 2300, 0.6, false), 'high', 700, 0.7, false);
  shape(x, (t) => Math.sin((Math.PI * t) / seconds) ** 2 * (0.55 + 0.45 * Math.sin(210 * t) ** 2));
  peak(x, 0.4);
  add(x, burst(0.12, 1128, { from: 40, to: 150, dies: 0.02 }), 0.4);
  return peak(x, 0.5);
};

/** And on steel planks, which are loose, and hollow underneath. */
const plank = (): Samples => {
  const x = samples(0.3);
  const steel = ring(0.2, [
    { hertz: 268, gain: 0.7, dies: 0.03 },
    { hertz: 655, gain: 0.45, dies: 0.026 },
    { hertz: 1390, gain: 0.24, dies: 0.016 },
    { hertz: 2480, gain: 0.1, dies: 0.008 },
  ]);
  add(x, steel, 0.8);
  add(x, burst(0.12, 1133, { from: 45, to: 260, dies: 0.016 }), 0.8);
  add(x, steel, 0.4, at(0.092));
  return peak(x, 0.55);
};

/** On a rung, and the ladder knocks against what it leans on. */
const rung = (): Samples => {
  const x = samples(0.3);
  const wood = ring(0.16, [
    { hertz: 236, gain: 0.8, dies: 0.03 },
    { hertz: 412, gain: 0.5, dies: 0.022 },
    { hertz: 838, gain: 0.26, dies: 0.012 },
    { hertz: 1460, gain: 0.1, dies: 0.007 },
  ]);
  add(x, wood, 1);
  add(x, burst(0.03, 1129, { from: 200, to: 3200, dies: 0.004 }), 0.35);
  add(x, wood, 0.28, at(0.085));
  return peak(x, 0.7);
};

/** Wheels on a road that nobody has rolled for four years. */
const wheels = (): Samples => {
  const seconds = 3;
  const x = samples(seconds);
  grains(x, { many: 520, seed: 1130, from: 0, to: seconds, loud: () => 1, circle: true });
  level(x, 0.1);
  add(x, level(filter(whiteNoise(seconds, 1131), 'band', 1900, 0.5), 0.025));
  add(x, level(filter(whiteNoise(seconds, 1132), 'low', 120, 0.8), 0.07));
  return level(x, 0.12);
};

/** A board of beech over hot stones: in with a loaf on it, a jerk, and out again without. */
const shove = (): Samples => {
  const seconds = 0.88 * SHOVE;
  const x = filter(filter(whiteNoise(seconds, 1176), 'band', 1150, 0.7, false), 'high', 380, 0.7, false);
  const next = hiss(1177);
  let rough = 0;
  shape(x, (t) => {
    rough += (next() - rough) * 0.004;
    const u = t / SHOVE;
    const slides =
      Math.sin(Math.PI * clamp01((u - 0.05) / 0.31)) + 0.6 * Math.sin(Math.PI * clamp01((u - 0.57) / 0.28));
    return Math.max(0, slides) * (0.6 + 6 * Math.abs(rough));
  });
  peak(x, 0.55);
  const knock = ring(0.14, [
    { hertz: 312, gain: 0.8, dies: 0.022 },
    { hertz: 705, gain: 0.45, dies: 0.014 },
    { hertz: 1530, gain: 0.2, dies: 0.007 },
  ]);
  add(x, knock, 0.5, at(0.44 * SHOVE));
  add(x, knock, 0.3, at(0.855 * SHOVE));
  return peak(x, 0.6);
};

/** Wet bristles across sheet metal, once: louder in the middle, where the hand is fastest. */
const brush = (): Samples => {
  const seconds = 0.92 * BRUSH.stroke;
  const x = filter(filter(whiteNoise(seconds, 1183), 'band', 2350, 0.8, false), 'high', 700, 0.7, false);
  const next = hiss(1184);
  let rough = 0;
  shape(x, (t) => {
    rough += (next() - rough) * 0.02;
    return Math.sin((Math.PI * t) / seconds) ** 1.4 * (0.55 + 3 * Math.abs(rough));
  });
  return peak(x, 0.5);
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

/** An arm's length of wire, over an edge. */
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

/** What they say is nobody else's business. */
const SHE = [
  'e sona, le dari mo nela? ',
  'mi ta lorane, so. ne dila ma ',
  'ora! no le sami, te ro? ',
] as const;
const HE = ['da moro nal te so. ', 'nem a dero, lo mi ran? '] as const;
const SAY = 3.4;
/** The two voices that all others are made from, hertz. Whoever talks lower than `HE_IS` has his. */
const HIGH = 192;
const LOW = 114;
const HE_IS = 150;
/** Metres from which one hears talk, and beyond which one does not. */
const TALK = { near: 1.5, reach: 40 } as const;
/** Mouth of somebody 1.76 m tall. */
const MOUTH = 1.55;

/** Metres from which one hears what somebody's hands are doing, and their feet. */
const HANDS = 7;
const FEET = 3.2;
/** Beyond that they are not worth the trouble. */
const HEARD = 70;
/** What there is to hear of such work: seconds for each go at it, as long as the hands in the picture take, and how loud. */
const GOES: Partial<Record<Handiwork['does'], readonly [seconds: number, sound: Work, gain: number]>> = {
  twist: [0.8, 'twist', 0.65],
  haul: [1.18, 'haul', 0.7],
  sup: [3.6, 'dip', 0.3],
};
type Work = 'twist' | 'haul' | 'dip';
/** What a boot sounds like on it, where that is not stones. */
const BOOT: Partial<Record<Tread, 'grass' | 'plank'>> = { grass: 'grass', forest: 'grass', steel: 'plank' };

/** What people do with their hands and feet. Beside a running engine nobody hears any of it. */
export default defineAudio({
  id: 'people',
  sounds: {
    ...{ gravel, grass, plank, rung, wheels, twist, haul, dip, shove, brush },
    she0: () => chatter(SHE[0], { pitch: HIGH, pace: 0.95, seed: 1181 }, SAY),
    she1: () => chatter(SHE[1], { pitch: HIGH - 4, pace: 0.9, seed: 1182 }, SAY),
    she2: () => chatter(SHE[2], { pitch: HIGH + 4, pace: 1, seed: 1183 }, SAY),
    he0: () => chatter(HE[0], { pitch: LOW + 2, pace: 0.85, seed: 1184 }, SAY),
    he1: () => chatter(HE[1], { pitch: LOW - 2, pace: 0.85, seed: 1185 }, SAY),
  },
  create(ctx) {
    const { mix, sound, stage } = ctx;
    const cart = mix.spot(5, 90);
    const roll = mix.loop(sound('wheels'), cart.in);
    /** Seconds until they are at it again, and the last rung they stood on. */
    const due = new Map<string, number>();
    const rungs = new Map<string, number>();
    const spot = vec3();

    const hands = (world: World, p: PersonData, dt: number): void => {
      if (p.works?.does === 'shove') {
        const turn = Math.floor(world.time / SHOVE);
        const was = due.get(p.who);
        due.set(p.who, turn);
        if (was === undefined || was === turn || !shoves(world.time)) return;
        mix.shot(sound('shove'), { at: atHand(world, p), near: HANDS, gain: 0.5 });
        return;
      }
      if (p.works?.does === 'brush' && p.works.high > 0) {
        const stroke = strokeAt(world.time);
        // The brush is in the pot before the first of them.
        const turn = Math.floor(world.time / BRUSH.round) * 100 + (stroke ?? -1);
        const was = due.get(p.who);
        due.set(p.who, turn);
        if (was === undefined || was === turn) return;
        const [name, gain] = stroke === undefined ? (['dip', 0.3] as const) : (['brush', 0.34] as const);
        const speed = 0.94 + 0.06 * ((stroke ?? 0) % 2) + 0.08 * Math.random();
        mix.shot(sound(name), { at: atHand(world, p), near: HANDS, gain, speed });
        return;
      }
      const goes = p.works && GOES[p.works.does];
      if (!goes) {
        due.delete(p.who);
        return;
      }
      const [seconds, name, gain] = goes;
      const left = (due.get(p.who) ?? 0) - dt;
      due.set(p.who, left > 0 ? left : seconds * (0.92 + 0.16 * Math.random()));
      if (left > 0) return;
      mix.shot(sound(name), { at: atHand(world, p), near: HANDS, gain, speed: 0.9 + 0.22 * Math.random() });
    };
    /** Until when each of them is heard, and how much has been said. */
    const until = new Map<string, number>();
    let said = 0;
    const talk = (world: World, p: PersonData): void => {
      if ((p.chats ?? 0) <= world.time || (until.get(p.who) ?? 0) > world.time) return;
      const { voice } = world.define(PEOPLE, p.who);
      const k = said++;
      const [name, pitch] =
        voice < HE_IS
          ? [(['he0', 'he1'] as const)[k % 2]!, LOW]
          : [(['she0', 'she1', 'she2'] as const)[k % 3]!, HIGH];
      const buffer = sound(name);
      const speed = (voice / pitch) * (0.96 + 0.08 * Math.random());
      until.set(p.who, world.time + buffer.duration / speed + 0.25);
      const y = (p.y ?? world.use(Ground).height(p.x, p.z)) + MOUTH * (p.size ?? 1);
      mix.shot(buffer, { at: { x: p.x, y, z: p.z }, ...TALK, gain: 0.34, speed });
    };
    const ladder = (p: PersonData): void => {
      if (p.climbs === null) {
        rungs.delete(p.who);
        return;
      }
      const now = Math.round(p.climbs / RUNG);
      const was = rungs.get(p.who);
      rungs.set(p.who, now);
      if (was === undefined || was === now) return;
      mix.shot(sound('rung'), {
        at: { x: p.x, y: p.y ?? 0, z: p.z },
        near: HANDS,
        gain: 0.5 + 0.16 * Math.random(),
        speed: 0.9 + 0.2 * Math.random(),
      });
    };
    const steps = (world: World): void => {
      const ground = world.use(Ground);
      for (const f of stage.footfalls)
        mix.shot(sound(BOOT[ground.tread(f.x, f.z, f.y)] ?? 'gravel'), {
          at: f,
          near: FEET,
          reach: 60,
          gain: Math.min(0.5, 0.2 + 0.1 * f.pace) * (0.75 + 0.5 * Math.random()),
          speed: 0.88 + 0.26 * Math.random(),
        });
    };

    return {
      frame({ dt, world }) {
        if (dt === 0) return;
        steps(world);
        const { ear } = mix;
        let pace = 0;
        let least = HEARD;
        for (const [, p] of world.query(Person)) {
          const away = Math.hypot(p.x - ear.x, p.z - ear.z);
          if (away > HEARD || p.aboard || indoors(world, p)) {
            due.delete(p.who);
            rungs.delete(p.who);
            continue;
          }
          hands(world, p, dt);
          ladder(p);
          if (away < TALK.reach) talk(world, p);
          if (!p.push || away >= least) continue;
          least = away;
          pace = Math.hypot(p.x - p.x0, p.z - p.z0) / TICK;
          Object.assign(spot, atHand(world, p));
          // It goes before them.
          spot.x += 1.1 * Math.sin(p.heading);
          spot.z -= 1.1 * Math.cos(p.heading);
          spot.y -= 1.2;
        }
        cart.place(spot.x, spot.y, spot.z);
        roll.set(0.85 * Math.min(1, pace / 1.2) ** 0.7, 0.72 + 0.26 * Math.min(pace, 1.5), 0.12);
      },
      reset() {
        due.clear();
        rungs.clear();
        until.clear();
        roll.set(0);
      },
    };
  },
});
