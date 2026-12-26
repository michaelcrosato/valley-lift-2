import type { CommandName, EventName, GameCommands, GameEvent, GameEvents } from './events.ts';
import type { ComponentType, ContentEntry, StateType, World } from './world.ts';

/**
 * The order things happen in one tick. Pick the phase that says what your system is for:
 *
 *   sense    read the time, the weather and what is around
 *   decide   pilots, autopilots and people choose what to do; flight controls turn that into lever positions
 *   push     work out forces: rotor, drag, wind, skids on the ground
 *   move     the physics feature moves every body. Nothing else belongs here.
 *   react    respond to where things now are: hits, damage, loading, arriving
 *   story    jobs, radio, money, factions
 */
export const PHASES = ['sense', 'decide', 'push', 'move', 'react', 'story'] as const;
export type Phase = (typeof PHASES)[number];

export interface System {
  /** "feature.name", unique. Other systems use it in after and before. */
  readonly id: string;
  readonly phase: Phase;
  /** Runs after these systems, if they are present. Same phase only. */
  readonly after?: readonly string[];
  /** Runs before these systems, if they are present. Same phase only. */
  readonly before?: readonly string[];
  /** Seconds between runs, for slow things such as moods and prices. Leave it out to run every tick. */
  readonly every?: number;
  run(world: World, dt: number): unknown;
}

/** What the outside world lends the simulation. In the browser it fetches; in tests it reads the disk. */
export interface SimEnv {
  /** Loads a built asset by its path under assets/built. */
  readonly asset: (name: string) => Promise<ArrayBuffer>;
}

export type EventHandlers = { readonly [K in EventName]?: (data: GameEvents[K], world: World) => void };
export type CommandHandlers = { readonly [K in CommandName]?: (data: GameCommands[K], world: World) => void };

/**
 * Everything one feature adds to the simulation. Put it in src/features/<id>/sim.ts as the default export and it is
 * picked up by itself: no list to edit and nothing to wrap.
 */
export interface SimFeature {
  readonly id: string;
  /** Features that must be running for this one to work. */
  readonly requires?: readonly string[];
  readonly components?: readonly ComponentType<unknown>[];
  readonly states?: readonly StateType<unknown>[];
  /** Entries for registries that this or other features read. */
  readonly content?: readonly ContentEntry[];
  readonly systems?: readonly System[];
  readonly on?: EventHandlers;
  /** Hears every event, after the features that asked for it by name. For one whose content decides what matters. */
  readonly any?: (e: GameEvent, world: World) => void;
  readonly commands?: CommandHandlers;
  /** Events worth saving the game after. */
  readonly milestones?: readonly EventName[];
  /** Provides services. Runs at every start, new game or loaded. */
  setup?(world: World, env: SimEnv): void | Promise<void>;
  /** Places the first entities. Runs only for a new game, after every setup. */
  start?(world: World): void;
  /** Runs only after a save is loaded. */
  resume?(world: World): void;
}

export const defineSim = (feature: SimFeature): SimFeature => feature;

/** Puts features in an order where each comes after the ones it requires. Ties are alphabetical, so it never varies. */
export const orderFeatures = <F extends { id: string; requires?: readonly string[] }>(
  list: readonly F[],
): F[] => {
  const byId = new Map<string, F>();
  for (const f of [...list].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (byId.has(f.id)) throw new Error(`Two features are called "${f.id}"`);
    byId.set(f.id, f);
  }
  const done = new Set<string>();
  const out: F[] = [];
  const visit = (f: F, path: string[]): void => {
    if (done.has(f.id)) return;
    if (path.includes(f.id))
      throw new Error(`Features require each other in a circle: ${[...path, f.id].join(' > ')}`);
    for (const id of f.requires ?? []) {
      const dep = byId.get(id);
      if (!dep) throw new Error(`The feature "${f.id}" requires "${id}", which is not here`);
      visit(dep, [...path, f.id]);
    }
    done.add(f.id);
    out.push(f);
  };
  for (const f of byId.values()) visit(f, []);
  return out;
};
