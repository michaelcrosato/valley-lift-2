import { defineComponent, type Entity } from '#kernel/index.ts';

export interface LightsData {
  /** The landing light. */
  on: boolean;
  /** Whether it had to be on when anybody last looked: in the dark, while the engine runs. */
  due: boolean;
}

/** The switches for a helicopter's lights. Whatever has a lamp gets them by itself. */
export const Lights = defineComponent<LightsData>('lights.craft');

declare module '#kernel/events.ts' {
  interface GameEvents {
    'lights:switched': { craft: Entity; on: boolean };
  }
  interface GameCommands {
    /** The pilot switches the landing light on or off. */
    'lights:switch': Record<string, never>;
  }
}
