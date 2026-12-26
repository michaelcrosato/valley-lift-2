/** How the Heron flies. Each of these is something a player would notice if it changed. Numbers have room for tuning. */
import { describe, expect, it } from 'vitest';
import { hurt, playerCraft } from '#features/flight/api.ts';
import { SOFT } from '#features/flight/sim.ts';
import { startLab, type Lab, type Stick } from './support/lab.ts';

const knots = (metresPerSecond: number): number => metresPerSecond * 1.944;
const happened = (lab: Lab, type: string): Record<string, unknown> | undefined =>
  lab.events.find((e) => e.type === type)?.data;
/** Holds the controls until something is true, or gives up after a minute. */
const until = (lab: Lab, stick: Stick, done: () => boolean): void => {
  for (let i = 0; i < 600 && !done() && !lab.craft.wrecked; i++) lab.fly(0.1, stick);
};

describe('the hover', () => {
  it.each([
    ['empty', 0, 0.55, 0.72],
    ['with the first job aboard', 660, 0.7, 0.85],
    ['as heavy as allowed', 1360, 0.86, 0.98],
  ])('takes more power the heavier it is: %s', async (_, load, least, most) => {
    const { craft } = await startLab({ height: 40, load });
    expect(craft.read.torque).toBeGreaterThan(least);
    expect(craft.read.torque).toBeLessThan(most);
    expect(craft.rotor.inflow).toBeGreaterThan(8);
    expect(craft.rotor.inflow).toBeLessThan(12);
  });

  it('takes less power close to the ground', async () => {
    const high = await startLab({ height: 40, load: 660 });
    const low = await startLab({ height: 1, load: 660 });
    expect(low.craft.read.torque).toBeLessThan(high.craft.read.torque * 0.94);
  });

  it('stays over one spot with nobody touching it, even in a wind', async () => {
    const lab = await startLab({ height: 12, wind: 7 });
    lab.fly(12);
    const { x, y, z } = lab.body.p;
    let away = 0;
    lab.fly(20, {}, () => {
      away = Math.max(away, Math.hypot(lab.body.p.x - x, lab.body.p.y - y, lab.body.p.z - z));
    });
    expect(away).toBeLessThan(0.6);
  });

  it('leans against the wind and against its own tail rotor', async () => {
    const calm = await startLab({ height: 12 });
    // Seen from above the rotor turns so that the tail has to push right, so it hangs a little left side low.
    expect(calm.craft.read.roll * 57.3).toBeLessThan(-1);
    expect(calm.craft.read.roll * 57.3).toBeGreaterThan(-6);
    const windy = await startLab({ height: 12, wind: 10 });
    windy.fly(12);
    expect(windy.craft.read.roll).toBeLessThan(calm.craft.read.roll - 0.01);
  });
});

describe('what gets through to the seat, even with full help', () => {
  /** Metres it rose above where it was, seconds of flying full forward from a hover. */
  const surge = async (): Promise<number[]> => {
    const lab = await startLab({ height: 12, load: 660 });
    lab.fly(4);
    const { y } = lab.body.p;
    const seen: number[] = [];
    lab.fly(14, { pitch: 1 }, () => seen.push(lab.body.p.y - y));
    return seen;
  };

  it('lifts as the rotor finds clean air, and comes back to its height by itself', async () => {
    const seen = await surge();
    expect(Math.max(...seen)).toBeGreaterThan(0.4);
    expect(Math.max(...seen)).toBeLessThan(1.5);
    expect(Math.abs(seen.at(-1)!)).toBeLessThan(0.4);
  });

  it('floats on the air it pushes against the ground before it settles', async () => {
    const lab = await startLab({ height: 20, load: 660 });
    const sink = new Map<string, number>();
    until(lab, { climb: -1 }, () => {
      const { height, climb } = lab.craft.read;
      if (height > 0.02) sink.set(height > 2 ? 'high' : 'low', -climb);
      return lab.craft.read.landed;
    });
    // The last it did above two metres, and the last it did before the skids touched.
    expect(sink.get('high')).toBeGreaterThan(1.3);
    expect(sink.get('low')).toBeLessThan(0.7);
  });

  it('swings its nose a little when the power goes on, and brings it back', async () => {
    const lab = await startLab({ height: 30, load: 660 });
    lab.fly(6);
    const from = lab.craft.read.heading;
    let most = 0;
    lab.fly(5, { climb: 1 }, () => (most = Math.max(most, Math.abs(lab.craft.read.heading - from))));
    expect(most * 57.3).toBeGreaterThan(0.6);
    expect(most * 57.3).toBeLessThan(4);
    expect(Math.abs(lab.craft.read.heading - from) * 57.3).toBeLessThan(1);
  });

  it('answers the lever at once', async () => {
    const lab = await startLab({ height: 30, load: 660 });
    lab.fly(6);
    lab.fly(0.2, { climb: 1 });
    expect(lab.craft.read.climb).toBeGreaterThan(0.25);
  });
});

