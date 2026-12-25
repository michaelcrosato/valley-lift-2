import { signal } from '@preact/signals';

/** What the button for letting go says at the moment, if there is anything to say. */
export interface Letting {
  /** One press opens the hook, or it has to be held. */
  readonly how: 'now' | 'hold';
  /** How far the holding has got, 0 to 1. */
  readonly share: number;
}
export const letting = signal<Letting | undefined>(undefined);
