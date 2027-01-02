import { clamp, hash2, type Vec3 } from '#kernel/index.ts';

/**
 * A crate of something that breaks piece by piece, such as panes of glass that stand in it on edge. It holds so many of
 * something, `of` which is a message id with `n`.
 */
export interface Brittle {
  readonly holds: number;
  readonly of: string;
  /** What they look like in there, if one sees them: models of assets/places/freight.py, and where each of them stands. */
  readonly pieces?: {
    readonly whole: string;
    readonly broken: string;
    /** In the crate's own axes, each turned about the vertical by so many radians. */
    readonly at: readonly (Readonly<Vec3> & { readonly turn: number })[];
  };
}

/** What it feels of the floor it stands on. `read` of a craft has all of it, see flight/api.ts. */
export interface Floor {
  readonly shake: number;
  readonly bump: number;
  readonly sway: number;
}

/** A machine in good order shakes that much where it shakes most: on the way from hovering to flying, and back. */
const SHUDDER = 0.5;
/** Bumps below so many m/s² are only felt by whoever sits on them. So many more are as bad as that. */
const SOFT = 0.6;
const ROUGH = 6;

/** How much it all trembles: nearly 0 when it stands still, 1 in the shudder, more when that is not all. */
export const trembles = ({ shake, bump, sway }: Floor): number =>
  clamp(shake / SHUDDER + Math.max(0, Math.hypot(bump, sway) - SOFT) / ROUGH, 0, 1.6);

/** So much of it does no harm. It only ticks. */
export const BEARS = 0.3;
/** What a second of trembling takes out of it. Twice as much is four times as bad. */
export const wears = (much: number): number => Math.max(0, much - BEARS) ** 2;
/** And what being put down takes, by how fast the floor was coming down, m/s. */
export const knocks = (speed: number): number => 2.5 * (speed / 1.4) ** 2;

/** No two are alike. Every one of them stands so much, half of them four times that, and a few nearly everything. */
const LEAST = 4.5;
/** How much it takes to break the nth piece in a crate. */
export const lasts = (crate: number, n: number): number => {
  const luck = hash2(crate, n, 261);
  return LEAST + (30 * luck ** 1.4) / (1 - 0.8 * luck);
};

/** As much of a crate as it takes to say which pieces in it are broken. */
interface Full {
  readonly id: number;
  readonly worn?: number;
}
export const broken = (crate: Full, holds: number): boolean[] =>
  Array.from({ length: holds }, (_, n) => lasts(crate.id, n) < (crate.worn ?? 0));
/** What has become of each of them. Whatever is neither whole nor broken has been taken out. */
export const remains = (
  crate: Full & { readonly condition: number },
  holds: number,
): ('whole' | 'broken' | 'gone')[] => {
  let left = Math.round(crate.condition * holds);
  return broken(crate, holds).map((b) => (b ? 'broken' : left-- > 0 ? 'whole' : 'gone'));
};
