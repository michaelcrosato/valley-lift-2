import type { Simulation } from '#kernel/index.ts';
import { addCrate, depot } from '#features/cargo/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Coats } from '#features/heron/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { colourOf, kindOf, PAINTS, TUB, type Paint } from '#features/paint/api.ts';
import { TEASEL } from '#features/teasel/api.ts';

/** A tub of this paint stands in the camp as if it had been unloaded there, with so much still in it, 0 to 1. */
export const tubAtHome = ({ world }: Simulation, paint: Paint, left = 1): void => {
  const id = addCrate(world, HOME, {
    ...{ kind: kindOf(paint), look: TUB, mass: 46, fragile: 0, to: TEASEL, ready: false },
  });
  depot(world, HOME).find((c) => c.id === id)!.condition = left;
};

/**
 * What the tools read from `--paint` and `--tub`, such as `madder,0.6,0.4`: a paint, and how far back it goes on the left and
 * on the right of the player's helicopter, or how much of it is in the tub. Several with ; between them, oldest first.
 */
export const paintAsTold = (sim: Simulation, what: string, where: 'hull' | 'tub'): void => {
  for (const one of what.split(';')) {
    const [name, ...numbers] = one.split(',');
    const paint = PAINTS.find((p) => p === name);
    if (!paint) throw new Error(`No paint is called ${name ?? ''}. There are ${PAINTS.join(', ')}.`);
    const [left = 1, right = left] = numbers.map(Number);
    if (where === 'tub') {
      tubAtHome(sim, paint, left);
      continue;
    }
    const { world } = sim;
    const { entity } = playerCraft(world)!;
    const { list } = world.get(entity, Coats) ?? world.add(entity, Coats, { list: [] });
    list.push({ colour: colourOf(paint), left, right, since: hoursAt(world) });
  }
};
