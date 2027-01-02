/** What people do when it is late: they sleep, unless a helicopter wakes them. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation, World } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { Ground } from '#features/ground/api.ts';
import { PLACES } from '#features/places/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { doorOf, findPerson, homeOf, indoors, type PersonData } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const TOWN = ['tilda', 'hedda', 'oleg', 'yara'] as const;
const town = (world: World): PersonData[] => TOWN.map((who) => findPerson(world, who)!);
const away = (p: PersonData, q: { x: number; z: number }): number => Math.hypot(p.x - q.x, p.z - q.z);
const at = async (hour: number): Promise<Simulation> => {
  const sim = await startSim(features);
  sim.send('clock:pass', { until: hour });
  sim.advance(1);
  return sim;
};

describe('people at night', () => {
  it('are in bed when it is late, and up again in the morning', async () => {
    const sim = await at(23);
    for (const p of town(sim.world)) expect([p.who, indoors(sim.world, p)]).toEqual([p.who, true]);
    // Somebody has to listen to the radio.
    expect(indoors(sim.world, findPerson(sim.world, 'dagny')!)).toBe(false);
    sim.send('clock:pass', { until: 8 });
    sim.advance(1);
    for (const p of town(sim.world)) {
      expect(indoors(sim.world, p)).toBe(false);
      expect(away(p, homeOf(sim.world, p)!)).toBeLessThan(0.5);
    }
  });

  it('go to bed by themselves, not all at once, and never through a wall', async () => {
    const sim = await at(20.2);
    const { world } = sim;
    const doors = new Map(town(world).map((p) => [p.who, doorOf(world, p, homeOf(world, p, 'bed')!)!]));
    const closest = new Map<string, number>();
    const when: number[] = [];
    const out = new Set<string>(TOWN);
    for (let t = 0; t < 260 && out.size > 0; t += 0.1) {
      sim.advance(0.1);
      for (const p of town(world)) {
        closest.set(p.who, Math.min(closest.get(p.who) ?? Infinity, away(p, doors.get(p.who)!)));
        if (out.has(p.who) && indoors(world, p)) {
          out.delete(p.who);
          when.push(world.time);
        }
      }
    }
    expect([...out]).toEqual([]);
    for (const who of TOWN) expect([who, closest.get(who)! < 0.3]).toEqual([who, true]);
    expect(Math.max(...when) - Math.min(...when)).toBeGreaterThan(20);
  });

  it('come out when a helicopter does, and go back to bed when it has gone', async () => {
    const sim = await at(23.5);
    const { world } = sim;
    const { x, z } = world.define(PLACES, 'sorrel');
    const stay = (px: number, pz: number, seconds: number): void => {
      // High enough to blow nobody about.
      for (let t = 0; t < seconds; t++) {
        hoverAt(sim, px, pz, 30);
        sim.advance(1);
      }
    };
    stay(x, z, 45);
    for (const p of town(world)) {
      expect([p.who, indoors(world, p)]).toEqual([p.who, false]);
      expect(away(p, homeOf(world, p, 'meet')!)).toBeLessThan(0.6);
    }
    expect(world.use(Ground).height(x + 1500, z)).toBeGreaterThan(0);
    stay(x + 1500, z, 60);
    for (const p of town(world)) expect([p.who, indoors(world, p)]).toEqual([p.who, true]);
  });
});
