/** Playing the game without a screen. */
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { playerAt } from '#features/places/api.ts';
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

/** What the game wants and where the player is with it, for whoever has to find out from a log why nothing came of it. */
const whereabouts = ({ world }: Simulation): string => {
  const { active } = world.state(Jobs);
  const wanted = active ? objective(world) : undefined;
  const you = playerAt(world);
  const at = ({ x, z }: { readonly x: number; readonly z: number }): string =>
    `${x.toFixed(1)}, ${z.toFixed(1)}`;
  return [
    active ? `${active.about} at “${active.stage}”` : 'no job',
    wanted && `“${wanted.text}”${wanted.target ? ` at ${at(wanted.target)}` : ''}`,
    you && `player at ${at(you)}, ${you.craft.read.landed ? 'down' : 'up'}`,
  ]
    .filter(Boolean)
    .join('; ');
};

/** Lets the autopilot play until something is true. */
export const play = (sim: Simulation, done: () => boolean, most = 420): void => {
  const pilot = new Autopilot(byCommand(sim));
  const end = sim.world.time + most;
  while (!done()) {
    if (sim.world.time > end) throw new Error(`Nothing after ${most} s: ${whereabouts(sim)}`);
    pilot.work();
    sim.advance(0.05);
  }
};
