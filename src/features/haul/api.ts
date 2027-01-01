import { defineRegistry, type World } from '#kernel/index.ts';
import type { Crate } from '#features/cargo/api.ts';
import type { Line, Objective, SlipLine } from '#features/jobs/api.ts';
import type { Lodging } from '#features/people/api.ts';

/** Somebody who comes along. What they hold in their arms has to arrive whole, like the crates. */
export interface Rider {
  /** One of the PEOPLE. They have to be somewhere near where the job begins. */
  readonly who: string;
  /** Where they live once you have brought them there. */
  readonly lives: Lodging;
  /** Message id of what the paper says about them. Without it, the paper gives their name. */
  readonly note?: string;
}

/**
 * Things and people to take from one place to another. An entry `flour` needs the lines `flour.title` and `flour.brief`:
 *
 *   HAULS.entry('flour', { client: 'sorrel', to: 'sorrel', crates: [...], pay: 360, bonus: 60, when: onNet('sorrel') })
 */
export interface Haul {
  /** Whoever pays, and remembers it: a faction or a place. */
  readonly client: string;
  /** Message id of the name on the paper, when somebody asks for them. */
  readonly asks?: string;
  /** Your own camp, if it does not say. */
  readonly from?: string;
  /** A place, or one of the LANDINGS. There somebody has to take the crates out by hand: `takeOut` in cargo/api.ts. */
  readonly to: string;
  readonly crates?: readonly Pick<Crate, 'kind' | 'look' | 'mass' | 'fragile'>[];
  readonly riders?: readonly Rider[];
  /** Landmarks on the way round, for a pilot who does not know the way. */
  readonly via?: readonly string[];
  /** 0 if they have nothing to pay with. What the slip says then is up to `extras`. */
  readonly pay: number;
  /** On top, if nothing breaks. */
  readonly bonus: number;
  /**
   * They pay so much for each piece that arrives, instead of that: what of a kind of crate that is OPEN or BRITTLE is still in
   * there. All its crates have to be of that kind. `text` is what the slip says, with `n`.
   */
  readonly pieces?: { readonly of: string; readonly each: number; readonly text: string };
  /** Message id: what to look out for. */
  readonly risk?: string;
  /** Message id for the pay on the slip, and more lines under it. */
  readonly fee?: string;
  readonly extras?: readonly SlipLine[] | ((world: World) => readonly SlipLine[]);
  /** What the paper says about the extras before they are earned. */
  readonly terms?: Line;
  /**
   * Words of its own for what to do next, by the stage it is at, and where, if that is not the way there. Without them it says
   * what every haul says.
   */
  readonly goal?: (world: World, stage: string) => Objective | undefined;
  /** They start loading as soon as you have heard about it, before you have said yes. */
  readonly early?: true;
  /** Offered only once. */
  readonly once?: true;
  /**
   * It cannot wait: as soon as it can be done, it goes before everything else. If it can wait a little, until which hour of the
   * day, and then it only goes before what can wait longer.
   */
  readonly urgent?: true | number;
  /** Offered only while this holds, and taken back when it does not any more. */
  readonly when?: (world: World) => boolean;
  /**
   * When everything has been handed over, it is not over before this holds too: somebody has to come out and see what you
   * brought.
   */
  readonly ends?: (world: World) => boolean;
}
export const HAULS = defineRegistry<Haul>('hauls');

/** What it is worth to people when something comes in the dark, as a share of the pay. */
export const NIGHT = 0.2;
