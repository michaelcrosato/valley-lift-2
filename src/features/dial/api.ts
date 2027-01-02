import { clamp01, defineRegistry, defineState, hashString, smoothstep, type World } from '#kernel/index.ts';
import { HOUR, hourOf, hoursAt, rushing } from '#features/clock/api.ts';
import { idle, workedBefore } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { Person } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { Radio, type Params } from '#features/radio/api.ts';

/** What a station sends while nobody talks. */
export type Fill = 'notes' | 'stove' | 'ticks' | 'band' | 'bell' | 'hum';

/** Somebody who sends on the medium waves, whether or not anybody listens. */
export interface Station {
  /** Where on the dial. Keep them a hundred apart. */
  readonly kilohertz: number;
  /** How well the mast at the camp gets it by the hour of the day, 0 to 1. At 0 it is not on the air. */
  readonly reach: (hour: number) => number;
  /** How much of it comes and goes, 0 to 1. What has come a long way does. */
  readonly fades: number;
  readonly fill: Fill;
}
export const STATIONS = defineRegistry<Station>('dial.stations');

/** One line of a programme. The words are text under `line`. */
export interface Line {
  /** One of the VOICES. */
  readonly who: string;
  readonly line: string;
  readonly params?: Params;
}
/** Which of its broadcasts it is: on which day, at which hour of it, and which part, counted from 1. */
export interface Broadcast {
  readonly day: number;
  readonly at: number;
  readonly part: number;
}
/** Something that is sent at the same hour every day, for as long as it lasts. */
export interface Programme {
  readonly station: string;
  /** Hours of the day at which it begins. The later ones are the same once more. */
  readonly at: readonly number[];
  /** In hours. Its lines have to fit, and nobody waits for the slow ones. */
  readonly lasts: number;
  /**
   * How many parts it has, if it is told in parts. The next one comes on the evening after you have heard this one, so
   * nobody misses any. After the last one comes the first again, or, with `stays`, the last for good.
   */
  readonly parts?: number;
  readonly stays?: true;
  readonly lines: (world: World, on: Broadcast) => readonly Line[];
}
export const PROGRAMMES = defineRegistry<Programme>('dial.programmes');

/** Who talks: notes and speed of the voice, 1 is ordinary. */
export const VOICES: Readonly<Record<string, { readonly pitch: number; readonly pace: number }>> = {
  // Reads everything in Campion but the stories.
  aurel: { pitch: 0.74, pace: 0.98 },
  lisbet: { pitch: 1.2, pace: 0.94 },
  farmer: { pitch: 0.64, pace: 1.02 },
  marta: { pitch: 1.1, pace: 0.92 },
  keeper: { pitch: 0.56, pace: 0.86 },
  host: { pitch: 0.84, pace: 1 },
  bram: { pitch: 0.68, pace: 0.9 },
  ilse: { pitch: 1.02, pace: 0.96 },
  perpetua: { pitch: 1.34, pace: 1.06 },
};

/** What is being sent now. It was decided when it began. */
export interface Sent {
  readonly programme: string;
  /** Hours, counted like `hoursAt`. */
  readonly begun: number;
  readonly day: number;
  readonly part: number;
  readonly lines: readonly Line[];
}
export interface DialData {
  on: boolean;
  /** Where the needle is, kilohertz. */
  at: number;
  /** Stations with a pencil mark on the glass, in the order in which they were found. */
  found: string[];
  /** By programme: how many parts you have heard, and on which day the last. A first one again counts on. */
  heard: Record<string, { readonly parts: number; readonly day: number }>;
  /** News about your own work that you have been told, by the lines. */
  news: string[];
  /** The station the needle is on, for how many seconds, and what it is sending. */
  station: string | null;
  stood: number;
  sent: Sent | null;
  /** Seconds of that which you have understood. */
  understood: number;
}
export const FROM = 530;
export const TO = 1600;
export const Dial = defineState<DialData>('dial', () => ({
  ...{ on: false, at: 1010, found: [], heard: {}, news: [] },
  ...{ station: null, stood: 0, sent: null, understood: 0 },
}));

