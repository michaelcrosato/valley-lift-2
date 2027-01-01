/** Five cows, a mountain, and a line. */
import { beforeAll, describe, expect, it } from 'vitest';
import { vec3, type SaveData, type SimFeature, type Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { daysLater, nextUp, storySoFar } from '#app/debug/story.ts';
import { ARNICA, Arnica, BASKET, RUNA } from '#features/arnica/api.ts';
import { hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { free, hookOn } from '#features/hook/api.ts';
import { finished, Jobs, quiet, type Slip } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { asleep, findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { placeBody } from '#features/physics/api.ts';
import { Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow } from '../../../tests/support/journey.ts';
import { Cows, DOWN, Herd, ORDER, Temper, type TemperData, type Who } from './api.ts';
import { nextOne } from './alp.ts';
import { COMMON, far, inFence } from './places.ts';
import { whereIs } from './meadows.ts';
import { slinged } from './sling.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const LATER = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', BASKET];
/** The flour has been up there for days, and so many are down already. */
const begin = async (hour: number, down: readonly Who[] = []): Promise<Simulation> => {
  const sim = await startSim(features);
  const { world } = sim;
  storySoFar(sim, 7, [...LATER, ...down.map(() => DOWN)]);
  // Tilda keeps quiet until she has told you about Casper.
  for (const id of ['arnica.radio', 'casper.told']) world.state(Talk).told[id] = { at: world.time };
  world.state(Cows).down.push(...down);
  daysLater(sim, 1, hour);
  nextUp(sim, DOWN);
  // And nobody else needs anything today.
  for (const job of world.state(Jobs).done)
    Object.assign(job, { hour: hoursAt(world) - ([DOWN, BASKET].includes(job.about) ? 40 : 0) });
  quiet(world, 1e6);
  sim.advance(2.5);
  return sim;
};
const fly = (sim: Simulation, ear: Ear, until: () => boolean, most: number): void => {
  const pilot = new Autopilot(byCommand(sim));
  const end = sim.world.time + most;
  while (!until()) {
    if (sim.world.time > end) throw new Error(`Nothing after ${most} s`);
    pilot.work();
    sim.advance(0.05);
    ear.frame(0.05);
  }
};

/** The one whose turn it is hangs under you, with the job in your pocket. */
const under = async (down: readonly Who[] = []): Promise<Simulation> => {
  const sim = await begin(7.7, down);
  const { world } = sim;
  quiet(world, 0);
  for (let i = 0; i < 2400 && !world.state(Jobs).offer; i++) sim.advance(0.1);
  expect(world.state(Jobs).offer?.about).toBe(DOWN);
  sim.send('jobs:accept', {});
  sim.advance(0.5);
  const one = slinged(world)!;
  const { x, z } = one.body.p;
  hoverAt(sim, x, z, 6.5, 0);
  expect(hookOn(world, playerCraft(world)!.entity, one.entity)).toBe(true);
  for (let i = 0; i < 300 && one.slung.low < 4; i++) {
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0.6 });
    sim.advance(0.1);
  }
  expect(one.slung.up).toBe(true);
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
  sim.advance(1);
  return sim;
};

