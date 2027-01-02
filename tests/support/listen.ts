/**
 * Plays day after day with the autopilot and prints every line on the radio as the player gets to read it, in order, with
 * the jobs in between. For reading along: does anybody say the same thing twice, or speak of what has not happened yet?
 *
 *   node tests/support/listen.ts         a week
 *   node tests/support/listen.ts 3 7     three days of the valley with seed 7
 */
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { dayOf, hourOf } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { mayRest } from '#features/rest/api.ts';
import { allFeatures, startSim } from './headless.ts';
import { Ear } from './heard.ts';

const STEP = 0.05;
/** Seconds with nothing to do after which one lies down. */
const PATIENCE = 75;
/** A line that was up for less of its time than this was cut short. */
const CUT = 0.6;

const [days, seed] = [Number(process.argv[2] ?? 7), Number(process.argv[3] ?? 1)];
const sim = await startSim(await allFeatures(), { seed });
const { world } = sim;
const ear = await Ear.on(sim);

const two = (n: number): string => String(Math.floor(n)).padStart(2, '0');
const put = (what: string): void => {
  const hour = hourOf(world);
  console.log(`day ${dayOf(world)}  ${two(hour)}:${two((hour % 1) * 60)}  ${what}`);
};

/** Lines that were said, and have not been up yet. */
const waiting: string[] = [];
const count = new Map<string, number>();
const lost = new Map<string, number>();
const add = (to: Map<string, number>, id: string): unknown => to.set(id, (to.get(id) ?? 0) + 1);

sim.listen((e) => {
  if (e.type === 'radio:say') waiting.push(e.data.line);
  else if (e.type === 'radio:answered') put(`        you: ${e.data.answer ?? '(nothing)'}`);
  else if (e.type === 'jobs:offered' || e.type === 'jobs:accepted') put(`-- ${e.type} ${e.data.job.about}`);
  else if (e.type === 'jobs:paid') put(`-- ${e.type} ${e.data.slip.job.about}, ${e.data.slip.total}`);
  else if (['jobs:failed', 'flight:crash', 'flight:wreck', 'rest:over'].includes(e.type)) put(`-- ${e.type}`);
});

const pilot = new Autopilot(byCommand(sim));
pilot.patience = 2.5;
let idle = 0;
let shown = 0;
while (dayOf(world) < days) {
  pilot.work();
  const jobs = world.state(Jobs);
  const free = !jobs.active && !jobs.offer && !jobs.slip;
  const craft = playerCraft(world)?.craft;
  if (free && jobs.done.length > 0 && !pilot.goal && craft?.read.landed && craft.engine === 'running')
    sim.send('flight:engine', { on: false });
  idle = free && mayRest(world) ? idle + STEP : 0;
  if (idle > PATIENCE) {
    put('-- lies down');
    sim.send('rest:begin', {});
    idle = 0;
  }
  sim.advance(STEP);
  ear.frame(STEP);
  for (; shown < ear.heard.length; shown++) {
    const { who, text, id } = ear.heard[shown]!;
    put(`${who.toUpperCase().padEnd(7)} ${text}   [${id}]`);
    add(count, id);
    // Whatever was said before it, and has not been up by now, never will be.
    for (const gone of waiting.splice(0, waiting.indexOf(id) + 1).slice(0, -1)) add(lost, gone);
  }
}

const list = (title: string, of: ReadonlyMap<string, number>, least: number): void => {
  const rows = [...of].filter(([, n]) => n >= least).sort((a, b) => b[1] - a[1]);
  console.log(`\n${title}: ${rows.map(([id, n]) => `${id} ${n}`).join(', ') || 'none'}`);
};
list('Heard three times or more', count, 3);
list('Said and never heard', lost, 1);
const cut = ear.heard.filter((l) => l.read < CUT);
console.log(`\nCut short: ${cut.map((l) => `${l.id} ${Math.round(l.read * 100)} %`).join(', ') || 'none'}`);
