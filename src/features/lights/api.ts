import { defineComponent, type Entity, type World } from '#kernel/index.ts';

export interface LightsData {
  /** The landing light. */
  on: boolean;
  /** Whether it had to be on when anybody last looked: in the dark, while the engine runs. */
  due: boolean;
}

/** The switches for a helicopter's lights. Whatever has a lamp gets them by itself. */
export const Lights = defineComponent<LightsData>('lights.craft');

/**
 * It flies without any light at all. In the dark the one switch puts out everything on the outside, or it would hide
 * nobody. By day the small lamps stay on, whatever the landing light does.
 */
export const unlit = (world: World, craft: Entity): boolean => {
  const l = world.get(craft, Lights);
  return l !== undefined && l.due && !l.on;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'lights:switched': { craft: Entity; on: boolean };
  }
  interface GameCommands {
    /** The pilot switches the landing light on or off, and in the dark all the others with it. */
    'lights:switch': Record<string, never>;
  }
}
