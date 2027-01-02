import { signal } from '@preact/signals';
import type { SettingValues } from './settings.ts';

/** How fast pictures come, and what they are drawn with. */
export interface Measured {
  readonly fps: number;
  /** Milliseconds the graphics card takes for one, where the browser says. */
  readonly gpu: number | undefined;
  readonly width: number;
  readonly height: number;
  readonly quality: Exclude<SettingValues['quality'], 'auto'>;
  readonly driver: string;
}

/** Whoever draws the pictures keeps this up to date while it is shown. */
export const measured = signal<Measured | null>(null);
