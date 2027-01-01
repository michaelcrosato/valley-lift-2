import type { EventName, GameEvents } from './events.ts';
import { hashString, Rng } from './rng.ts';

/** One thing in the world: a helicopter, a crate, a person. It is only a number. Its data lives in components. */
export type Entity = number & { readonly __entity: true };

/** Reads data saved by an older version and returns it in today's shape. */
export type Migrate<T> = (old: unknown, fromVersion: number) => T;

interface Saved<T> {
  /** Used in save files. Never rename one that has shipped. */
  readonly id: string;
  /** Raise it when the shape changes, and add a migrate that reads the old shapes. */
  readonly version: number;
  readonly migrate?: Migrate<T>;
  /** True for data that is worked out again after loading and must not be saved. */
  readonly transient?: boolean;
}

/** Data attached to entities. Plain JSON only: no classes, functions, Maps or typed arrays. */
export interface ComponentType<T> extends Saved<T> {
  readonly __component?: T;
  /**
   * The definition without which it means nothing, such as the shape of a body. When the feature that has it is switched
   * off, a saved game puts the whole entity aside until it is back.
   */
  needs?(data: T): readonly [list: RegistryType<unknown>, id: string];
}

/** One block of game-wide data owned by a feature, such as the accounts. Plain JSON only. */
export interface StateType<T> extends Saved<T> {
  create(world: World): T;
}

/** A live object a feature offers to others, such as the physics world. Never saved. */
export interface ServiceType<T> {
  readonly id: string;
  readonly __service?: T;
}

/** A named list of definitions that any feature can add to, such as job types or vehicles. */
export interface RegistryType<T> {
  readonly id: string;
  entry(id: string, value: T): ContentEntry;
}

export interface ContentEntry {
  readonly registry: string;
  readonly id: string;
  readonly value: unknown;
}

type Options<T> = { version?: number; migrate?: Migrate<T>; transient?: boolean };

export const defineComponent = <T>(
  id: string,
  o: Options<T> & Pick<ComponentType<T>, 'needs'> = {},
): ComponentType<T> => ({
  version: 1,
  ...o,
  id,
});

export const defineState = <T>(
  id: string,
  create: (world: World) => T,
  o: Options<T> = {},
): StateType<T> => ({
  version: 1,
  ...o,
  id,
  create,
});

export const defineService = <T>(id: string): ServiceType<T> => ({ id });

export const defineRegistry = <T>(id: string): RegistryType<T> => ({
  id,
  entry: (entryId, value) => ({ registry: id, id: entryId, value }),
});

/** Everything the simulation knows. Features read and change it through the types they define. */
export class World {
  tick = 0;
  /** Seconds of simulated time since the game began. */
  time = 0;
  readonly seed: number;

  #nextEntity = 1;
  readonly #alive = new Set<Entity>();
  readonly #components = new Map<string, Map<Entity, unknown>>();
  readonly #states = new Map<string, unknown>();
  readonly #services = new Map<string, unknown>();
  readonly #content = new Map<string, Map<string, unknown>>();
  readonly #streams = new Map<string, Rng>();
  readonly #queue: { type: EventName; data: unknown; tick: number }[] = [];

  constructor(seed: number) {
    this.seed = seed;
  }

  // ---- entities and components

  spawn(): Entity {
    const e = this.#nextEntity++ as Entity;
    this.#alive.add(e);
    return e;
  }

