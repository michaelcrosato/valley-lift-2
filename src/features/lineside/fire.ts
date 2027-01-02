import { smoothstep, type World } from '#kernel/index.ts';
import { hourOf } from '#features/clock/api.ts';
import { wetAt } from '#features/showers/api.ts';
import type { LinesideData } from './api.ts';
import { shareOf } from './steps.ts';

/** From this hour it burns down, and by the other it is out. */
const DIES = [21, 23.4] as const;

/** How well his fire burns, 0 to 1: until some time after he has gone to sleep, and not in the rain. */
export const fire = (world: World, s: LinesideData): number => {
  const { does, hearth, pitched } = s;
  if (!hearth || !pitched || does === 'folds' || does === 'packs') return 0;
  const hour = hourOf(world);
  const late = hour < 12 ? 1 : smoothstep(DIES[0], DIES[1], hour);
  const lit = does === 'lights' ? smoothstep(0.7, 1, shareOf(world, s)) : 1;
  return lit * (1 - 0.94 * late) * (1 - smoothstep(0.2, 0.7, wetAt(world, hearth.x, hearth.z)));
};