describe('going somewhere', () => {
  it('climbs well with the first load and hardly at all when full', async () => {
    const some = await startLab({ height: 40, load: 660 });
    const full = await startLab({ height: 40, load: 1360 });
    for (const lab of [some, full]) lab.fly(6, { climb: 1 });
    expect(some.craft.read.climb).toBeGreaterThan(5);
    expect(full.craft.read.climb).toBeLessThan(4);
    expect(full.craft.read.climb).toBeGreaterThan(1);
  });

  it('answers every bit of stick with a bit more, and a light touch with a walking pace', async () => {
    const pushes = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.7, 1];
    const pace: number[] = [];
    for (const pitch of pushes) {
      const lab = await startLab({ height: 40, load: 660 });
      lab.fly(3, { pitch });
      pace.push(lab.craft.read.speed);
      if (pitch !== 0.1) continue;
      lab.fly(15, { pitch });
      expect(lab.craft.read.speed).toBeGreaterThan(0.6);
      expect(lab.craft.read.speed).toBeLessThan(2);
    }
    for (let i = 1; i < pace.length; i++) expect(pace[i]!).toBeGreaterThan(pace[i - 1]! * 1.05);
  });

  it('shudders as it leaves the hover and is smooth beyond', async () => {
    const lab = await startLab({ height: 60 });
    const shake = new Map<number, number>();
    lab.fly(20, { pitch: 0.5 }, () => {
      const { speed, shake: s } = lab.craft.read;
      shake.set(Math.round(speed), Math.max(shake.get(Math.round(speed)) ?? 0, s));
    });
    const worst = (from: number, to: number): number =>
      Math.max(...[...shake].filter(([v]) => v >= from && v <= to).map(([, s]) => s));
    expect(worst(9, 16)).toBeGreaterThan(0.25);
    expect(worst(9, 16)).toBeGreaterThan(worst(0, 4) * 2);
    expect(worst(9, 16)).toBeGreaterThan(worst(28, 40) * 2);
  });

  it.each([0, 660, 1360])(
    'holds its height with the stick right forward, and stops gaining at its top speed: %i kg',
    async (load) => {
      const lab = await startLab({ height: 60, load });
      const { y } = lab.body.p;
      let lost = 0;
      lab.fly(50, { pitch: 1 }, () => (lost = Math.max(lost, y - lab.body.p.y)));
      expect(lost).toBeLessThan(2);
      expect(knots(lab.craft.read.speed)).toBeGreaterThan(98);
      expect(knots(lab.craft.read.speed)).toBeLessThan(128);
    },
  );

  it('slows down, stops and holds still when let go, without floating up', async () => {
    const lab = await startLab({ height: 60 });
    lab.fly(20, { pitch: 0.7 });
    const { y } = lab.body.p;
    expect(knots(lab.craft.read.speed)).toBeGreaterThan(70);
    let up = 0;
    let down = 0;
    lab.fly(25, {}, () => {
      up = Math.max(up, lab.body.p.y - y);
      down = Math.max(down, y - lab.body.p.y);
    });
    expect(lab.craft.read.speed).toBeLessThan(0.8);
    expect(up).toBeLessThan(4);
    expect(down).toBeLessThan(4);
  });

  it('turns where it leans, nose first', async () => {
    const lab = await startLab({ height: 60 });
    lab.fly(14, { pitch: 0.45 });
    const before = lab.craft.read.heading;
    let slip = 0;
    lab.fly(5, { pitch: 0.35, roll: 0.5 }, () => {
      const { v } = lab.body;
      const track = Math.atan2(v.x, -v.z);
      slip = Math.max(
        slip,
        Math.abs(
          Math.atan2(Math.sin(track - lab.craft.read.heading), Math.cos(track - lab.craft.read.heading)),
        ),
      );
    });
    const turned = lab.craft.read.heading - before;
    expect(turned).toBeGreaterThan(0.35);
    expect(slip * 57.3).toBeLessThan(14);
  });
});

