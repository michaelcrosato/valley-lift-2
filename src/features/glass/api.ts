import { defineState, type World } from '#kernel/index.ts';
import { finished, Jobs } from '#features/jobs/api.ts';

/** Where the windows are that get it. */
export const TOWN = 'sorrel';
/** What a crate of it is called, and how many panes stand in one. */
export const GLASS = 'glass';
export const HOLDS = 6;
/** Crates in one delivery. */
export const CRATES = 4;
/** The three deliveries, by their names among the HAULS. After them there is none left. */
export const LOADS: readonly string[] = ['glass.first', 'glass.second', 'glass.last'];

/** One of them carries the panes and presses them in. The other takes the boards off and puts the putty round the glass. */
export const CARRIER = 'casper';
export const HELPER = 'yara';

/** What somebody is at: a pane comes out of its crate, is brought, and is set into its frame. Or there is nothing to do yet. */
export type Does = 'takes' | 'lifts' | 'brings' | 'sets' | 'seals' | 'pulls' | 'waits';
export interface Task {
  readonly does: Does;
  /** Which window, counted as in `BOARDED` in sorrel/api.ts. */
  readonly window: number;
  /** When they began with it there, or null while they are on their way. */
  since: number | null;
}

export interface GlassData {
  /**
   * The windows get it one after the other, in the order of `BOARDED`: how many of them have lost their boards, how many
   * have glass in them, and how many of those have putty round it.
   */
  off: number;
  glass: number;
  sealed: number;
  /** When the last pane went in, in hours like `hoursAt`. */
  last: number | null;
  /** The delivery on its way, or the one before, and how many of its panes have got there whole. */
  load: string | null;
  came: number;
  /** For so many seconds in a row what is in the cabin has rattled more than it stands for long. */
  shakes: number;
  /** Since when Tilda stands at the first of these windows, seconds, and whether she has ever seen you from there. */
  desk: number | null;
  looked: boolean;
  /** When the first pane went in, while somebody waits for her to look out through it. */
  look: number | null;
  hands: Record<string, Task>;
}
export const Glass = defineState<GlassData>('glass', () => ({
  ...{ off: 0, glass: 0, sealed: 0 },
  last: null,
  ...{ load: null, came: 0, shakes: 0 },
  ...{ desk: null, looked: false, look: null },
  hands: {},
}));

/** How many crates still stand among the nettles at the camp. */
export const stacked = (world: World): number => {
  const { coming, offer, active, aside } = world.state(Jobs);
  const about = [coming, offer, active, aside].map((j) => j?.about);
  return CRATES * LOADS.filter((load) => !about.includes(load) && !finished(load)(world)).length;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** The boards of a window are off, there is glass in one, and that has putty round it. */
    'glass:bare': { window: number; who: string };
    'glass:in': { window: number; who: string; count: number };
    'glass:sealed': { window: number; who: string };
    /** Tilda sees you through a window for the first time. */
    'glass:looks': Record<string, never>;
    /** All that has come is in the windows. */
    'glass:all': { count: number; came: number };
  }
}
