import type { Input } from '#input/input.ts';
import type { GameEvent, Simulation, World } from '#kernel/index.ts';
import type { Assets } from './assets.ts';
import type { Stage } from './stage.ts';

export interface Frame {
  /** Seconds since the last picture, and since the game opened. */
  readonly dt: number;
  readonly time: number;
  /** How far between the last two steps of the simulation this picture is, 0 to 1. */
  readonly alpha: number;
  readonly world: World;
}

export interface ViewContext {
  readonly stage: Stage;
  readonly assets: Assets;
  /** The simulation being shown. It changes when a game is loaded, so read it each time and never keep it. */
  readonly sim: Simulation;
  /** For looking around. Flying goes through a feature's controls.ts. */
  readonly input: Input;
}

/** One feature's part of the picture. */
export interface ViewPart {
  /** Before every picture. Read the world, move things. Never change the world from here. */
  frame?(f: Frame): void;
  /** Something happened in the simulation. */
  event?(e: GameEvent): void;
  /** A game was started or loaded: forget what belonged to the last one. */
  reset?(): void;
}

export interface ViewFeature {
  readonly id: string;
  /** Lower numbers are built and updated first. The camera is at 90, because it follows what has already moved. */
  readonly order?: number;
  create(ctx: ViewContext): ViewPart | Promise<ViewPart>;
}

/** Put it in src/features/<id>/view.ts as the default export and it is picked up by itself. */
export const defineView = (f: ViewFeature): ViewFeature => f;
