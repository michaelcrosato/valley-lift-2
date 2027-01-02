/** Playing the game without a screen. */
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import type { Simulation } from '#kernel/index.ts';

export interface Happened {
  readonly time: number;
  readonly type: string;
  readonly data: Record<string, unknown>;
}

/** Writes down everything that happens from now on. */
export const follow = (sim: Simulation): Happened[] => {
  const log: Happened[] = [];
  sim.listen((e) => log.push({ time: sim.world.time, type: e.type, data: e.data }));
  return log;
};

/** Lets the autopilot play until something is true. */
export const play = (sim: Simulation, done: () => boolean, most = 420): void => {
  const pilot = new Autopilot(byCommand(sim));
  const end = sim.world.time + most;
  while (!done()) {
    if (sim.world.time > end) throw new Error(`Nothing after ${most} s`);
    pilot.work();
    sim.advance(0.05);
  }
};
