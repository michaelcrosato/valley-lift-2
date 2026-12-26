import type { GameEvent } from '#kernel/index.ts';
import type { Input } from '#input/input.ts';
import type { Frame } from '#view/feature.ts';

export interface UiHost {
  input(i: Input): void;
  frame(f: Frame): void;
  event(e: GameEvent): void;
  reset(): void;
}
