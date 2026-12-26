/** The wind in the real valley: through the gorge, over the fields, and with hands off the stick. */
import { beforeAll, describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body } from '#features/physics/api.ts';
import { vec3, type SimFeature, type Simulation, type Vec3 } from '#kernel/index.ts';
import { RIVER_LINE } from '#world/river.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { flowAt, UP, valleyWind, Weather, windAt, type Wind } from './api.ts';

let features: SimFeature[];
let sim: Simulation;
beforeAll(async () => {
  features = await allFeatures();
  sim = await startSim(features);
});

/** A spot this many metres above the ground. */
const over = (x: number, z: number, height: number): Vec3 =>
  vec3(x, sim.world.use(Ground).height(x, z) + height, z);

/** Along the river through the narrow part, from below the bridge to above it. */
const gorge = (): { at: Vec3; dx: number; dz: number }[] =>
  RIVER_LINE.filter((p) => p.x > -330 && p.x < 20 && p.z > 0 && p.z < 330).map((p) => ({
    at: vec3(p.x, p.level + 30, p.z),
    dx: p.dx,
    dz: p.dz,
  }));
const FIELDS = [
  [-980, 1600],
  [-1370, 1650],
  [1300, -700],
  [1092, -790],
] as const;

describe('wind in the valley', () => {
  it('follows the river through the gorge, and is much stronger there than over the fields', () => {
    const s = sim.world.state(Weather);
    const ground = sim.world.use(Ground);
    const spots = gorge();
    expect(spots.length).toBeGreaterThan(15);
    const inside = spots.map(({ at, dx, dz }) => {
      const f = flowAt(s, ground, at);
      return { gain: f.gain, along: Math.abs(f.x * dx + f.z * dz) / Math.hypot(dx, dz) };
    });
    const mean = (n: number[]): number => n.reduce((a, b) => a + b, 0) / n.length;
    // Within about 25 degrees of the way the river runs.
    expect(mean(inside.map((f) => f.along))).toBeGreaterThan(0.9);
    const outside = FIELDS.map(([x, z]) => flowAt(s, ground, over(x, z, 30)).gain);
    expect(mean(inside.map((f) => f.gain))).toBeGreaterThan(1.6 * mean(outside));
  });

  it('blows up the valley by day, dies in the evening and runs back down at night', () => {
    const at = (hour: number): { up: number; wind: number } => {
      const w: Wind = valleyWind({ toward: 0, wind: 0 }, { toward: UP, wind: 4.2 }, hour);
      return { up: w.wind * Math.cos(w.toward - UP), wind: w.wind };
    };
    expect(at(13).up).toBeGreaterThan(4);
    expect(at(22).up).toBeLessThan(-1.5);
    expect(at(4).up).toBeLessThan(-1.5);
    let calm = Infinity;
    for (let h = 17; h < 20; h += 0.02) calm = Math.min(calm, at(h).wind);
    expect(calm).toBeLessThan(0.1);
    // The first morning is as it has always been.
    expect(at(8.687).up).toBeCloseTo(4.2, 5);
  });

  it('is another wind above the hills, and there is no edge between the two', () => {
    const s = sim.world.state(Weather);
    const was = { toward: s.toward, wind: s.wind };
    Object.assign(s, { toward: UP + Math.PI, wind: 3 });
    const at = (up: number): number => {
      const w = windAt(vec3(), sim.world, over(-980, 1600, up));
      return w.x * Math.sin(UP) - w.z * Math.cos(UP);
    };
    expect(at(40)).toBeLessThan(-1);
    expect(at(450)).toBeGreaterThan(2);
    for (let up = 40; up < 450; up += 2) expect(Math.abs(at(up + 2) - at(up))).toBeLessThan(0.3);
    Object.assign(s, was);
  });

  it('is the same air a step further on, also after hours of play', () => {
    const s = sim.world.state(Weather);
    const { at } = gorge()[8]!;
    const here = vec3();
    const there = vec3();
    const step = (): number => {
      let most = 0;
      for (let d = 0; d < 60; d++) {
        const p = vec3(at.x + d * 0.7, at.y, at.z - d * 0.7);
        windAt(here, sim.world, p);
        windAt(there, sim.world, vec3(p.x + 0.7, p.y, p.z - 0.7));
        most = Math.max(most, Math.hypot(there.x - here.x, there.y - here.y, there.z - here.z));
      }
      return most;
    };
    const fresh = step();
    s.drift = { x: 61_000, z: -43_000, since: sim.world.time };
    const late = step();
    s.drift = { x: 0, z: 0, since: 0 };
    expect(fresh).toBeLessThan(0.8);
    expect(late).toBeLessThan(0.8);
  });

  it('rocks a helicopter in the gorge that nobody holds, and does not carry it off', async () => {
    const own = await startSim(features);
    const swing = (x: number, z: number, height: number): { roll: number; away: number; hurt: boolean } => {
      hoverAt(own, x, z, height, 0.9, 0);
      const { entity, craft } = playerCraft(own.world)!;
      const { p } = own.world.need(entity, Body);
      own.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
      own.advance(6);
      const from = { ...p };
      let [low, high, away] = [Infinity, -Infinity, 0];
      for (let t = 0; t < 25; t += 0.1) {
        own.advance(0.1);
        low = Math.min(low, craft.read.roll);
        high = Math.max(high, craft.read.roll);
        away = Math.max(away, Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z));
      }
      return { roll: ((high - low) * 180) / Math.PI, away, hurt: craft.condition < 1 };
    };
    const field = swing(-980, 1600, 20);
    const gap = swing(-160, 62, 35);
    expect(gap.roll).toBeGreaterThan(2 * field.roll);
    expect(gap.away).toBeLessThan(2.5);
    expect(gap.hurt).toBe(false);
    expect(field.away).toBeLessThan(1);
  }, 60_000);
});
