/** Whether the guard on Six Arch knows who that was. */
import { beforeAll, describe, expect, it } from 'vitest';
import { headingToQuat, vec3, type SimFeature, type Simulation } from '#kernel/index.ts';
import { RIVER_LINE } from '#world/river.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Body, placeBody } from '#features/physics/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow } from '../../../tests/support/journey.ts';
import { BRIDGE } from './bridge.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** Along the river from well below the bridge to well above it, this high over the water. Says what the guard made of it. */
const past = async (o: {
  hour: number;
  high: number;
  lit?: boolean;
  /** Metres behind the bridge at which the lights go on again. */
  lights?: number;
}): Promise<string[]> => {
  const sim: Simulation = await startSim(features);
  sim.send('clock:pass', { until: o.hour });
  hoverAt(sim, -880, 1080, 40);
  sim.advance(0.6);
  if (o.lit === false) sim.send('lights:switch', {});
  sim.advance(0.3);
  const log = follow(sim);
  const { entity } = playerCraft(sim.world)!;
  const body = sim.world.need(entity, Body);
  const line = RIVER_LINE.filter((p) => Math.hypot(p.x - BRIDGE.x, p.z - BRIDGE.z) < 640);
  if (line[0]!.x > line.at(-1)!.x) line.reverse();
  let on = false;
  for (const p of line) {
    if (
      o.lights !== undefined &&
      !on &&
      p.x > BRIDGE.x &&
      Math.hypot(p.x - BRIDGE.x, p.z - BRIDGE.z) > o.lights
    ) {
      sim.send('lights:switch', {});
      on = true;
    }
    placeBody(body, vec3(p.x, p.level + o.high, p.z), headingToQuat(1));
    sim.advance(0.27);
  }
  expect(log.some((e) => e.type === 'flight:crash')).toBe(false);
  return log
    .filter((e) => e.type.startsWith('narrows:'))
    .map((e) =>
      e.type === 'narrows:seen'
        ? `seen ${e.data.dark ? 'dark' : 'day'}`
        : `slipped ${e.data.under ? 'under' : 'over'}`,
    );
};

describe('the guard on Six Arch', () => {
  it('knows you by day, whatever your lights do', async () => {
    expect(await past({ hour: 12, high: 95 })).toEqual(['seen day']);
    expect(await past({ hour: 12, high: 95, lit: false })).toEqual(['seen day']);
  });

  it('knows you by your lights in the dark, and without them only if you come close', async () => {
    expect(await past({ hour: 22, high: 130 })).toEqual(['seen dark']);
    expect(await past({ hour: 22, high: 130, lit: false })).toEqual(['slipped over']);
    // At the height of the road, a stone’s throw from her.
    expect(await past({ hour: 22, high: 48, lit: false })).toEqual(['seen dark']);
  });

  it('does not see what goes under the bridge', async () => {
    expect(await past({ hour: 22, high: 14, lit: false })).toEqual(['slipped under']);
  });

  it('sees no further into fog than anybody else', async () => {
    const seen = async (metres: number, fog: number): Promise<boolean> => {
      const sim = await startSim(features);
      sim.send('clock:pass', { until: 6.5 });
      sim.send('fog:hold', { deep: fog });
      sim.advance(1);
      const log = follow(sim);
      const p = RIVER_LINE.filter((q) => q.x < BRIDGE.x).reduce((a, q) => {
        const off = (r: typeof q): number => Math.abs(Math.hypot(r.x - BRIDGE.x, r.z - BRIDGE.z) - metres);
        return off(q) < off(a) ? q : a;
      });
      // As high as she stands, down the gorge.
      const { entity } = playerCraft(sim.world)!;
      hoverAt(sim, p.x, p.z, 60);
      placeBody(sim.world.need(entity, Body), vec3(p.x, BRIDGE.deck + 8, p.z), headingToQuat(1));
      sim.advance(0.6);
      return log.some((e) => e.type === 'narrows:seen');
    };
    expect([await seen(300, 0), await seen(300, 70), await seen(90, 70)]).toEqual([true, false, true]);
  });

  it('sees a light that goes on too early', async () => {
    expect(await past({ hour: 22, high: 130, lit: false, lights: 150 })).toEqual([
      'slipped over',
      'seen dark',
    ]);
  });
});
