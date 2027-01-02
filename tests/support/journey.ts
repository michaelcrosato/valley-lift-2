/** Playing the game without a screen. */
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { Jobs, objective, type Job } from '#features/jobs/api.ts';
import { playerAt } from '#features/places/api.ts';
import type { Simulation } from '#kernel/index.ts';

export interface Happened {
  readonly time: number;
  readonly type: string;
  readonly data: Record<string, unknown>;
}

/** What the game wants and where the player is with it, for whoever has to find out from a log why nothing came of it. */
const whereabouts = ({ world }: Simulation, jobs: readonly string[]): string => {
  const { active, offer, coming } = world.state(Jobs);
  const wanted = active ? objective(world) : undefined;
  const you = playerAt(world);
  const at = ({ x, z }: { readonly x: number; readonly z: number }): string =>
    `${x.toFixed(1)}, ${z.toFixed(1)}`;
  return [
    active ? `${active.about} at “${active.stage}”` : 'no job',
    wanted && `“${wanted.text}”${wanted.target ? ` at ${at(wanted.target)}` : ''}`,
    offer && `${offer.about} on offer`,
    coming && `${coming.about} comes next`,
    jobs.length > 0 && `before that ${jobs.join(', ')}`,
    you &&
      `player at ${at(you)}, ${you.craft.read.height.toFixed(1)} m up, ${you.craft.read.landed ? 'down' : 'not down'} for ` +
        `${(you.craft.read.landed ? you.craft.read.landedFor : you.craft.read.airborneFor).toFixed(0)} s, engine ${you.craft.engine}`,
  ]
    .filter(Boolean)
    .join('; ');
};

/** Writes down everything that happens from now on, and after a crash where that was and what for. */
export const follow = (sim: Simulation): Happened[] => {
  const log: Happened[] = [];
  sim.listen((e) => {
    const data = e.type === 'flight:crash' ? { ...e.data, where: whereabouts(sim, []) } : e.data;
    log.push({ time: sim.world.time, type: e.type, data });
  });
  return log;
};

/** Lets the autopilot play until something is true. */
export const play = (sim: Simulation, done: () => boolean, most = 420): void => {
  const pilot = new Autopilot(byCommand(sim));
  const from = sim.world.time;
  const jobs: string[] = [];
  const off = sim.listen(({ type, data }) => {
    if (!/^jobs:(?!stage|coming)/.test(type)) return;
    const { job, slip } = data as { readonly job?: Job; readonly slip?: { readonly job: Job } };
    jobs.push(
      `${(job ?? slip?.job)?.about ?? '?'} ${type.slice(5)} at ${(sim.world.time - from).toFixed(0)} s`,
    );
  });
  while (!done()) {
    if (sim.world.time > from + most) throw new Error(`Nothing after ${most} s: ${whereabouts(sim, jobs)}`);
    pilot.work();
    sim.advance(0.05);
  }
  off();
};
