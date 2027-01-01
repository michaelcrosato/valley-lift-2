import { signal } from '@preact/signals';

/** The spot in the valley the player should head for. One feature sets it, others point at it. */
export interface Waypoint {
  readonly x: number;
  /** Height above the sea of what to look at. */
  readonly y: number;
  readonly z: number;
  /** It is only known to be within so many metres of there. Whoever is that near gets no more help. */
  readonly about?: number;
}
export const waypoint = signal<Waypoint | undefined>(undefined);

/** That spot is heard and not seen: something else on the screen says where it is, and a mark on it would say it twice. */
export const heard = signal(false);
