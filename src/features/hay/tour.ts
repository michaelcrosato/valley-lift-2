import type { Point } from '#features/people/api.ts';

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * The order in which somebody goes round a few spots. It begins at the first of the list, ends at the last, and does not
 * cross its own way.
 */
export const tour = <T extends Point>(spots: readonly T[]): T[] => {
  if (spots.length < 4) return [...spots];
  const left = spots.slice(1, -1);
  const way: T[] = [spots[0]!];
  while (left.length > 0) {
    const here = way.at(-1)!;
    const next = left.reduce((best, q, i) => (far(here, q) < far(here, left[best]!) ? i : best), 0);
    way.push(...left.splice(next, 1));
  }
  way.push(spots.at(-1)!);
  // Whatever crosses itself gets shorter when the piece in between is walked the other way round.
  for (let better = true; better;) {
    better = false;
    for (let i = 1; i < way.length - 2; i++)
      for (let j = i + 1; j < way.length - 1; j++) {
        const [a, b, c, d] = [way[i - 1]!, way[i]!, way[j]!, way[j + 1]!];
        if (far(a, c) + far(b, d) > far(a, b) + far(c, d) - 1e-6) continue;
        way.splice(i, j - i + 1, ...way.slice(i, j + 1).reverse());
        better = true;
      }
  }
  return way;
};

/** Deals a list out in pieces that hang together, as large as these shares say. */
export const deal = <T>(list: readonly T[], shares: readonly number[]): T[][] => {
  const all = shares.reduce((n, s) => n + s, 0);
  let sum = 0;
  let from = 0;
  return shares.map((s) => {
    sum += s;
    const to = Math.round((list.length * sum) / all);
    const piece = list.slice(from, to);
    from = to;
    return piece;
  });
};

/** The same for so many people, so that all of them need about as long. `takes` says how long each piece takes them. */
export const balance = <T>(
  list: readonly T[],
  count: number,
  takes: (piece: readonly T[], who: number) => number,
): T[][] => {
  let shares = new Array<number>(count).fill(1);
  let best = deal(list, shares);
  let least = Infinity;
  for (let i = 0; i < 24; i++) {
    const pieces = deal(list, shares);
    const times = pieces.map(takes);
    const longest = Math.max(...times);
    if (longest < least) [best, least] = [pieces, longest];
    const mean = times.reduce((n, t) => n + t, 0) / count;
    shares = shares.map((s, k) => s * Math.sqrt((mean + 1) / (times[k]! + 1)));
  }
  return best;
};