describe('a cow for the valley', () => {
  it('comes down from her mountain, and all of her milk with her', async () => {
    const sim = await begin(7.7);
    const { world } = sim;
    expect(nextOne(world)).toBe('duchess');
    const ear = await Ear.on(sim);
    const log = follow(sim);
    quiet(world, 0);
    for (let i = 0; i < 2400 && !world.state(Jobs).offer; i++) {
      sim.advance(0.1);
      ear.frame(0.1);
    }
    expect(world.state(Jobs).offer?.about).toBe(DOWN);
    const one = slinged(world)!;
    expect(one.who).toBe('duchess');
    const t: TemperData = world.need(one.entity, Temper);
    expect(t.nerve).toBeLessThan(0.2);
    fly(sim, ear, () => world.state(Cows).hand !== null, 700);
    const { last } = world.state(Cows);
    expect(last).toMatchObject({ who: 'duchess', inside: true });
    expect(last!.milk).toBeGreaterThan(10);
    fly(sim, ear, () => finished(DOWN)(world), 400);
    for (let i = 0; i < 600; i++) {
      sim.advance(0.1);
      ear.frame(0.1);
    }
    expect(world.state(Cows)).toMatchObject({ down: ['duchess'], sling: null, hand: null });
    const b = world.use(Herd).all.get('duchess')!;
    expect(far(b, COMMON)).toBeLessThan(24);
    expect(findPerson(world, 'yara')?.busy).toBeNull();
    expect(findPerson(world, RUNA)?.busy).toBeNull();
    // Runa says goodbye to her and hears her bell all the way, and Tilda writes her down.
    const heard = ear.heard.map(({ id }) => id);
    for (const id of ['cows.call.1', 'cows.lifted.duchess', 'cows.down.duchess', 'cows.thanks.1'])
      expect(heard.join(' ')).toContain(id);
    const slip = log.find((e) => e.type === 'jobs:paid')!.data.slip as Slip;
    expect(slip.lines.map(({ text }) => text)).toEqual([
      'cows.slip.down',
      'cows.slip.milk',
      'cows.slip.fence',
    ]);
  }, 240_000);

  it('stays on the hook until she stands on the common', async () => {
    const sim = await under();
    const { world } = sim;
    const log = follow(sim);
    const one = slinged(world)!;
    const kept = (): unknown => log.findLast((e) => e.type === 'hook:kept')?.data.why;
    sim.send('hook:free', {});
    sim.advance(0.2);
    expect(kept()).toBe('cows.keeps.air');
    expect(one.slung.craft).not.toBeNull();

    // Nor on her mountain: nobody up there could hang her on again without a pole.
    for (let i = 0; i < 300 && !(one.slung.stood > 0.5); i++) {
      sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: -0.5 });
      sim.advance(0.1);
    }
    sim.send('hook:free', {});
    sim.advance(0.2);
    expect(kept()).toBe('cows.keeps.here');
    expect(one.slung.craft).not.toBeNull();
  }, 120_000);

  it('walks home again if her line tears somewhere else', async () => {
    const sim = await under();
    const { world } = sim;
    const log = follow(sim);
    const one = slinged(world)!;
    const at = world.define(PLACES, HOME);
    hoverAt(sim, at.x, at.z, 9);
    placeBody(one.body, vec3(at.x, world.use(Ground).top(at.x, at.z) + 0.2, at.z), one.body.q);
    free(world, one.entity, 'snapped');
    sim.advance(9);
    expect(log.find((e) => e.type === 'jobs:failed')?.data.why).toBe('lost');
    expect(world.state(Cows)).toMatchObject({ down: [], hand: null });
    // Nobody sees her go, but the next time anybody looks she is up there.
    const { x, z } = world.define(PLACES, 'sorrel');
    parkAt(sim, x, z);
    sim.advance(5);
    expect(far(whereIs(world, 'duchess')!, world.define(PLACES, ARNICA))).toBeLessThan(120);
  }, 120_000);

  it('is the same after a save, on the line and off it', async () => {
    const sim = await under();
    const { world } = sim;
    const t = world.need(slinged(world)!.entity, Temper);
    t.nerve = 0.7;
    sim.advance(0.5);
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const other = await startSim(features, { save: structuredClone(save) });
    expect(JSON.parse(JSON.stringify(other.save()))).toEqual(save);
    for (const s of [sim, other]) s.advance(2);
    const there = slinged(other.world)!;
    expect(there.who).toBe('duchess');
    expect(there.slung.up).toBe(true);
    expect(other.world.need(there.entity, Temper)).toEqual(t);
    expect(other.world.use(Herd).all.size).toBe(ORDER.length - 1);
  }, 120_000);

  it('has Runa after her, once all five of them are down', async () => {
    const sim = await begin(8);
    const { world } = sim;
    Object.assign(world.state(Cows), {
      down: [...ORDER],
      last: { who: 'pardon', hour: hoursAt(world) - 10, milk: 12, inside: true },
    });
    sim.advance(6);
    expect(world.state(Arnica).closed).toBe(true);
    const runa = findPerson(world, RUNA)!;
    expect(runa.lives).toMatchObject({ place: 'sorrel' });
    expect(far(runa, world.define(PLACES, 'sorrel'))).toBeLessThan(140);
    const { all } = world.use(Herd);
    expect(all.size).toBe(ORDER.length);
    for (const [who, b] of all) {
      expect(far(b, COMMON), who).toBeLessThan(40);
      expect(inFence(b), who).toBe(true);
    }
    // By day she is with them, and at night she has a bed.
    sim.advance(130);
    expect(far(runa, COMMON)).toBeLessThan(40);
    sim.send('clock:pass', { until: 23 });
    sim.advance(60);
    expect(asleep(world, RUNA)).toBe(true);
    expect(nextOne(world)).toBeUndefined();
  }, 120_000);
});
