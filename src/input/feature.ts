import type { GameEvent, Simulation, World } from '#kernel/index.ts';
import type { Input } from './input.ts';

export interface ControlFrame {
  readonly dt: number;
  readonly input: Input;
  /** Send commands here. They are the only way controls change the game. */
  readonly sim: Simulation;
  readonly world: World;
}

/** One feature's part of the controls. */
export interface ControlPart {
  /** Every picture while the game is being played, before the simulation moves on. */
  frame?(f: ControlFrame): void;
  /** Something happened. For shaking the controller. */
  event?(e: GameEvent, input: Input, world: World): void;
  reset?(): void;
}

export interface ControlFeature {
  readonly id: string;
  /** Lower numbers look first, and may use a press up with `input.take`. */
  readonly order?: number;
  create(): ControlPart;
}

/** Put it in src/features/<id>/controls.ts as the default export and it is picked up by itself. */
export const defineControls = (f: ControlFeature): ControlFeature => f;
