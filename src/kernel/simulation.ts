import type { CommandName, EventName, GameCommands, GameEvent } from './events.ts';
import { orderFeatures, type SimEnv, type SimFeature } from './feature.ts';
import { readSave, writeSave, type SaveData } from './save.ts';
import { Schedule } from './schedule.ts';
import { World } from './world.ts';

/** The simulation always moves in steps of this size, whatever the screen does. Stiff skids need it this short. */
export const TICK_HZ = 120;
export const TICK = 1 / TICK_HZ;

export interface SimulationOptions {
  readonly features: readonly SimFeature[];
  readonly env: SimEnv;
  readonly seed?: number;
  /** Carry on from this instead of starting fresh. */
  readonly save?: SaveData;
}

type Handler = (data: unknown, world: World) => void;

/** Runs the features. Needs no browser: tests and tools use it exactly as the game does. */
export class Simulation {
  readonly world: World;
  readonly features: readonly SimFeature[];
  /** Events worth saving the game after. */
  readonly milestones: ReadonlySet<EventName>;
  readonly #schedule: Schedule;
  readonly #handlers = new Map<EventName, Handler[]>();
  /** Features that hear everything. */
  readonly #curious: readonly SimFeature[];
  readonly #commands = new Map<CommandName, Handler>();
  readonly #pending: { type: CommandName; data: unknown }[] = [];
  readonly #listeners = new Set<(e: GameEvent) => void>();
  #strays: SaveData['strays'];

  private constructor(features: readonly SimFeature[], seed: number) {
    this.features = orderFeatures(features);
    this.world = new World(seed);
    this.milestones = new Set(this.features.flatMap((f) => f.milestones ?? []));
    this.#schedule = new Schedule(this.features);
    this.#curious = this.features.filter((f) => f.any);
    for (const f of this.features) {
      for (const entry of f.content ?? []) this.world.addContent(entry);
      for (const [type, fn] of Object.entries(f.on ?? {}) as [EventName, Handler][]) {
        const list = this.#handlers.get(type) ?? [];
        this.#handlers.set(type, [...list, fn]);
      }
      for (const [type, fn] of Object.entries(f.commands ?? {}) as [CommandName, Handler][]) {
        if (this.#commands.has(type)) throw new Error(`Two features handle the command "${type}"`);
        this.#commands.set(type, fn);
      }
    }
  }

  static async create(o: SimulationOptions): Promise<Simulation> {
    const sim = new Simulation(o.features, o.save?.seed ?? o.seed ?? 1);
    const { world, features } = sim;
    for (const f of features) await f.setup?.(world, o.env);
    if (o.save) {
      sim.#strays = readSave(world, features, o.save);
      sim.#schedule.waits = o.save.waits;
      for (const f of features) f.resume?.(world);
    } else {
      for (const f of features) {
        for (const s of f.states ?? []) world.setState(s, s.create(world));
      }
      for (const f of features) f.start?.(world);
    }
    sim.#deliver();
    return sim;
  }

  get order(): string[] {
    return this.#schedule.order;
  }

  /** Asks for something. It happens at the start of the next tick. */
  send<K extends CommandName>(type: K, data: GameCommands[K]): void {
    this.#pending.push({ type, data });
  }

  /** Hear every event, after the features have. For the screen, sound and tests. Returns a way to stop. */
  listen(fn: (e: GameEvent) => void): () => void {
    this.#listeners.add(fn);
    return () => this.#listeners.delete(fn);
  }

  tick(): void {
    const { world } = this;
    world.tick++;
    world.time = world.tick * TICK;
    for (const { type, data } of this.#pending.splice(0)) {
      const handler = this.#commands.get(type);
      if (!handler) throw new Error(`Nothing handles the command "${type}"`);
      handler(data, world);
    }
    this.#deliver();
    this.#schedule.run(world, TICK, () => this.#deliver());
  }

  /** Runs for a stretch of simulated time, as fast as the machine can. */
  advance(seconds: number): void {
    for (let n = Math.round(seconds * TICK_HZ); n > 0; n--) this.tick();
  }

  save(): SaveData {
    return writeSave(this.world, this.features, this.#schedule.waits, this.#strays);
  }

  #deliver(): void {
    // Handlers may raise more events, so go round until it is quiet. The cap catches two features calling each other.
    for (let round = 0; round < 32; round++) {
      const events = this.world.takeEvents();
      if (events.length === 0) return;
      for (const e of events) {
        const event = e as unknown as GameEvent;
        for (const fn of this.#handlers.get(e.type) ?? []) fn(e.data, this.world);
        for (const f of this.#curious) f.any?.(event, this.world);
        for (const fn of this.#listeners) fn(event);
      }
    }
    throw new Error('Events keep causing more events. Two features are answering each other in a loop.');
  }
}
