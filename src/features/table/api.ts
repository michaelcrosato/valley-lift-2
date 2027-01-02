import { defineState, type Entity, type Quat, type Vec3 } from '#kernel/index.ts';

/** The job: a round table from Hedda's stall to Dagny's camp, on a line. You buy it yourself. */
export const TABLE = 'table';
/** What hangs on the line then, and what it is called in places/slung.glb. */
export const ROUND_TABLE = 'round-table';

/** Where something is to stand, and which way somebody looks who has got it there. */
export interface Post {
  readonly x: number;
  readonly z: number;
  readonly heading: number;
}
/** Somewhere it stands, or will in a moment. `y` is the height of the ground under it, above the sea. */
export interface Stood extends Post {
  readonly y: number;
}
/**
 * What it is at. It stands on its legs, somebody tips it onto its rim, rolls it along, and sets it down again. Slung is from
 * the moment on when it has ropes round it, whether it hangs on a line or not.
 */
export type At = 'none' | 'stands' | 'tips' | 'rolls' | 'sets' | 'slung';
/** What Casper is at. */
export type His = 'waits' | 'brings' | 'ties' | 'hooks' | 'returns';
/**
 * And Dagny, once it has come down in her camp. She takes the ropes off it, and three boards off two crates. They become a
 * bench, and it takes their place. Then she sits down at it, because somebody has to.
 */
export type Hers =
  'waits' | 'unties' | 'clears' | 'shoves' | 'covers' | 'brings' | 'props' | 'tries' | 'done';
/** What her two crates are: under three boards, as before, bare, or a bench. */
export type Crates = 'laid' | 'bare' | 'bench';

export interface TableData {
  at: At;
  /** When that began. */
  since: number;
  stood: Stood | null;
  /** Where it was when somebody took hold of it. */
  from: { readonly p: Vec3; readonly q: Quat } | null;
  /** Who has it in their hands. */
  by: string | null;
  /** How far it has been rolled, radians. */
  rolled: number;
  /** Where its middle was a tick ago, while it rolls. */
  was: { x: number; z: number } | null;
  /** While it is slung. */
  load: Entity | null;
  /** One leg is from another table. How loose that is, 0 to 1, and whether it is still there. */
  loose: number;
  leg: boolean;
  /** Where it went its own way, when, and how fast it was then. */
  fell: { readonly time: number; readonly p: Vec3; readonly q: Quat; readonly v: Vec3 } | null;
  /** Where he takes it: beside your helicopter. */
  to: Post | null;
  /** Whose it is. */
  owner: 'hedda' | 'you' | 'dagny';
  /** Somebody has told you about that leg. */
  told: boolean;
  his: { does: His; since: number };
  hers: { does: Hers; since: number };
  crates: Crates;
  /** How far those have got on their way to be a bench: 1 for each that lies where it should. */
  moved: number;
  /** How many of them never got there, and on what hour of the clock Hedda has found the next one. */
  lost: number;
  next: number;
  /** What is left of those, for as long as anybody could see it go. */
  litter: { readonly load: Entity; readonly leg: boolean }[];
}
export const Table = defineState<TableData>(
  'table',
  () => ({
    at: 'none',
    since: 0,
    stood: null,
    from: null,
    by: null,
    rolled: 0,
    was: null,
    load: null,
    loose: 0,
    leg: true,
    fell: null,
    to: null,
    owner: 'hedda',
    told: false,
    his: { does: 'waits', since: 0 },
    hers: { does: 'waits', since: 0 },
    crates: 'laid',
    moved: 0,
    lost: 0,
    next: 0,
    litter: [],
  }),
  { version: 1 },
);

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has set it on its legs. */
    'table:stands': { who: string; x: number; y: number; z: number };
    /** The leg that was never its own has gone, up there. */
    'table:leg': { x: number; y: number; z: number };
    /** It came down where nobody wants it, or in pieces. */
    'table:lost': { broken: boolean };
    /** It has come down in her camp, on so many legs, and off your hook. */
    'table:given': { legs: 3 | 4 };
    /** It is where Dagny wants it. */
    'table:laid': { legs: 3 | 4 };
  }
}
