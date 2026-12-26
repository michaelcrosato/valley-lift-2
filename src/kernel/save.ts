import type { SimFeature } from './feature.ts';
import type { ComponentType, Entity, StateType, World } from './world.ts';

/**
 * A saved game. Each component and state is its own block with its own version, so changing one feature never breaks
 * the others. What belongs to a feature that is not running is kept in `strays` and written back, so removing a feature
 * for a while does not wipe its data: blocks that nobody owns, and entities of a kind that nobody knows.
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
  readonly strays?: {
    states: Record<string, Block>;
    components: Record<string, Block>;
    entities?: Aside[];
  };
}

interface Block {
  readonly v: number;
  readonly d: unknown;
}
/** An entity that has been put aside, with each of its components. */
interface Aside {
  readonly id: number;
  readonly has: Record<string, Block>;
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

  // Whoever was put aside comes back when everything about them is known again. One that is only half known stays there.
  const known = new Set(components.map((c) => c.id));
  const [back, aside]: [Aside[], Aside[]] = [[], []];
  for (const a of save.strays?.entities ?? [])
    (Object.keys(a.has).every((id) => known.has(id)) ? back : aside).push(a);

  world.tick = save.tick;
  world.time = save.time;
  world.undump({ ...save, entities: [...save.entities, ...back.map((a) => a.id)] });

  for (const type of states) {
    const block = found.states.get(type.id);
    found.states.delete(type.id);
    world.setState(type, block && !type.transient ? upgrade(type, block.d, block.v) : type.create(world));
  }
  for (const type of components) {
    const block = found.components.get(type.id);
    found.components.delete(type.id);
    if (type.transient) continue;
    for (const [e, value] of (block?.d ?? []) as [Entity, unknown][]) {
      if (world.exists(e)) world.add(e, type, upgrade(type, value, block!.v));
    }
    for (const { id, has } of back) {
      const own = has[type.id];
      if (own) world.add(id as Entity, type, upgrade(type, own.d, own.v));
    }
  }
  aside.push(...putAside(world, components, found.components));
  if (found.states.size + found.components.size + aside.length === 0) return undefined;
  return {
    states: Object.fromEntries(found.states),
    components: Object.fromEntries(found.components),
    ...(aside.length > 0 && { entities: aside }),
  };
};

/** Takes everything out of the world whose definition is missing. `others` are blocks that nobody owns. */
const putAside = (
  world: World,
  components: readonly ComponentType<unknown>[],
  others: ReadonlyMap<string, Block>,
): Aside[] => {
  const lost = new Set<Entity>();
  for (const type of components) {
    if (!type.needs || type.transient) continue;
    for (const [e, value] of world.query(type)) {
      const [list, id] = type.needs(value);
      if (!world.content(list).has(id)) lost.add(e);
    }
  }
  return [...lost].map((id) => {
    const has: Record<string, Block> = {};
    for (const type of components)
      if (!type.transient && world.has(id, type)) has[type.id] = { v: type.version, d: world.get(id, type) };
    for (const [type, { v, d }] of others) {
      const rows = d as [Entity, unknown][];
      const i = rows.findIndex(([e]) => e === id);
      if (i >= 0) has[type] = { v, d: rows.splice(i, 1)[0]![1] };
    }
    world.despawn(id);
    return { id, has };
  });
};
