/** Measures what the Heron can do, for docs/flight-model.md and for tuning. Usage: node tests/support/figures.ts */
import { startLab, type Lab, type LabOptions, type Stick } from './lab.ts';

const KNOTS = 1.944;
const row = (what: string, value: string): void => console.log(`${what.padEnd(46)} ${value}`);
const pct = (v: number): string => `${(v * 100).toFixed(0)}%`;

for (const [name, load] of [
  ['light', 0],
  ['with the first job aboard', 660],
  ['as heavy as allowed', 4200 - 2440 - 400],
] as const) {
  const o: LabOptions = { load, height: 30 };
  const lab = await startLab(o);
  lab.fly(8);
  const { read, rotor } = lab.craft;
  row(`${name}: weight`, `${lab.body.mass.toFixed(0)} kg`);
  row(`${name}: hovering high, power and downwash`, `${pct(read.torque)}, ${rotor.inflow.toFixed(1)} m/s`);
  const low = await startLab({ ...o, height: 1 });
  low.fly(6);
  row(`${name}: hovering at ${low.craft.read.height.toFixed(1)} m, power`, pct(low.craft.read.torque));
  const up = await startLab(o);
  up.fly(6, { climb: 1 });
  row(`${name}: straight up`, `${up.craft.read.climb.toFixed(1)} m/s at ${pct(up.craft.read.torque)}`);
}

const dash = async (
  stick: Stick,
  load = 0,
): Promise<{ speed: number; torque: number; shake: number; climb: number }> => {
  const lab = await startLab({ height: 420, load });
  lab.fly(45, stick);
  const { speed, torque, shake, climb } = lab.craft.read;
  return { speed, torque, shake, climb };
};
for (const pitch of [0.25, 0.5, 0.75, 1]) {
  const r = await dash({ pitch });
  row(
    `stick ${pitch} forward`,
    `${(r.speed * KNOTS).toFixed(0)} kt at ${pct(r.torque)}, shake ${r.shake.toFixed(2)}, climb ${r.climb.toFixed(1)}`,
  );
}

for (const pitch of [0.05, 0.1, 0.2, 0.3, 0.4, 0.6, 1]) {
  const lab = await startLab({ height: 40, load: 660 });
  const at = [3, 9].map((seconds) => {
    lab.fly(seconds, { pitch });
    return lab.craft.read.speed.toFixed(1);
  });
  row(`with the medicine, stick ${pitch}`, `${at.join(' then ')} m/s after 3 and 12 s`);
}

// Letting go at speed.
const stop = await startLab({ height: 60 });
stop.fly(14, { pitch: 0.6 });
const from = stop.craft.read.speed;
const y = stop.body.p.y;
const start = { ...stop.body.p };
let t = 0;
let high = 0;
let still: number | undefined;
stop.fly(40, {}, () => {
  t += 0.1;
  high = Math.max(high, stop.body.p.y - y);
  if (still === undefined && stop.craft.read.speed < 0.5) still = t;
});
row(
  `let go at ${(from * KNOTS).toFixed(0)} kt`,
  `still after ${still?.toFixed(1)} s and ${Math.hypot(stop.body.p.x - start.x, stop.body.p.z - start.z).toFixed(0)} m, ballooned ${high.toFixed(1)} m`,
);

// Straight down into its own wash, without help.
const sink = await startLab({ height: 260, assist: 'light' });
let worst = 0;
let vortex = 0;
sink.fly(14, { climb: -1 }, () => {
  worst = Math.min(worst, sink.craft.read.climb);
  vortex = Math.max(vortex, sink.craft.read.vortex);
});
row('straight down with light help', `${worst.toFixed(1)} m/s, vortex ${vortex.toFixed(2)}`);

// Engine out.
const out = await startLab({ height: 320, assist: 'light' });
out.fly(12, { pitch: 0.45 });
out.craft.fuel = 0;
let rotor = 1;
out.fly(14, { pitch: 0.2, climb: -1 }, () => (rotor = Math.min(rotor, out.craft.read.rotor)));
row(
  'engine out, lever down',
  `${out.craft.read.climb.toFixed(1)} m/s at ${(out.craft.read.speed * KNOTS).toFixed(0)} kt, rotor ${pct(out.craft.read.rotor)}, lowest ${pct(rotor)}`,
);

/** With something on a line of 10 m: how far from hanging straight down it is, in degrees. */
const hangs = ({ body, load }: Lab): number =>
  (Math.atan2(Math.hypot(load!.body.p.x - body.p.x, load!.body.p.z - body.p.z), body.p.y - load!.body.p.y) *
    180) /
  Math.PI;
for (const [pitch, seconds] of [
  [0.25, 6],
  [0.55, 6],
  [1, 12],
] as const) {
  const lab = await startLab({ height: 60, slung: 320 });
  if (pitch === 0.25) row('a load on a line: hovering, power', pct(lab.craft.read.torque));
  const high = lab.body.p.y;
  let [swing, after, quiet, off] = [0, 0, 0, 0];
  lab.fly(seconds, { pitch }, () => (swing = Math.max(swing, hangs(lab))));
  const { speed } = lab.craft.read;
  const at = { ...lab.body.p };
  let t = 0;
  lab.fly(45, {}, () => {
    t += 0.1;
    after = Math.max(after, hangs(lab));
    off = Math.max(off, Math.abs(lab.body.p.y - high));
    if (hangs(lab) > 4 || lab.craft.read.speed > 0.8) quiet = t;
  });
  const far = Math.hypot(lab.body.p.x - at.x, lab.body.p.z - at.z);
  row(
    `a load on a line: stick ${pitch} for ${seconds} s`,
    `${speed.toFixed(1)} m/s, hangs back ${swing.toFixed(0)}°; let go: swings ${after.toFixed(0)}°, quiet after ${quiet.toFixed(0)} s and ${far.toFixed(0)} m, height within ${off.toFixed(1)} m`,
  );
}
for (const slung of [320, 700]) {
  const lab = await startLab({ height: 60, slung });
  lab.fly(6, { climb: 1 });
  row(
    `a load on a line: ${slung} kg, straight up`,
    `${lab.craft.read.climb.toFixed(1)} m/s at ${pct(lab.craft.read.torque)}`,
  );
}
