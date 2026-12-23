import { defineRegistry, type World } from '#kernel/index.ts';
import type { Crate } from '#features/cargo/api.ts';
import type { SlipLine } from '#features/jobs/api.ts';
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
  readonly to: string;
  readonly crates?: readonly Pick<Crate, 'kind' | 'mass' | 'fragile'>[];
  readonly riders?: readonly Rider[];
  /** Landmarks on the way round, for a pilot who does not know the way. */
  readonly via?: readonly string[];
  /** 0 if they have nothing to pay with. What the slip says then is up to `extras`. */
  readonly pay: number;
  /** On top, if nothing breaks. */
  readonly bonus: number;
  /** Message id: what to look out for. */
  readonly risk?: string;
  /** Message id for the pay on the slip, and more lines under it. */
  readonly fee?: string;
  readonly extras?: readonly SlipLine[];
  /** They start loading as soon as you have heard about it, before you have said yes. */
  readonly early?: true;
  /** Offered only once. */
  readonly once?: true;
  /** It cannot wait: as soon as it can be done, it goes before everything else. */
  readonly urgent?: true;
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
