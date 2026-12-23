import { signal } from '@preact/signals';
import type { Until } from '../api.ts';

/** What is on offer on the screen, if anything. What cannot be seen cannot be pressed. */
export const offered = signal<Until | undefined>(undefined);