/** Beside Dagny's second receiver, with the engine off and nothing to do. */
export const mayListen = (world: World): boolean => {
  const at = playerAt(world);
  if (at?.place !== HOME || rushing(world)) return false;
  const { engine, wrecked, read } = at.craft;
  return (
    !wrecked &&
    read.landed &&
    (engine === 'off' || engine === 'stopping') &&
    idle(world) &&
    workedBefore(world) &&
    world.state(Radio).question === null &&
    ![...world.query(Person)].some(([, p]) => p.aboard?.craft === at.entity)
  );
};

/** Kilohertz beside a station at which there is hardly anything left of it. */
export const WIDE = 9;
/** How much of a station gets through when the needle is so far beside it, 0 to 1. */
export const through = (off: number): number => 1 - smoothstep(1.2, WIDE, Math.abs(off));

/** How strong a station is at the mast now, 0 to 1, whatever the needle does. */
export const strengthOf = (world: World, id: string): number => {
  const s = world.define(STATIONS, id);
  const reach = s.reach(hourOf(world));
  if (reach <= 0) return 0;
  const t = world.time + (hashString(id) % 1000);
  const wave = 0.5 + 0.3 * Math.sin(t * 0.37) + 0.2 * Math.sin(t * 0.13 + 1);
  return clamp01(reach * (1 - s.fades * wave));
};

/** The station nearest to the needle that is on the air. */
export interface Tuned {
  readonly id: string;
  /** Kilohertz from it to the needle. */
  readonly off: number;
  /** How much of it one understands, 0 to 1. */
  readonly clear: number;
}
export const tuned = (world: World): Tuned | undefined => {
  const { at } = world.state(Dial);
  let best: Tuned | undefined;
  for (const [id, { kilohertz, reach }] of world.content(STATIONS)) {
    const off = at - kilohertz;
    if (Math.abs(off) > 2 * WIDE || reach(hourOf(world)) <= 0) continue;
    if (best && Math.abs(best.off) <= Math.abs(off)) continue;
    best = { id, off, clear: through(off) * strengthOf(world, id) };
  }
  return best;
};

/** Which part of a programme comes on this day, counted from 1. */
export const partOn = (world: World, id: string, day: number): number => {
  const { parts = 1, stays } = world.define(PROGRAMMES, id);
  const h = world.state(Dial).heard[id];
  // What is sent once more on the same evening is the same.
  const next = h ? (h.day === day ? h.parts - 1 : h.parts) : 0;
  return (stays ? Math.min(next, parts - 1) : next % parts) + 1;
};

/** A programme that is on the air at a station: which, and since when, counted like `hoursAt`. */
export interface OnAir {
  readonly id: string;
  readonly begun: number;
}
export const onAt = (world: World, station: string, ahead = 0): OnAir | undefined => {
  const now = hoursAt(world);
  const midnight = Math.floor(now / 24) * 24;
  for (const [id, p] of world.content(PROGRAMMES))
    if (p.station === station)
      for (const at of p.at) {
        const begun = midnight + at;
        if (now >= begun - ahead && now < begun + p.lasts) return { id, begun };
      }
  return undefined;
};

/** What a station sends next, and at which hour of the day. */
export const nextOn = (
  world: World,
  station: string,
): { readonly id: string; readonly at: number } | undefined => {
  const now = hourOf(world);
  let best: { id: string; at: number; wait: number } | undefined;
  for (const [id, p] of world.content(PROGRAMMES))
    if (p.station === station)
      for (const at of p.at) {
        const wait = (at - now + 24) % 24;
        if (!best || wait < best.wait) best = { id, at, wait };
      }
  return best && { id: best.id, at: best.at };
};

/** Somebody has something to say now, or is about to. */
export const worthIt = (world: World): boolean =>
  [...world.content(STATIONS)].some(
    ([id, s]) => s.reach(hourOf(world)) > 0.3 && onAt(world, id, 0.25) !== undefined,
  );

/** Seconds of play since a programme began. */
export const goneOf = (world: World, sent: Sent): number => (hoursAt(world) - sent.begun) * HOUR;

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** You have found a station for the first time. `count` is how many that makes. */
    'dial:found': { station: string; count: number };
    /** You have listened to most of a programme, and it is over, or you have had enough. `part` counts from 1. */
    'dial:heard': { programme: string; part: number };
  }
  interface GameCommands {
    'dial:open': Record<string, never>;
    'dial:close': Record<string, never>;
    /** Turns the knob until the needle is at so many kilohertz. */
    'dial:tune': { to: number };
  }
}
