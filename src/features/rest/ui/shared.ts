import { signal } from '@preact/signals';
import type { MessageId } from '#text/messages.ts';

/** The words of what is on offer on the screen, if anything. What cannot be seen cannot be pressed. */
export const offered = signal<MessageId | undefined>(undefined);
