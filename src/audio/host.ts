import type { GameEvent } from '#kernel/index.ts';
import type { Frame } from '#view/feature.ts';

export interface AudioHost {
  frame(f: Frame): void;
  event(e: GameEvent): void;
  reset(): void;
}
