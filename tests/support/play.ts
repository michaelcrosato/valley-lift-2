/** Plays the whole first job with the autopilot and prints what happened. Usage: node tests/support/play.ts [seconds] */
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body } from '#features/physics/api.ts';
import { allFeatures, startSim } from './headless.ts';

const sim = await startSim(await allFeatures());
const quiet = new Set(['physics:hit', 'cargo:moving']);
const every = Number(process.argv[3] ?? 10);
sim.listen((e) => {
  if (!quiet.has(e.type))
    console.log(
      `${sim.world.time.toFixed(1).padStart(6)}  ${e.type}  ${JSON.stringify(e.data).slice(0, 60)}`,
    );
});
const pilot = new Autopilot(byCommand(sim));
const end = Number(process.argv[2] ?? 420);
let next = 0;
const t0 = performance.now();
while (sim.world.time < end) {
  pilot.work();
  sim.advance(0.05);
  if (sim.world.time >= next) {
    next += every;
    const p = playerCraft(sim.world)!;
    const b = sim.world.need(p.entity, Body);
    const r = p.craft.read;
    console.log(
      `${sim.world.time.toFixed(1).padStart(6)}  · x ${b.p.x.toFixed(0)} z ${b.p.z.toFixed(0)} h ${r.height.toFixed(1)} spd ${r.speed.toFixed(1)} vs ${r.climb.toFixed(1)} tq ${(r.torque * 100).toFixed(0)}% load ${p.craft.load} fuel ${p.craft.fuel.toFixed(0)}`,
    );
  }
}
console.log(`${end} s simulated in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
