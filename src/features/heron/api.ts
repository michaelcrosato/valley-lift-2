import { defineComponent } from '#kernel/index.ts';

/** One coat of paint, on the lower half of it, where it was olive when it left the works. */
export interface Coat {
  /** As '#rrggbb'. */
  readonly colour: string;
  /** How far back from the nose it goes on each side, 0 to 1. */
  left: number;
  right: number;
  /** On what hour of the clock the last of it was put on. */
  since: number;
}

/** So many can lie on one at once, each over the one before it. src/view/solid.ts has the same number. */
export const COATS = 3;
/** What has been painted over a Heron, oldest first: no more than COATS. */
export const Coats = defineComponent<{ list: Coat[] }>('heron.coats');
