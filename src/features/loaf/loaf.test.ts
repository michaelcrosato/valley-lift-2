/** A loaf for Dagny: put into your helicopter in Sorrel, and warm only if you fly straight home with it. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation, World } from '#kernel/index.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { rushing } from '#features/clock/api.ts';
import { crash, playerCraft } from '#features/flight/api.ts';
import { findPerson } from '#features/people/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { Loaf, WARM, type Whereabouts } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const at = (world: World): Whereabouts => world.state(Loaf).at;
const until = (sim: Simulation, done: () => boolean, most: number): void => {
  for (let t = 0; !done(); t += 0.25) {
    if (t > most) throw new Error(`Nothing after ${most} s`);
    sim.advance(0.25);
  }
};
const inSorrel = (sim: Simulation): void => parkAt(sim, 1120, -930, (200 * Math.PI) / 180);
const atHome = (sim: Simulation): void => parkAt(sim, -880, 1080, 0.78);
const hours = (log: readonly Happened[]): number =>
  (log.find((e) => e.type === 'loaf:taken')!.data as { hours: number }).hours;
const busy = (world: World): (string | null)[] =>
  ['tilda', 'dagny'].map((who) => findPerson(world, who)!.busy).filter((by) => by === 'loaf');

/** The second morning, with bread at the hatch and your helicopter beside it. */
const morning = async (): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, 7.8, ['emil.radio', 'sorrel.flour']);
  inSorrel(sim);
  return sim;
};
const aboard = async (): Promise<Simulation> => {
  const sim = await morning();
  until(sim, () => at(sim.world) === 'aboard', 90);
  return sim;
};

describe('a loaf for Dagny', () => {
  it('is warm when the autopilot comes home with it from an everyday job', async () => {
    const sim = await startSim(features);
    storySoFar(sim, 6.9, ['emil.radio', 'sorrel.flour', 'sorrel.pump']);
    const log = follow(sim);
    play(sim, () => at(sim.world) === 'table');
    expect(hours(log)).toBeLessThan(WARM);
    // With a little to spare for somebody who does not fly like a machine, and not so much that it could never get cold.
    expect(WARM / hours(log)).toBeGreaterThan(1.12);
    expect(WARM / hours(log)).toBeLessThan(1.4);
    expect(busy(sim.world)).toEqual([]);
  });

  it('is brought to your door by Tilda, who has her own from the hatch afterwards', async () => {
    const sim = await aboard();
    const { world } = sim;
    sim.advance(8);
    expect(busy(world)).toEqual([]);
    expect(playerCraft(world)!.craft.doors.loaf).toBeFalsy();
    until(sim, () => findPerson(world, 'tilda')!.holds?.own === true, 120);
    // There is one a day, however long you stay.
    expect(at(world)).toBe('aboard');
  });

  it('has gone cold when you take your time, and Dagny says so', async () => {
    const sim = await aboard();
    const { world } = sim;
    const ear = await Ear.on(sim);
    sim.send('clock:pass', { until: 11.5 });
    sim.advance(0.2);
    while (rushing(world)) sim.advance(0.1);
    const log = follow(sim);
    atHome(sim);
    for (let t = 0; t < 30 && at(world) !== 'table'; t += 0.1) {
      sim.advance(0.1);
      ear.frame(0.1);
    }
    expect(at(world)).toBe('table');
    expect(hours(log)).toBeGreaterThan(WARM);
    expect(ear.heard.map((h) => h.id)).toContain('loaf.cold');
    expect(ear.heard.map((h) => h.id)).not.toContain('loaf.warm');
  });

  it('stays behind when you leave without it, and is not lost on her', async () => {
    const sim = await morning();
    const { world } = sim;
    const log = follow(sim);
    until(sim, () => at(world) === 'comes', 90);
    // She calls out that she is coming, as long as somebody is there to wait for her.
    expect(log.map((e) => e.type)).toContain('loaf:comes');
    atHome(sim);
    sim.advance(1);
    expect(log.map((e) => e.type)).toContain('loaf:missed');
    expect(at(world)).toBe('none');
    expect(findPerson(world, 'tilda')!.holds?.own).toBe(true);
    expect(busy(world)).toEqual([]);
  });

  it('is not held up to you for ever if you only hang about up there', async () => {
    const sim = await morning();
    const { world } = sim;
    const ear = await Ear.on(sim);
    const log = follow(sim);
    const hang = (seconds: number, done = (): boolean => false): void => {
      for (let t = 0; t < seconds && !done(); t += 0.25) {
        hoverAt(sim, 1120, -930, 35);
        sim.advance(0.25);
        ear.frame(0.25);
      }
    };
    hang(120, () => world.state(Loaf).waits > 0);
    expect(at(world)).toBe('comes');
    hang(30);
    expect(ear.heard.some((h) => h.id.startsWith('loaf.waits'))).toBe(true);
    hang(30);
    expect([at(world), busy(world)]).toEqual(['none', []]);
    // It is you who did not come, so nobody tells you off for having left without it.
    atHome(sim);
    sim.advance(1);
    expect(log.map((e) => e.type)).not.toContain('loaf:missed');
  });

  it('is lost with the helicopter, and nobody goes on waiting for it', async () => {
    const sim = await aboard();
    const { world } = sim;
    const log = follow(sim);
    const { entity, craft } = playerCraft(world)!;
    crash(world, entity, craft, 'ground');
    sim.advance(1);
    expect(log.map((e) => e.type)).toContain('loaf:lost');
    expect(at(world)).toBe('none');
    expect(busy(world)).toEqual([]);
  });
});
