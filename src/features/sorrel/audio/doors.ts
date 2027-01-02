import type { World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { burst, hiss, mix as add, peak, RATE, ring, samples, shape, type Samples } from '#audio/dsp.ts';
import type { Mixer } from '#audio/mixer.ts';
import { Ground } from '#features/ground/api.ts';
import { passing } from '#features/people/api.ts';
import type { Place, Spot } from '#features/places/api.ts';

const at = (seconds: number): number => Math.round(seconds * RATE);

/** An iron latch, lifted or falling home. */
const latch = (seed: number): Samples => {
  const x = ring(0.09, [
    { hertz: 1320, gain: 0.5, dies: 0.012 },
    { hertz: 2470, gain: 0.45, dies: 0.009 },
    { hertz: 4130, gain: 0.25, dies: 0.006 },
  ]);
  return add(x, burst(0.03, seed, { from: 900, to: 8000, dies: 0.0025 }), 0.5);
};

/** The latch goes up, and hinges that nobody has oiled for four years let go a little at a time. */
export const opens = (): Samples => {
  const x = samples(0.95);
  add(x, latch(1201), 0.7);
  add(x, latch(1202), 0.35, at(0.055));
  const next = hiss(1203);
  const slip = ring(0.03, [
    { hertz: 540, gain: 0.6, dies: 0.006 },
    { hertz: 1190, gain: 0.4, dies: 0.004 },
    { hertz: 2060, gain: 0.2, dies: 0.0025 },
  ]);
  const creak = samples(0.95);
  // They slip more often the faster the door goes, and it is fastest at first.
  for (let t = 0.12; t < 0.86; t += (1 + 0.16 * next()) / (150 - 95 * ((t - 0.12) / 0.74)))
    add(creak, slip, 0.7 + 0.3 * next(), at(t));
  shape(creak, (t) => Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.12) / 0.74))) ** 1.4);
  return peak(add(x, peak(creak, 0.34)), 0.6);
};

/** Thick boards against a frame, the air of the room behind them, and the latch. */
export const shuts = (): Samples => {
  const x = samples(0.5);
  add(
    x,
    ring(0.4, [
      { hertz: 63, gain: 0.8, dies: 0.06 },
      { hertz: 128, gain: 0.7, dies: 0.04 },
      { hertz: 251, gain: 0.4, dies: 0.024 },
      { hertz: 467, gain: 0.2, dies: 0.013 },
    ]),
    0.9,
  );
  add(x, burst(0.2, 1204, { from: 70, to: 850, dies: 0.02 }), 0.8);
  peak(x, 0.8);
  add(x, latch(1205), 0.4, at(0.012));
  return peak(x, 0.8);
};

/** Metres from which one hears a door, and beyond which nobody listens for it. */
const NEAR = 6;
const HEARD = 90;
/** Seconds between two looks at them. */
const LOOK = 0.1;
/** Seconds after somebody is through before it is back in its frame, as `view/doors.ts` swings it. */
const SWINGS = 1.05;

/** The front doors of a place, heard as people go in and out. */
export class DoorSounds {
  readonly #place: Place;
  readonly #goes: typeof passing;
  readonly #doors: readonly { readonly spot: Spot; readonly x: number; readonly z: number }[];
  /** Which stand open, and how long the others need until they are shut. */
  readonly #open = new Map<Spot, boolean>();
  readonly #closing = new Map<Spot, number>();
  #wait = 0;

  /** `goes` says whether somebody is on their way through one of them. */
  constructor(place: Place, goes = passing) {
    this.#place = place;
    this.#goes = goes;
    // Rooms further inside are behind somebody else's door.
    this.#doors = Object.values(place.spots ?? {}).flatMap((spot) =>
      spot.door && !spot.door.via ? [{ spot, ...fromSite(place, spot.door.x, spot.door.z) }] : [],
    );
  }

  frame(world: World, dt: number, mix: Mixer, sound: (name: 'opens' | 'shuts') => AudioBuffer): void {
    for (const d of this.#doors) {
      const left = this.#closing.get(d.spot);
      if (left === undefined) continue;
      if (left > dt) this.#closing.set(d.spot, left - dt);
      else {
        this.#closing.delete(d.spot);
        this.#play(world, d, mix, sound('shuts'), 0.75);
      }
    }
    if ((this.#wait -= dt) > 0) return;
    this.#wait = LOOK;
    for (const d of this.#doors) {
      if (Math.hypot(d.x - mix.ear.x, d.z - mix.ear.z) > HEARD) {
        this.#open.delete(d.spot);
        this.#closing.delete(d.spot);
        continue;
      }
      const now = this.#goes(world, this.#place, d.spot);
      const was = this.#open.get(d.spot);
      this.#open.set(d.spot, now);
      if (was === undefined || was === now) continue;
      if (!now) this.#closing.set(d.spot, SWINGS);
      // Somebody else has caught it before it fell shut.
      else if (!this.#closing.delete(d.spot)) this.#play(world, d, mix, sound('opens'), 0.55);
    }
  }

  reset(): void {
    this.#open.clear();
    this.#closing.clear();
  }

  #play(world: World, d: { x: number; z: number }, mix: Mixer, sound: AudioBuffer, gain: number): void {
    mix.shot(sound, {
      at: { x: d.x, y: world.use(Ground).height(d.x, d.z) + 1.5, z: d.z },
      near: NEAR,
      reach: HEARD,
      gain: gain * (0.8 + 0.35 * Math.random()),
      speed: 0.92 + 0.16 * Math.random(),
      echo: 0.12,
    });
  }
}
