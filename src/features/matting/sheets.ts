import { clamp01, type Rng } from '#kernel/index.ts';
import data from './sheets.json' with { type: 'json' };

/** A steel sheet where it was laid: from its left end to its right one, from front to back, and how high its top is. */
export interface Sheet {
  readonly x: readonly number[];
  readonly z: readonly number[];
  readonly y: number;
}
export const SHEETS: readonly Sheet[] = data.sheets;

/** A sheet with one end torn off its pegs. The other end holds it. */
export interface Loose {
  /** Which of SHEETS. */
  readonly sheet: number;
  /** The end that stands up: 1 is the right one, -1 the left. */
  readonly end: 1 | -1;
  /** Metres that end is off the earth, less with every blow of a hammer. */
  high: number;
  /** How far it is out of its row, metres along it and radians. */
  readonly slip: number;
  readonly turn: number;
}

/** The part of its length that still lies flat, from the end that holds. */
const FLAT = 0.35;
/** How often the loose end of one beats on the earth under a rotor, times a second. */
export const BEATS = 6.5;
/** Where along it the hammer comes down. */
export const STRUCK = 0.8;

/** A sheet that has bent keeps its bend: how high it is so far along it, as a share of its loose end. */
export const rise = (s: number): number => clamp01((s - FLAT) / (1 - FLAT)) ** 1.6;

/**
 * A spot on it in the pad's own axes: `s` along it, from the end that holds to the loose one, and `across`, metres from
 * its middle. It is as high as `high` makes it.
 */
export const spotOn = (
  l: Pick<Loose, 'sheet' | 'end' | 'slip' | 'turn'>,
  s: number,
  across: number,
  high: number,
): { x: number; y: number; z: number } => {
  const { x, z, y } = SHEETS[l.sheet]!;
  const [from, to] = l.end > 0 ? [x[0]!, x[1]!] : [x[1]!, x[0]!];
  const [c, k] = [Math.cos(l.turn), Math.sin(l.turn)];
  const along = (to - from) * s + l.end * l.slip;
  return {
    x: from + along * c - across * k,
    // Out of its row it lies on the edge of its neighbours.
    y: y + 0.006 + high * rise(s),
    z: (z[0]! + z[1]!) / 2 + along * k + across * c,
  };
};

/** Straight down, m/s, from which a landing tears at the pegs, and how much more it takes for each further sheet. */
export const TEARS = 2.2;
const MORE = 0.9;
/** Sliding along at this speed, the skids catch on an edge. */
export const CATCHES = 4.5;
/** Nobody has more pegs than that to lose. */
const MOST = 5;
export const ALL = 8;

/** How many sheets a landing tears loose. A soft one none, ever. */
export const torn = (speed: number, drift: number): number =>
  Math.min(MOST, (speed < TEARS ? 0 : 1 + Math.floor((speed - TEARS) / MORE)) + (drift < CATCHES ? 0 : 1));

/** Which sheets come loose under something that hits the pad here, in its own axes, that hard. */
export const tear = (
  at: { readonly x: number; readonly z: number },
  hit: { readonly speed: number; readonly drift: number },
  already: readonly Loose[],
  rng: Rng,
): Loose[] => {
  const many = Math.min(torn(hit.speed, hit.drift), ALL - already.length);
  if (many <= 0) return [];
  const gone = new Set(already.map((l) => l.sheet));
  return SHEETS.map((s, sheet) => {
    const [x, z] = [(s.x[0]! + s.x[1]!) / 2 - at.x, (s.z[0]! + s.z[1]!) / 2 - at.z];
    // Not always the next ones. Some hold better than others.
    return { sheet, x, off: Math.hypot(x, z) + 1.6 * rng.next() };
  })
    .filter(({ sheet }) => !gone.has(sheet))
    .sort((a, b) => a.off - b.off)
    .slice(0, many)
    .map(({ sheet, x }) => ({
      sheet,
      // The skids hold down the end that is near them, and the other one jumps up.
      end: x >= 0 ? 1 : -1,
      high: Math.min(0.38, 0.12 + 0.05 * Math.max(0, hit.speed - TEARS) + 0.12 * rng.next()),
      slip: 0.03 + 0.12 * rng.next(),
      turn: 0.07 * (2 * rng.next() - 1),
    }));
};
