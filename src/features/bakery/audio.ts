import type { World } from '#kernel/index.ts';
import { siteSpot } from '#world/site.ts';
import { burst, hiss, mix as add, peak, RATE, ring, samples, type Samples } from '#audio/dsp.ts';
import { defineAudio } from '#audio/feature.ts';
import { crackle } from '#audio/fire.ts';
import { chatter } from '#audio/voice.ts';
import { Ground } from '#features/ground/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Bakery, burns } from './api.ts';
import { baking, SELLER, TOWN } from './town.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** Boards on iron hinges that nobody oils: they creak, and knock against what stops them. */
const shutter = (): Samples => {
  const x = samples(0.95);
  const next = hiss(1178);
  for (let t = 0.02; t < 0.62; t += 0.006 + 0.007 * Math.abs(next()) + 0.012 * t)
    add(
      x,
      ring(0.03, [
        { hertz: 560 + 420 * t, gain: 0.6, dies: 0.005 },
        { hertz: 1310 + 900 * t, gain: 0.35, dies: 0.003 },
      ]),
      (0.12 + 0.16 * Math.abs(next())) * Math.sin((Math.PI * t) / 0.64),
      at(t),
    );
  const board = ring(0.25, [
    { hertz: 148, gain: 0.9, dies: 0.04 },
    { hertz: 266, gain: 0.6, dies: 0.03 },
    { hertz: 590, gain: 0.3, dies: 0.014 },
  ]);
  add(x, board, 0.85, at(0.66));
  add(x, burst(0.03, 1179, { from: 150, to: 2600, dies: 0.005 }), 0.35, at(0.66));
  add(x, board, 0.22, at(0.8));
  return peak(x, 0.7);
};

/** The small bell that says there is bread. She shakes it the way one calls children in. */
const bell = (): Samples => {
  const x = samples(2.4);
  const stroke = ring(1.3, [
    { hertz: 2093, gain: 0.8, dies: 0.3 },
    { hertz: 2114, gain: 0.35, dies: 0.26 },
    { hertz: 4830, gain: 0.32, dies: 0.12 },
    { hertz: 7920, gain: 0.12, dies: 0.05 },
  ]);
  const next = hiss(1180);
  for (let k = 0; k < 7; k++) add(x, stroke, (k % 2 ? 0.55 : 0.9) + 0.12 * next(), at(0.02 + 0.155 * k));
  return peak(x, 0.7);
};

/** What they say is nobody else's business. */
const SHE = [
  'e sona, le dari mo nela? ',
  'mi ta lorane, so. ne dila ma ',
  'ora! no le sami, te ro? ',
] as const;
const HE = ['da moro nal te so. ', 'nem a dero, lo mi ran? '] as const;
const SAY = 3.4;
/** How much faster or slower than she does somebody sounds. Those who are not here have a voice like his. */
const VOICES: Readonly<Record<string, number>> = { [SELLER]: 1, tilda: 1.42, yara: 1.1, ylva: 1.16 };

/** Seconds from the counter being down to the bell. */
const RINGS = 1.3;
/** How far away one hears talk, metres. */
const HEARD = 40;

const works = (world: World): { readonly high: boolean; readonly low: boolean } => {
  const s = world.state(Bakery);
  return { high: baking(s) || s.open, low: s.open };
};

/** Oleg's hatch: a fire, shutters, a bell, and whoever has something to say about it. */
export default defineAudio({
  id: 'bakery',
  sounds: {
    fire: () => crackle(7, 1175),
    shutter,
    bell,
    she0: () => chatter(SHE[0], { pitch: 192, pace: 0.95, seed: 1181 }, SAY),
    she1: () => chatter(SHE[1], { pitch: 188, pace: 0.9, seed: 1182 }, SAY),
    she2: () => chatter(SHE[2], { pitch: 196, pace: 1, seed: 1183 }, SAY),
    he0: () => chatter(HE[0], { pitch: 116, pace: 0.85, seed: 1184 }, SAY),
    he1: () => chatter(HE[1], { pitch: 112, pace: 0.85, seed: 1185 }, SAY),
  },
  create({ mix, sound, sim }) {
    const { world } = sim;
    const place = world.define(PLACES, TOWN);
    const base = world.use(Ground).height(place.x, place.z);
    // In the hatch, and at the mouth of the oven behind it.
    const hatch = siteSpot(place, base + 1.6, 16.2, 22.1);
    const mouth = siteSpot(place, base + 1.2, 17.9, 24.3);
    const spot = mix.spot(1.8, 45);
    spot.place(mouth.x, mouth.y, mouth.z);
    const fire = mix.loop(sound('fire'), spot.in);
    let was: { high: boolean; low: boolean } | undefined;
    const until = new Map<string, number>();
    let said = 0;
    const talk = (world: World, who: string): void => {
      const p = findPerson(world, who);
      if (!p || (p.chats ?? 0) <= world.time || (until.get(who) ?? 0) > world.time) return;
      if (Math.hypot(p.x - mix.ear.x, p.z - mix.ear.z) > HEARD) return;
      const voice = VOICES[who];
      const k = said++;
      const buffer = sound(
        voice ? (['she0', 'she1', 'she2'] as const)[k % 3]! : (['he0', 'he1'] as const)[k % 2]!,
      );
      const speed = (voice ?? 1) * (0.96 + 0.08 * Math.random());
      until.set(who, world.time + buffer.duration / speed + 0.25);
      const y = (p.y ?? world.use(Ground).height(p.x, p.z)) + 1.55 * (p.size ?? 1);
      mix.shot(buffer, { at: { x: p.x, y, z: p.z }, near: 1.5, reach: HEARD, gain: 0.34, speed });
    };
    return {
      event(e) {
        // Hours went by at once: whatever moved in them has long been still.
        if (e.type === 'clock:passed') was = undefined;
      },
      frame({ dt, world }) {
        if (dt === 0) return;
        const s = world.state(Bakery);
        const now = works(world);
        fire.set((now.high ? 0.75 : 0.12) * burns(world), 1, 0.6);
        if (was) {
          const moves = (gain: number, after = 0): void => {
            mix.shot(sound('shutter'), {
              at: hatch,
              near: 2.2,
              reach: 140,
              gain,
              after,
              speed: 0.92 + 0.16 * Math.random(),
            });
          };
          if (was.high !== now.high) moves(0.6);
          if (was.low !== now.low) moves(0.5, was.high === now.high ? 0 : 0.5);
          if (now.low && !was.low)
            mix.shot(sound('bell'), { at: hatch, near: 3.5, reach: 420, gain: 0.4, after: RINGS });
        }
        was = now;
        talk(world, SELLER);
        const first = s.line[0];
        if (first !== undefined) talk(world, first);
      },
      reset() {
        was = undefined;
        until.clear();
        fire.set(0);
      },
    };
  },
});