describe('with more aboard than it can hold up', () => {
  /** Four hundred and fifty kilos over what the book allows. */
  const LOAD = { load: 1760, fuel: 446 };

  it('goes a few metres straight up, on the air it pushes against the ground, and no higher', async () => {
    const lab = await startLab({ height: 1, ...LOAD });
    lab.fly(12, { climb: 1 });
    const { height } = lab.craft.read;
    expect(height).toBeGreaterThan(4);
    lab.fly(20, { climb: 1 });
    expect(lab.craft.read.height).toBeLessThan(Math.max(9, height + 1.5));
  });

  it.each([
    ['a third of the stick', 0.35, 0],
    ['all of the stick', 1, 0],
    ['half of the stick, while the other hand holds it up', 0.5, 4],
  ])('gets going over the grass with %s', async (_, pitch, holds) => {
    const lab = await startLab({ height: 3.5, ...LOAD });
    let low = Infinity;
    let seconds = 0;
    for (; seconds < 30 && lab.craft.read.speed < 17; seconds += 0.1) {
      const climb = holds ? Math.min(1, Math.max(-0.4, (holds - lab.craft.read.height) * 0.3)) : 0;
      lab.fly(0.1, { pitch, climb });
      low = Math.min(low, lab.craft.read.height);
    }
    expect(seconds).toBeLessThan(22);
    expect(low).toBeGreaterThan(1.5);
    // And with that speed it climbs.
    lab.fly(8, { pitch: 0.4, climb: 1 });
    expect(lab.craft.read.height).toBeGreaterThan(18);
  });

  it('gets going high up with the wind behind it, and gives little height for it', async () => {
    const lab = await startLab({ height: 45, load: 1600, fuel: 446, wind: 6 });
    // With its nose to the east.
    until(lab, { yaw: 1 }, () => lab.craft.read.heading > 1.4);
    lab.fly(5);
    const { y } = lab.body.p;
    let low = y;
    lab.fly(10, { pitch: 1 }, () => (low = Math.min(low, lab.body.p.y)));
    expect(lab.craft.read.speed).toBeGreaterThan(18);
    expect(y - low).toBeLessThan(3);
  });

  it('comes down by itself where it stops, and stays on the cushion of air it finds there', async () => {
    const lab = await startLab({ height: 30, load: 1730, fuel: 420 });
    until(lab, {}, () => lab.craft.read.height < 6);
    expect(-lab.body.v.y).toBeLessThan(3.2);
    lab.fly(6);
    const { height } = lab.craft.read;
    lab.fly(15);
    expect(lab.craft.read.height).toBeGreaterThan(1);
    expect(Math.abs(lab.craft.read.height - height)).toBeLessThan(1.5);
    expect(lab.craft.condition).toBe(1);
  });
});

describe('the ground', () => {
  it('starts in about ten seconds, and lifts only when the rotor is up to speed', async () => {
    const lab = await startLab();
    lab.sim.send('flight:engine', { on: true });
    lab.fly(5, { climb: 1 });
    expect(lab.craft.read.height).toBeLessThan(0.1);
    until(lab, {}, () => lab.craft.engine === 'running');
    expect(lab.sim.world.time).toBeGreaterThan(8);
    expect(lab.sim.world.time).toBeLessThan(15);
    lab.fly(5, { climb: 0.6 });
    expect(lab.craft.read.height).toBeGreaterThan(2);
    expect(happened(lab, 'flight:liftoff')).toBeDefined();
  });

  it('cushions a landing: holding down all the way is still soft', async () => {
    const lab = await startLab({ height: 30, load: 660 });
    until(lab, { climb: -1 }, () => lab.craft.read.landed);
    const touch = happened(lab, 'flight:touchdown')!;
    expect(touch.grade).toBe('soft');
    expect(touch.speed).toBeLessThan(SOFT);
    expect(lab.craft.condition).toBe(1);
  });

  it('does not cushion it with light help, and a very hard arrival breaks it', async () => {
    const lab = await startLab({ height: 25, assist: 'light' });
    until(lab, { climb: -1 }, () => lab.craft.read.landed);
    const touch = happened(lab, 'flight:touchdown')!;
    expect(touch.speed).toBeGreaterThan(3);
    expect(lab.craft.condition).toBeLessThan(1);
  });

  it('stands still on a slope a pilot would accept', async () => {
    const lab = await startLab({ height: 6, slope: 6 });
    until(lab, { climb: -0.5 }, () => lab.craft.read.landed);
    lab.fly(1);
    const { x, z } = lab.body.p;
    lab.fly(8);
    expect(lab.craft.wrecked).toBe(false);
    expect(Math.hypot(lab.body.p.x - x, lab.body.p.z - z)).toBeLessThan(0.3);
    expect(Math.abs(lab.craft.read.roll) * 57.3).toBeGreaterThan(3);
  });

  it('is wrecked when flown into the ground', async () => {
    const lab = await startLab({ height: 60, assist: 'raw' });
    until(lab, { pitch: 1, climb: -1 }, () => false);
    expect(lab.craft.wrecked).toBe(true);
    expect(happened(lab, 'flight:crash')).toBeDefined();
    expect(lab.craft.engine).toBe('off');
  });
});

