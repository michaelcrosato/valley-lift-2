/** A load on a line, as the one who flies it notices it. */
import { describe, expect, it } from 'vitest';
import { vec3, type Entity, type SaveData } from '#kernel/index.ts';
import { Pilot } from '#features/flight/api.ts';
import { startLab, type Lab, type Stick } from '../../../tests/support/lab.ts';
import { free, hookOn, loadOf } from './api.ts';

const G = 9.81;
/** Degrees that the load hangs away from right under the machine. */
const angle = ({ body, load }: Lab): number => {
  const { p } = load!.body;
  return Math.atan2(Math.hypot(p.x - body.p.x, p.z - body.p.z), body.p.y - p.y) * 57.3;
};
const happened = (lab: Lab, type: string): Record<string, unknown>[] =>
  lab.events.filter((e) => e.type === type).map((e) => e.data);
/** Holds the controls until something is true, or gives up after a minute. */
const until = (lab: Lab, stick: Stick, done: () => boolean): void => {
  for (let i = 0; i < 600 && !done() && !lab.craft.wrecked; i++) lab.fly(0.1, stick);
};
const mine = (lab: Lab): Entity => lab.sim.world.state(Pilot).craft!;
const start = (lab: Lab): void => {
  lab.sim.send('flight:engine', { on: true });
  until(lab, {}, () => lab.craft.engine === 'running');
};

