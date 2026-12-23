import type { ComponentType } from 'preact';
import type { Input } from '#input/input.ts';
import type { GameEvent, Simulation } from '#kernel/index.ts';
import type { Frame } from '#view/feature.ts';
import type { Stage } from '#view/stage.ts';

/**
 * Places on the screen a feature can put something. src/ui/root.tsx lays them out.
 *
 *   top           middle of the top edge: the compass
 *   job, money    the two top corners
 *   instruments   bottom left
 *   aid           bottom right
 *   hints, radio  middle of the bottom edge, hints above
 *   world         the whole screen, behind the rest, for marks that stick to things in the valley
 *   buttons       on a touch screen, beside the round buttons that are always there. Fill it with `Round`
 */
export const SLOTS = [
  'world',
  'top',
  'job',
  'money',
  'instruments',
  'aid',
  'hints',
  'radio',
  'buttons',
] as const;
export type Slot = (typeof SLOTS)[number];

export interface UiContext {
  /** The simulation being shown. It changes when a game is loaded, so read it each time and never keep it. */
  readonly sim: Simulation;
  readonly stage: Stage;
  readonly input: Input;
}

/** One feature's part of the screen. Keep what it shows in signals and change those in `frame` and `event`. */
export interface UiPart {
  readonly slots?: { readonly [K in Slot]?: ComponentType };
  /** Cards and menus it can open with `openDialog(id)`. */
  readonly dialogs?: Readonly<Record<string, ComponentType>>;
  /** Its own lines in the pause menu, as `Item`s. */
  readonly pause?: ComponentType;
  frame?(f: Frame): void;
  event?(e: GameEvent): void;
  /** A game was started or loaded. */
  reset?(): void;
}

export interface UiFeature {
  readonly id: string;
  /** Lower numbers come first where several share a slot. */
  readonly order?: number;
  create(ctx: UiContext): UiPart;
}

/** Put it in src/features/<id>/ui.tsx as the default export and it is picked up by itself. */
export const defineUi = (f: UiFeature): UiFeature => f;