describe('trouble', () => {
  it('drops into its own downwash when it sinks fast without moving, unless it is helped', async () => {
    const alone = await startLab({ height: 200, assist: 'light' });
    const helped = await startLab({ height: 200 });
    let deep = 0;
    let shallow = 0;
    alone.fly(14, { climb: -1 }, () => (deep = Math.max(deep, alone.craft.read.vortex)));
    helped.fly(14, { climb: -1 }, () => (shallow = Math.max(shallow, helped.craft.read.vortex)));
    expect(deep).toBeGreaterThan(0.5);
    expect(shallow).toBeLessThan(0.2);
  });

  it.each([0, 660, 1360])(
    'can be landed without an engine: glide, lift the nose at 30 m, let go. %i kg',
    async (load) => {
      const lab = await startLab({ height: 200, load });
      lab.fly(12, { pitch: 0.6 });
      lab.craft.fuel = 0;
      until(lab, { pitch: 0.35, climb: -1 }, () => lab.craft.read.height < 32);
      expect(lab.craft.engine).not.toBe('running');
      expect(lab.craft.read.rotor).toBeGreaterThan(0.85);
      until(lab, { pitch: -1 }, () => lab.craft.read.height < 3 || lab.craft.read.speed < 7);
      until(lab, {}, () => lab.craft.read.landed);
      expect(lab.craft.wrecked).toBe(false);
    },
  );

  it('jolts when something hits it, and calms down again', async () => {
    const lab = await startLab({ height: 20 });
    expect(lab.craft.read.shake).toBeLessThan(0.1);
    hurt(lab.sim.world, playerCraft(lab.sim.world)!.entity, 0.1, 'tree');
    lab.fly(0.2);
    expect(lab.craft.read.shake).toBeGreaterThan(0.3);
    lab.fly(2.5);
    expect(lab.craft.read.shake).toBeLessThan(0.15);
  });

  it('shakes and sways when it is bent, more the worse it is, and still hangs where it was left', async () => {
    let calmer = { shake: 0, sway: 0 };
    for (const condition of [1, 0.5, 0.15]) {
      const lab = await startLab({ height: 15 });
      lab.craft.condition = condition;
      lab.fly(4);
      const { x, z } = lab.body.p;
      let [left, right, away] = [9, -9, 0];
      lab.fly(25, {}, () => {
        left = Math.min(left, lab.craft.read.roll);
        right = Math.max(right, lab.craft.read.roll);
        away = Math.max(away, Math.hypot(lab.body.p.x - x, lab.body.p.z - z));
      });
      const now = { shake: lab.craft.read.shake, sway: (right - left) * 57.3 };
      expect(now.shake).toBeGreaterThan(calmer.shake + 0.02);
      expect(now.sway).toBeGreaterThan(calmer.sway);
      expect(now.sway).toBeLessThan(12);
      expect(away).toBeLessThan(1.5);
      calmer = now;
    }
    expect(calmer.sway).toBeGreaterThan(3);
  });

  it('uses fuel at a believable rate', async () => {
    const lab = await startLab({ height: 60, fuel: 400 });
    const before = lab.craft.fuel;
    lab.fly(60, { pitch: 0.4 });
    const perHour = (before - lab.craft.fuel) * 60;
    expect(perHour).toBeGreaterThan(300);
    expect(perHour).toBeLessThan(1100);
  });
});