describe('a load on a line', () => {
  it.each([120, 320, 700])('hangs still under a machine that nobody touches: %i kg', async (slung) => {
    const lab = await startLab({ height: 25, slung });
    lab.fly(16);
    const { x, y, z } = lab.body.p;
    let [away, swings] = [0, 0];
    lab.fly(20, {}, () => {
      away = Math.max(away, Math.hypot(lab.body.p.x - x, lab.body.p.y - y, lab.body.p.z - z));
      swings = Math.max(swings, angle(lab));
    });
    expect(away).toBeLessThan(0.8);
    expect(swings).toBeLessThan(3);
    expect(lab.load!.slung.pull / (slung * G)).toBeCloseTo(1, 1);
  });

  it('costs power like the same weight in the cabin', async () => {
    const [none, line, cabin] = await Promise.all([
      startLab({ height: 40 }),
      startLab({ height: 40, slung: 600 }),
      startLab({ height: 40, load: 600 }),
    ]);
    for (const lab of [none, line, cabin]) lab.fly(8);
    expect(line.craft.read.torque).toBeGreaterThan(none.craft.read.torque + 0.08);
    expect(line.craft.read.torque).toBeCloseTo(cabin.craft.read.torque, 1);
  });

  it('swings when the machine stops, and comes to rest by itself', async () => {
    const lab = await startLab({ height: 30, slung: 320 });
    lab.fly(8, { pitch: 0.5 });
    const seen: number[] = [];
    // Ahead of the machine is where it swings to.
    lab.fly(24, {}, () => seen.push(lab.body.p.z - lab.load!.body.p.z));
    const early = seen.slice(0, 80);
    expect(Math.max(...early)).toBeGreaterThan(3);
    expect(Math.min(...early)).toBeLessThan(-0.6);
    expect(angle(lab)).toBeLessThan(3);
    expect(lab.craft.read.speed).toBeLessThan(0.5);
  });

  it('trails behind at speed, and the machine still holds its height', async () => {
    const lab = await startLab({ height: 40, slung: 320 });
    const { y } = lab.body.p;
    let lost = 0;
    lab.fly(40, { pitch: 1 }, () => (lost = Math.max(lost, y - lab.body.p.y)));
    expect(lost).toBeLessThan(2);
    expect(angle(lab)).toBeGreaterThan(15);
    expect(angle(lab)).toBeLessThan(40);
    expect(lab.craft.read.speed).toBeGreaterThan(40);
  });

  it('dances when there is a board on it, from some speed on, and hangs still again below that', async () => {
    const lab = await startLab({
      height: 60,
      slung: 34,
      like: {
        com: vec3(0, 0.58, 0),
        inertia: vec3(3.6, 5.5, 3.6),
        eye: vec3(0, 1.32, 0),
        line: 6,
        drag: 0.35,
        sail: { high: 0.74, wide: 1.24, area: 1.2 },
      },
    });
    /** How fast it tosses about, on average, and how fast the machine goes meanwhile. */
    const tosses = (pitch: number): { w: number; speed: number } => {
      lab.fly(20, { pitch });
      let [w, n] = [0, 0];
      lab.fly(20, { pitch }, () => {
        w += Math.hypot(lab.load!.body.w.x, lab.load!.body.w.z);
        n++;
      });
      return { w: w / n, speed: lab.craft.read.airspeed };
    };
    const slow = tosses(0.27);
    expect(slow.speed).toBeGreaterThan(17);
    expect(slow.w).toBeLessThan(1);
    const fast = tosses(0.35);
    expect(fast.speed).toBeGreaterThan(28);
    expect(fast.w).toBeGreaterThan(2);
    expect(tosses(0.2).w).toBeLessThan(1);
    expect(lab.load!.slung).toMatchObject({ condition: 1, up: true });
  });

  it('comes off the ground softly, from right above, wherever the machine stood', async () => {
    const lab = await startLab({ slung: 320 });
    const { x, z } = lab.load!.body.p;
    start(lab);
    until(lab, { climb: 1 }, () => lab.load!.slung.up);
    expect(lab.load!.slung.up).toBe(true);
    expect(happened(lab, 'hook:taut').every((e) => (e.speed as number) < 1)).toBe(true);
    // It was not dragged about first.
    expect(Math.hypot(lab.load!.body.p.x - x, lab.load!.body.p.z - z)).toBeLessThan(0.6);
    expect(lab.load!.slung.condition).toBe(1);
  });

  it('is set down softly with the lever all the way down, and nobody sits on it', async () => {
    const lab = await startLab({ height: 26, slung: 320 });
    until(lab, { climb: -1 }, () => happened(lab, 'hook:set').length > 0);
    expect(happened(lab, 'hook:set')).toHaveLength(1);
    lab.fly(20, { climb: -1 });
    expect(Math.max(...happened(lab, 'hook:struck').map((e) => e.speed as number))).toBeLessThan(1.5);
    expect(lab.load!.slung.condition).toBe(1);
    expect(lab.craft.condition).toBe(1);
    expect(lab.craft.read.landed).toBe(false);
    expect(lab.craft.read.height).toBeGreaterThan(2);
  });

  it('drops when the hook opens, and the machine jumps up a little', async () => {
    const lab = await startLab({ height: 26, slung: 320 });
    lab.fly(6);
    const { y } = lab.body.p;
    let up = 0;
    lab.sim.send('hook:free', {});
    lab.fly(6, {}, () => (up = Math.max(up, lab.body.p.y - y)));
    expect(up).toBeGreaterThan(0.12);
    expect(up).toBeLessThan(0.8);
    expect(happened(lab, 'hook:freed')[0]).toMatchObject({ how: 'hand' });
    // From that high it is broken.
    expect(lab.load!.slung.condition).toBe(0);
    expect(loadOf(lab.sim.world, mine(lab))).toBeUndefined();
  });

  it('survives being let go a hand above the ground', async () => {
    const lab = await startLab({ height: 26, slung: 320 });
    until(lab, { climb: -1 }, () => lab.load!.slung.low < 0.2);
    lab.sim.send('hook:free', {});
    lab.fly(3);
    expect(lab.load!.slung.condition).toBe(1);
    expect(happened(lab, 'hook:set')).toHaveLength(1);
  });

  it('breaks its line before it pulls the machine down', async () => {
    // Nothing lifts this one, so it is as good as caught.
    const lab = await startLab({ slung: 60000 });
    start(lab);
    lab.fly(4, { climb: 1 });
    until(lab, { pitch: 1, climb: 1 }, () => happened(lab, 'hook:freed').length > 0);
    expect(happened(lab, 'hook:freed')[0]).toMatchObject({ how: 'snapped' });
    lab.fly(6);
    expect(lab.craft.wrecked).toBe(false);
  });

  it('can only be hooked on where the line reaches, and one at a time', async () => {
    const lab = await startLab({ slung: 320 });
    const { world } = lab.sim;
    const [load, craft] = [lab.load!.entity, mine(lab)];
    expect(hookOn(world, craft, load)).toBe(false);
    free(world, load, 'hand');
    lab.load!.body.p.z -= 6;
    lab.fly(0.1);
    expect(hookOn(world, craft, load)).toBe(false);
    lab.load!.body.p.z += 6;
    lab.fly(0.1);
    expect(hookOn(world, craft, load)).toBe(true);
  });

  it('is still there in a game that was saved in the middle of a swing', async () => {
    const lab = await startLab({ height: 30, slung: 320 });
    lab.fly(6, { pitch: 0.6 });
    lab.fly(1.5);
    const before = lab.load!.body.p;
    const save = JSON.parse(JSON.stringify(lab.sim.save())) as SaveData;
    const again = await startLab({ height: 30, slung: 320, save });
    expect(again.load!.body.p.z).toBeCloseTo(before.z, 3);
    const { y } = again.body.p;
    let sinks = 0;
    again.fly(20, {}, () => (sinks = Math.max(sinks, y - again.body.p.y)));
    expect(sinks).toBeLessThan(0.8);
    expect(angle(again)).toBeLessThan(3);
  });
});
