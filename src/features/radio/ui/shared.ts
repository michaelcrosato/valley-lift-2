import { say } from '#text/text.ts';
import { Air } from './air.ts';

/** The one channel, for the screen and the sound. The screen moves it along. */
export const air = new Air(say);
