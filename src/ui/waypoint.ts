import { signal } from '@preact/signals';

/** The spot in the valley the player should head for. One feature sets it, others point at it. */
export interface Waypoint {
  readonly x: number;
  /** Height above the sea of what to look at. */
  readonly y: number;
  readonly z: number;
}
export const waypoint = signal<Waypoint | undefined>(undefined);
