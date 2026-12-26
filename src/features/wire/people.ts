import type { World } from '#kernel/index.ts';
import { walkTo, type PersonData, type Point } from '#features/people/api.ts';
import { far } from './drum.ts';

/** Who has asked them. */
export const BY = 'wire';
export const [HE, SHE] = ['emil', 'ylva'] as const;

export const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.2;
export const send = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace: number,
): void => {
  if (far(p.way.at(-1) ?? p, to) > 0.12) walkTo(world, p, to, pace);
};
