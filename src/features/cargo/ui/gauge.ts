import type { ComponentChildren } from 'preact';
import type { World } from '#kernel/index.ts';
import type { Crate } from '../api.ts';

/** A small picture of what has to be watched aboard, beside the one for landing. */
export interface Gauge {
  readonly View: () => ComponentChildren;
  /** `crates` is everything in your hold. */
  readonly frame: (dt: number, world: World, crates: readonly Crate[]) => void;
  readonly reset: () => void;
}
