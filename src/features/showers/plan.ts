import { hashString, Rng } from '#kernel/index.ts';
import { UP } from '#features/weather/api.ts';
import type { Shower } from './shower.ts';

/** A spot so many metres up the valley from the bridge, and so many to the right of it. */
export const spotIn = (up: number, right: number): { x: number; z: number } => ({
  x: Math.sin(UP) * up + Math.cos(UP) * right,
  z: -Math.cos(UP) * up + Math.sin(UP) * right,
});

/** A shower that begins at such a spot and goes that way, at so many metres a second of play. */
const passing = (
  from: number,
  lasts: number,
  [up, right]: readonly [number, number],
  { speed, turn = 0, wide, hard }: { speed: number; turn?: number; wide: number; hard: number },
): Shower => ({
  from,
  lasts,
  ...spotIn(up, right),
  vx: Math.sin(UP + turn) * speed,
  vz: -Math.cos(UP + turn) * speed,
  wide,
  hard,
});

/**
 * The first day is written down, because it is the first of everything. The morning stays dry. Around noon one comes up the
 * valley and over the camp to the gorge. In the afternoon one passes Sorrel. The last one stands up the valley when the sun
 * is low, for whoever looks out of the tent then.
 */
const FIRST: readonly Shower[] = [
  passing(10.9, 2.4, [-2750, 420], { speed: 7.6, turn: -0.08, wide: 1050, hard: 0.95 }),
  passing(14, 2.1, [-500, -520], { speed: 7, turn: 0.1, wide: 900, hard: 0.8 }),
  passing(16.2, 1.8, [-250, 150], { speed: 6.2, turn: -0.12, wide: 960, hard: 0.7 }),
];

/** Days without a drop, and nights with a shower, in a hundred. */
const DRY = 0.4;
const WET_NIGHT = 0.15;

const days = new Map<string, readonly Shower[]>();
/** The showers of a day. The same ones every time for the same game, so nobody has to remember them. */
export const showersOn = (day: number, seed: number): readonly Shower[] => {
  if (day <= 1) return day === 1 ? FIRST : [];
  const key = `${day} ${seed}`;
  let list = days.get(key);
  if (!list) {
    const r = new Rng(hashString(`showers of day ${day}`, seed));
    const midnight = (day - 1) * 24;
    const one = (from: number): Shower =>
      passing(midnight + from, r.range(1.6, 2.6), [r.range(-3000, -300), r.range(-900, 900)], {
        speed: r.range(6, 8.5),
        turn: r.range(-0.3, 0.3),
        wide: r.range(700, 1200),
        hard: r.range(0.45, 1),
      });
    const made: Shower[] = [];
    if (!r.chance(DRY)) for (let h = r.range(9.5, 13); h < 17.5; h += r.range(1.4, 3.6)) made.push(one(h));
    if (r.chance(WET_NIGHT)) made.push(one(r.range(20, 26)));
    if (days.size > 60) days.clear();
    days.set(key, (list = made));
  }
  return list;
};
