import type { SimFeature } from './feature.ts';
import type { ComponentType, Entity, StateType, World } from './world.ts';

/**
 * A saved game. Each component and state is its own block with its own version, so changing one feature never breaks
 * the others. Blocks that no running feature owns are kept in `strays` and written back, so removing a feature for a
 * while does not wipe its data.
 */
export interface SaveData {
  readonly format: 1;
  readonly seed: number;
  readonly tick: number;
  readonly time: number;
  readonly waits: Record<string, number>;
  readonly nextEntity: number;
  readonly entities: number[];
  readonly rng: Record<string, number>;
  readonly states: Record<string, Block>;
  readonly components: Record<string, Block>;
  readonly strays?: { states: Record<string, Block>; components: Record<string, Block> };
}

interface Block {
  readonly v: number;
  readonly d: unknown;
}

const upgrade = <T>(type: StateType<T> | ComponentType<T>, data: unknown, from: number): T => {
  if (from === type.version) return data as T;
  if (from > type.version) throw new Error(`"${type.id}" was saved by a newer version of the game`);
  if (!type.migrate) throw new Error(`"${type.id}" has no way to read version ${from}`);
  return type.migrate(data, from);
};

const own = (features: readonly SimFeature[]) => ({
  states: features.flatMap((f) => f.states ?? []),
  components: features.flatMap((f) => f.components ?? []),
});

export const writeSave = (
  world: World,
  features: readonly SimFeature[],
  waits: Record<string, number>,
  strays: SaveData['strays'],
): SaveData => {
  const { states, components } = own(features);
  const data: SaveData = {
    format: 1,
    seed: world.seed,
    tick: world.tick,
    time: world.time,
    waits,
    ...world.dump(),
    states: Object.fromEntries(
      states.filter((s) => !s.transient).map((s) => [s.id, { v: s.version, d: world.state(s) }]),
    ),
    components: Object.fromEntries(
      components.filter((c) => !c.transient).map((c) => [c.id, { v: c.version, d: [...world.query(c)] }]),
    ),
    ...(strays ? { strays } : {}),
  };
  // A deep copy, so the running game cannot change a save after it was taken.
  return JSON.parse(JSON.stringify(data)) as SaveData;
};

/** Fills a world from a save. Returns the blocks nobody owns, if there are any. */
export const readSave = (
  world: World,
  features: readonly SimFeature[],
  input: SaveData,
): SaveData['strays'] => {
  const save = JSON.parse(JSON.stringify(input)) as SaveData;
  if ((save.format as number) !== 1) throw new Error(`Unknown save format ${String(save.format)}`);
  const { states, components } = own(features);
  const found = {
    states: new Map(Object.entries({ ...save.strays?.states, ...save.states })),
    components: new Map(Object.entries({ ...save.strays?.components, ...save.components })),
  };

  world.tick = save.tick;
  world.time = save.time;
  world.undump(save);

  for (const type of states) {
    const block = found.states.get(type.id);
    found.states.delete(type.id);
    world.setState(type, block && !type.transient ? upgrade(type, block.d, block.v) : type.create(world));
  }
  for (const type of components) {
    const block = found.components.get(type.id);
    found.components.delete(type.id);
    if (!block || type.transient) continue;
    for (const [e, value] of block.d as [Entity, unknown][]) {
      if (world.exists(e)) world.add(e, type, upgrade(type, value, block.v));
    }
  }
  if (found.states.size + found.components.size === 0) return undefined;
  return { states: Object.fromEntries(found.states), components: Object.fromEntries(found.components) };
};