  despawn(e: Entity): void {
    this.#alive.delete(e);
    for (const store of this.#components.values()) store.delete(e);
  }

  exists(e: Entity): boolean {
    return this.#alive.has(e);
  }

  add<T>(e: Entity, type: ComponentType<T>, data: T): T {
    if (!this.#alive.has(e)) throw new Error(`Cannot add ${type.id} to entity ${e}: it does not exist`);
    this.#store(type.id).set(e, data);
    return data;
  }

  remove(e: Entity, type: ComponentType<unknown>): void {
    this.#store(type.id).delete(e);
  }

  get<T>(e: Entity, type: ComponentType<T>): T | undefined {
    return this.#store(type.id).get(e) as T | undefined;
  }

  /** Like get, for data that must be there. */
  need<T>(e: Entity, type: ComponentType<T>): T {
    const v = this.#store(type.id).get(e);
    if (v === undefined) throw new Error(`Entity ${e} has no ${type.id}`);
    return v as T;
  }

  has(e: Entity, type: ComponentType<unknown>): boolean {
    return this.#store(type.id).has(e);
  }

  /** Every entity that has all the given components, in the order the first was added. */
  query<A>(a: ComponentType<A>): Iterable<[Entity, A]>;
  query<A, B>(a: ComponentType<A>, b: ComponentType<B>): Iterable<[Entity, A, B]>;
  query<A, B, C>(a: ComponentType<A>, b: ComponentType<B>, c: ComponentType<C>): Iterable<[Entity, A, B, C]>;
  *query(
    a: ComponentType<unknown>,
    b?: ComponentType<unknown>,
    c?: ComponentType<unknown>,
  ): Iterable<[Entity, ...unknown[]]> {
    // Written out, because every system asks this at every step.
    const second = b && this.#store(b.id);
    const third = c && this.#store(c.id);
    for (const [e, value] of this.#store(a.id)) {
      const other = second?.get(e);
      const last = third?.get(e);
      if ((second && other === undefined) || (third && last === undefined)) continue;
      yield third ? [e, value, other, last] : second ? [e, value, other] : [e, value];
    }
  }

  // ---- game-wide state, services and content

  state<T>(type: StateType<T>): T {
    const s = this.#states.get(type.id);
    if (s === undefined) throw new Error(`No state "${type.id}". Is the feature that owns it running?`);
    return s as T;
  }

  hasState(type: StateType<unknown>): boolean {
    return this.#states.has(type.id);
  }

  setState<T>(type: StateType<T>, value: T): void {
    this.#states.set(type.id, value);
  }

  provide<T>(type: ServiceType<T>, value: T): void {
    if (this.#services.has(type.id)) throw new Error(`Two features provide the service "${type.id}"`);
    this.#services.set(type.id, value);
  }

  use<T>(type: ServiceType<T>): T {
    const s = this.#services.get(type.id);
    if (s === undefined)
      throw new Error(`No service "${type.id}". Add the feature that provides it to "requires".`);
    return s as T;
  }

  /** For a service that is nice to have, when the feature works without it. */
  maybe<T>(type: ServiceType<T>): T | undefined {
    return this.#services.get(type.id) as T | undefined;
  }

  content<T>(type: RegistryType<T>): ReadonlyMap<string, T> {
    return (this.#content.get(type.id) ?? new Map()) as ReadonlyMap<string, T>;
  }

  define<T>(type: RegistryType<T>, id: string): T {
    const v = this.content(type).get(id);
    if (v === undefined) throw new Error(`Nothing called "${id}" in "${type.id}"`);
    return v;
  }

  addContent(entry: ContentEntry): void {
    let list = this.#content.get(entry.registry);
    if (!list) this.#content.set(entry.registry, (list = new Map<string, unknown>()));
    if (list.has(entry.id)) throw new Error(`"${entry.id}" is in "${entry.registry}" twice`);
    list.set(entry.id, entry.value);
  }

  // ---- chance and news

  /** A repeatable random stream. Give each use its own name, so adding one does not disturb the others. */
  rng(stream: string): Rng {
    let r = this.#streams.get(stream);
    if (!r) this.#streams.set(stream, (r = new Rng(hashString(stream, this.seed))));
    return r;
  }

  /** Tells every feature that something happened. They hear it at the end of the current phase. */
  emit<K extends EventName>(type: K, data: GameEvents[K]): void {
    this.#queue.push({ type, data, tick: this.tick });
  }

  // ---- used by the simulation and by saves, not by features

  /** @internal */
  takeEvents(): { type: EventName; data: unknown; tick: number }[] {
    return this.#queue.splice(0);
  }

  /** @internal */
  dump(): { nextEntity: number; entities: Entity[]; rng: Record<string, number> } {
    return {
      nextEntity: this.#nextEntity,
      entities: [...this.#alive],
      rng: Object.fromEntries([...this.#streams].map(([k, r]) => [k, r.state])),
    };
  }

  /** @internal */
  undump(d: { nextEntity: number; entities: number[]; rng: Record<string, number> }): void {
    this.#nextEntity = d.nextEntity;
    this.#alive.clear();
    for (const e of d.entities) this.#alive.add(e as Entity);
    for (const [name, state] of Object.entries(d.rng)) this.rng(name).state = state;
  }

  #store(id: string): Map<Entity, unknown> {
    let s = this.#components.get(id);
    if (!s) this.#components.set(id, (s = new Map<Entity, unknown>()));
    return s;
  }
}
