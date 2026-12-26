/** Finding a place in the fog by the noise somebody makes there. */
import { beforeAll, describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { rushing } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { findPerson, indoors } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import type { GameEvents, SimFeature, Simulation } from '#kernel/index.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { Earshot, gapAt } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const fog = (sim: Simulation, deep = 44): void => {
  sim.send('fog:hold', { deep });
  sim.advance(0.5);
};
/**
 * What happens within some time to whoever is so many metres to the south of a place, going towards it at so many metres a
 * second, or away from it if that is less than nothing.
 */
const from = (sim: Simulation, place: string, metres: number, speed: number, seconds: number): Happened[] => {
  const p = sim.world.define(PLACES, place);
  hoverAt(sim, p.x, p.z + metres, 55, speed < 0 ? Math.PI : 0, Math.abs(speed));
  sim.send('flight:stick', { pitch: speed === 0 ? 0 : 0.5, roll: 0, yaw: 0, climb: 0 });
  const log = follow(sim);
  sim.advance(seconds);
  return [...log];
};
const of = <K extends keyof GameEvents>(log: Happened[], type: K): { time: number; data: GameEvents[K] }[] =>
  log.filter((e) => e.type === type) as never;
const gaps = (log: Happened[]): number[] => {
  const t = of(log, 'earshot:blow').map((e) => e.time);
  return t.slice(1).map((v, i) => v - t[i]!);
};
const mean = (x: readonly number[]): number => x.reduce((a, v) => a + v, 0) / x.length;

describe('somebody who is heard in the fog', () => {
  it('strikes quicker the closer one is, and says by that how far it is', () => {
    let last = 0;
    for (const metres of [5, 20, 60, 150, 300, 600, 900]) {
      const gap = gapAt('pan', metres);
      expect(gap).toBeGreaterThanOrEqual(last);
      last = gap;
    }
    // One can tell a hundred metres from three hundred without counting.
    expect(gapAt('pan', 300) / gapAt('pan', 100)).toBeGreaterThan(1.5);
    // Nobody pulls a rope as fast as they beat a pan.
    expect(gapAt('bell', 0)).toBeGreaterThan(2 * gapAt('pan', 0));
  });

  it('is Dagny with a pan at the camp, from when she hears it come until it stands on the pad', async () => {
    const sim = await startSim(features);
    fog(sim);
    // Nothing for whoever took off there and is still about.
    expect(of(from(sim, 'larkspur', 60, 0, 6), 'earshot:blow')).toHaveLength(0);
    from(sim, 'larkspur', 1000, 0, 1);

    const far = from(sim, 'larkspur', 700, 28, 7);
    expect(of(far, 'earshot:begin')).toMatchObject([{ data: { place: 'larkspur', who: 'dagny' } }]);
    const near = from(sim, 'larkspur', 8, 0, 6);
    expect(mean(gaps(far))).toBeGreaterThan(3 * mean(gaps(near)));
    expect(of(near, 'earshot:over')).toHaveLength(1);
    const at = of(near, 'earshot:blow')[0]!.data;
    const pad = sim.world.define(PLACES, 'larkspur');
    expect(Math.hypot(at.x - pad.x, at.z - pad.z)).toBeLessThan(16);
    expect(findPerson(sim.world, 'dagny')).toMatchObject({ busy: 'earshot', tool: 'ladle' });

    hoverAt(sim, pad.x, pad.z, 0.2, pad.heading);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: -0.5 });
    const down = follow(sim);
    sim.advance(4);
    expect(playerCraft(sim.world)!.craft.read.landed).toBe(true);
    expect(of(down, 'earshot:end')).toMatchObject([{ data: { why: 'down' } }]);
    expect(findPerson(sim.world, 'dagny')).toMatchObject({ busy: null, tool: null, hammer: null });
  });

  it('keeps quiet on a clear day, for whoever flies away, and once one can be seen', async () => {
    const sim = await startSim(features);
    from(sim, 'larkspur', 1000, 0, 1);
    expect(of(from(sim, 'larkspur', 500, 20, 6), 'earshot:blow')).toHaveLength(0);
    from(sim, 'larkspur', 1500, 0, 1);
    fog(sim);
    expect(of(from(sim, 'larkspur', 300, -25, 5), 'earshot:blow')).toHaveLength(0);

    // Over the camp the rotor blows a hole, and through that they see each other.
    const log = from(sim, 'larkspur', 0, 0, 30);
    expect(of(log, 'earshot:end')).toMatchObject([{ data: { why: 'seen' } }]);
    expect(sim.world.state(Earshot).calls).toEqual({});
  });

  it('has something said about it once, and the bell explained', async () => {
    const sim = await startSim(features);
    storySoFar(sim, 7);
    while (rushing(sim.world)) sim.advance(1);
    fog(sim);
    const ear = await Ear.on(sim);
    const wait = (seconds: number): void => {
      for (let t = 0; t < seconds; t += 0.05) {
        sim.advance(0.05);
        ear.frame(0.05);
      }
    };
    const p = sim.world.define(PLACES, 'sorrel');
    hoverAt(sim, p.x, p.z + 900, 60, 0, 25);
    sim.send('flight:stick', { pitch: 0.6, roll: 0, yaw: 0, climb: 0 });
    wait(24);
    hoverAt(sim, p.x, p.z + 9, 46);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
    wait(40);
    const lines = ear.heard.map((l) => l.id);
    expect(lines).toContain('sorrel.bell');
    expect(lines).toContain('sorrel.fog.seen');
    expect(new Set(lines).size).toBe(lines.length);
    for (const l of ear.heard) expect(l.read, l.id).toBeGreaterThan(0.95);
  });

  it('is Hedda in Sorrel, and Emil at the rope of the bell once he has mended the clock', async () => {
    for (const [who, strikes, done] of [
      ['hedda', 'pan', ['emil.radio', 'sorrel.flour']],
      ['emil', 'bell', ['emil.radio', 'sorrel.flour', 'sorrel.pump']],
    ] as const) {
      const sim = await startSim(features);
      storySoFar(sim, 7.2, done);
      while (rushing(sim.world)) sim.advance(1);
      sim.advance(1);
      fog(sim);
      const log = from(sim, 'sorrel', 600, 20, 26);
      expect(of(log, 'earshot:begin'), who).toMatchObject([{ data: { place: 'sorrel', who, strikes } }]);
      const p = findPerson(sim.world, who)!;
      expect(p.busy).toBe('earshot');
      expect(indoors(sim.world, p)).toBe(strikes === 'bell');
    }
  });
});
