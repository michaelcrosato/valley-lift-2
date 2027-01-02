import { PHASES, type Phase, type SimFeature, type System } from './feature.ts';
import { hashString } from './rng.ts';
import type { World } from './world.ts';

interface Slot {
  readonly system: System;
  /** Seconds until a slow system runs next. */
  wait: number;
}

/** Sorts one phase by each system's after and before. Ties keep the order the features came in. */
const sortPhase = (phase: Phase, systems: System[]): System[] => {
  const byId = new Map(systems.map((s) => [s.id, s]));
  const needs = new Map<string, Set<string>>(systems.map((s) => [s.id, new Set()]));
  for (const s of systems) {
    for (const id of s.after ?? []) if (byId.has(id)) needs.get(s.id)!.add(id);
    for (const id of s.before ?? []) if (byId.has(id)) needs.get(id)!.add(s.id);
  }
  const out: System[] = [];
  const left = [...systems];
  while (left.length > 0) {
    const i = left.findIndex((s) => [...needs.get(s.id)!].every((id) => !left.some((o) => o.id === id)));
    if (i < 0)
      throw new Error(`Systems in "${phase}" wait for each other: ${left.map((s) => s.id).join(', ')}`);
    out.push(...left.splice(i, 1));
  }
  return out;
};

export class Schedule {
  readonly #phases: { phase: Phase; slots: Slot[] }[];

  constructor(features: readonly SimFeature[]) {
    const all = features.flatMap((f) => f.systems ?? []);
    const seen = new Set<string>();
    for (const s of all) {
      if (seen.has(s.id)) throw new Error(`Two systems are called "${s.id}"`);
      seen.add(s.id);
    }
    this.#phases = PHASES.map((phase) => ({
      phase,
      slots: sortPhase(
        phase,
        all.filter((s) => s.phase === phase),
      ).map((system) => ({
        system,
        // Slow systems start at different moments, so they do not all land on the same tick.
        wait: system.every ? (hashString(system.id) / 2 ** 32) * system.every : 0,
      })),
    }));
  }

  /** The systems in the order they run, for tests and the debug screen. */
  get order(): string[] {
    return this.#phases.flatMap((p) => p.slots.map((s) => `${p.phase}: ${s.system.id}`));
  }

  /** How long each slow system still waits. Saved, so a loaded game carries on in step. */
  get waits(): Record<string, number> {
    const out: Record<string, number> = {};
    for (const p of this.#phases) for (const s of p.slots) if (s.system.every) out[s.system.id] = s.wait;
    return out;
  }
  set waits(v: Record<string, number>) {
    for (const p of this.#phases) for (const s of p.slots) s.wait = v[s.system.id] ?? s.wait;
  }

  run(world: World, dt: number, afterPhase: () => void): void {
    for (const { slots } of this.#phases) {
      for (const slot of slots) {
        const { system } = slot;
        if (system.every) {
          slot.wait -= dt;
          if (slot.wait > 0) continue;
          slot.wait += system.every;
          system.run(world, system.every);
        } else {
          system.run(world, dt);
        }
      }
      afterPhase();
    }
  }
}
