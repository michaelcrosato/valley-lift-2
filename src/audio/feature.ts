import type { GameEvent, Simulation } from '#kernel/index.ts';
import type { Frame } from '#view/feature.ts';
import type { Stage } from '#view/stage.ts';
import type { Samples } from './dsp.ts';
import type { Mixer } from './mixer.ts';

export interface SoundContext<Name extends string = string> {
  readonly mix: Mixer;
  /** One of the feature's own sounds. */
  readonly sound: (name: Name) => AudioBuffer;
  /** The simulation being heard. It changes when a game is loaded, so read it each time and never keep it. */
  readonly sim: Simulation;
  readonly stage: Stage;
}

/** One feature's part of what you hear. */
export interface SoundPart {
  /** After every picture. `dt` is 0 while the game is paused. */
  frame?(f: Frame): void;
  event?(e: GameEvent): void;
  /** A game was started or loaded. */
  reset?(): void;
}

export interface AudioFeature<Name extends string = string> {
  readonly id: string;
  /** Sounds it needs, by name. They are worked out once, while the game loads: one channel, or left and right. */
  readonly sounds?: Readonly<Record<Name, () => Samples | readonly [Samples, Samples]>>;
  /** Runs when the player first touches something, because browsers stay silent until then. */
  create(ctx: SoundContext<Name>): SoundPart;
}

/** Put it in src/features/<id>/audio.ts as the default export and it is picked up by itself. */
export const defineAudio = <Name extends string>(f: AudioFeature<Name>): AudioFeature =>
  // Inside, names are checked. Outside, nobody needs to know them.
  f;
