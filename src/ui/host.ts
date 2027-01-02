import type { GameEvent, World } from '#kernel/index.ts';
import type { Input } from '#input/input.ts';
import type { Frame } from '#view/feature.ts';

/** Something said about a game: the id of a line, and what goes into it. Kept with a saved game, so it is plain data. */
export interface Told {
  readonly id: string;
  readonly values?: Readonly<Record<string, string | number>>;
}

export interface UiHost {
  input(i: Input): void;
  frame(f: Frame): void;
  event(e: GameEvent): void;
  /** What tells this game from another. */
  about(world: World): readonly Told[];
  reset(): void;
}
