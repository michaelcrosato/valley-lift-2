/** The job in which the weather is the problem: fifty hats, fifty-one haycocks, and rain on its way. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { Countryside, spoil } from '#features/countryside/api.ts';
import { Jobs, objective, workingOn } from '#features/jobs/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import { said } from '#features/talk/api.ts';
import { follow, play } from '../../../tests/support/journey.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Hay, HATS } from './api.ts';
import { ASIDE, far, heaps, rainGap, safe, SHEET, spotIn, stands } from './meadow.ts';
import { HOW_MANY } from './work.ts';

/** One flight from the camp to the pay, and the game as it was at certain moments of it. */
const saved = new Map<string, SaveData>();
let whole: { sim: Simulation; log: ReturnType<typeof follow>; dry: number };
let features: SimFeature[];

const DONE = ['emil.radio', 'sorrel.flour'];
const loaded = (sim: Simulation): boolean => workingOn(HATS, 'fly')(sim.world);
const paid = (sim: Simulation): boolean => sim.world.state(Jobs).done.some((d) => d.about === HATS);
const total = (sim: Simulation): number =>
  sim.world.state(Jobs).done.find((d) => d.about === HATS)?.total ?? NaN;
const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
/** Sits still, and lets the others get on with it. */
const wait = (sim: Simulation, seconds: number, done = (): boolean => false): void => {
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
  for (let i = 0; i < seconds && !done(); i++) sim.advance(1);
};
/** Straight to a spot in the meadow, as if the way there had been flown already. */
const landAt = (sim: Simulation, at: Parameters<typeof spotIn>[1]): void => {
  const { x, z, heading } = spotIn(sim.world, at);
  hoverAt(sim, x, z, 12, heading);
  const pilot = new Autopilot(byCommand(sim));
  pilot.goal = { x, z, land: true };
  for (let i = 0; i < 600 && !playerAt(sim.world)?.craft.read.landed; i++) {
    pilot.fly();
    sim.advance(0.05);
  }
  expect(playerAt(sim.world)?.craft.read.landed).toBe(true);
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await startSim(features);
  const log = follow(sim);
  const { world } = sim;
  storySoFar(sim, 12.6, DONE);
  play(sim, () => world.state(Jobs).offer?.about === HATS);
  keep(sim, 'offered');
  play(sim, () => loaded(sim));
  keep(sim, 'loaded');
  play(sim, () => world.state(Hay).stage === 'works');
  const { time } = world;
  play(sim, () => world.time > time + 9);
  keep(sim, 'works');
  play(sim, () => log.some((e) => e.type === 'hay:last'));
  keep(sim, 'last');
  play(sim, () => paid(sim));
  whole = { sim, log, dry: safe(world) };
});

describe('hats for Sorrel’s hay', () => {
  it('are one too few', async () => {
    const { world } = await startSim(features);
    expect(heaps(world)).toHaveLength(HOW_MANY + 1);
    // Whoever lands where the sheet is keeps all the hay standing.
    const sheet = spotIn(world, SHEET);
    for (const h of heaps(world)) expect(far(h, sheet)).toBeGreaterThan(24);
  });

  it('get there before the rain, and all of them pay', () => {
    const { sim, log, dry } = whole;
    const at = (type: string): number => log.find((e) => e.type === type)?.time ?? NaN;
    expect(dry).toBe(HOW_MANY + 1);
    expect(total(sim)).toBe(100 + 51 * 6 + 50);
    // There is time to look at it, and none to waste.
    expect(at('hay:over') - at('hay:begun')).toBeLessThan(110);
    expect(rainGap(sim.world)).toBeGreaterThan(200);
    expect(rainGap(sim.world)).toBeLessThan(1500);
    // Nobody has to wait for hats that somebody else runs about with.
    expect(at('hay:last') - at('hay:begun')).toBeLessThan(75);
    // It stood on the sheet, and had to hop off it.
    expect(log.find((e) => e.type === 'hay:last')?.data).toEqual({ onSheet: true });
    expect(said('hay.over.all')(sim.world)).toBe(true);
    expect(log.filter((e) => e.type === 'countryside:bared' || e.type === 'countryside:ruined')).toEqual([]);
  });

  it('keep the hay dry, and nothing else does', () => {
    const { world } = whole.sim;
    const { spoilt } = world.use(Countryside);
    for (let i = 0; i < 40 && (rainGap(world) ?? -1) > -400; i++) whole.sim.advance(10);
    expect(safe(world)).toBe(HOW_MANY + 1);
    expect(heaps(world).some((h) => spoilt[h.i])).toBe(false);
    // They have gone in from the rain, and put away what they had.
    expect(world.state(Hay).hands.every((h) => h.does === 'leaves')).toBe(true);
    for (const who of ['hedda', 'oleg', 'yara', 'emil']) expect(findPerson(world, who)?.holds).toBeNull();
  });

  it.each(['works', 'last'])(
    'are put on just as well when the game is loaded in between: %s',
    async (when) => {
      const sim = await from(when);
      play(sim, () => paid(sim), 200);
      expect(total(sim)).toBe(total(whole.sim));
    },
  );

  it('pay for what is dry when they come late, and for the way when they come too late', async () => {
    const late = await from('loaded');
    wait(late, 170);
    play(late, () => paid(late), 420);
    expect(total(late)).toBeLessThan(100 + 50 * 6);
    expect((total(late) - 100) % 6).toBe(0);

    const tooLate = await from('loaded');
    wait(tooLate, 330);
    play(tooLate, () => paid(tooLate), 420);
    expect(total(tooLate)).toBe(100);
    expect(said('hay.over.all')(tooLate.world)).toBe(false);
  });

  it('are taken from wherever it lands in the meadow, and the sheet is free then', async () => {
    const sim = await from('loaded');
    const log = follow(sim);
    landAt(sim, ASIDE);
    wait(sim, 130, () => paid(sim));
    expect(log.find((e) => e.type === 'hay:last')?.data).toEqual({ onSheet: false });
    expect(total(sim)).toBe(100 + 51 * 6 + 50);
  });

  it('wait in the helicopter when it leaves in between', async () => {
    const sim = await from('works');
    const { world } = sim;
    const before = world.state(Hay).aboard;
    expect(before).toBeGreaterThan(0);
    const pilot = new Autopilot(byCommand(sim));
    pilot.goal = { ...spotIn(world, SHEET), land: false };
    for (let i = 0; i < 280; i++) {
      pilot.fly();
      sim.advance(0.05);
    }
    const { hands, aboard } = world.state(Hay);
    expect(playerAt(world)?.craft.read.landed).toBe(false);
    expect(aboard + hands.reduce((sum, h) => sum + h.hats, 0) + safe(world)).toBe(HOW_MANY);
    expect(hands.some((h) => h.does === 'comes' || h.does === 'takes')).toBe(false);
    play(sim, () => paid(sim), 240);
    expect(total(sim)).toBe(100 + 51 * 6 + 50);
  });

  it('come out even when one haycock less stands there', async () => {
    const sim = await from('loaded');
    const { world } = sim;
    const [first] = heaps(world);
    world.use(Countryside).left[first!.i] = 0;
    expect(stands(world, first!)).toBe(false);
    landAt(sim, ASIDE);
    wait(sim, 130, () => paid(sim));
    expect(total(sim)).toBe(100 + 50 * 6);
    expect(world.state(Hay).sheet).toBe('grass');
    expect(said('hay.over.even')(world)).toBe(true);
  });

  it('are not needed for hay that is wet already', async () => {
    const sim = await from('loaded');
    const { world } = sim;
    for (const h of heaps(world).slice(0, 30)) spoil(world, h.i);
    landAt(sim, ASIDE);
    wait(sim, 130, () => paid(sim));
    expect(total(sim)).toBe(100 + 21 * 6);
  });

  it('are asked for again another day when you give up on them', async () => {
    const sim = await from('loaded');
    const { world } = sim;
    const offered = (): boolean => world.state(Jobs).offer?.about === HATS;
    sim.send('jobs:drop', {});
    wait(sim, 120);
    expect(offered()).toBe(false);
    // The next afternoon that begins dry, which need not be tomorrow’s.
    for (let day = 0; day < 8 && !offered(); day++) {
      sim.send('clock:pass', { until: 6.5 });
      wait(sim, 30);
      sim.send('clock:pass', { until: 12.4 });
      wait(sim, 60, offered);
    }
    expect(offered()).toBe(true);
    // Whatever the rain has spoilt is hay again by the time anybody looks.
    sim.send('jobs:accept', {});
    sim.advance(1);
    expect(heaps(world).filter((h) => stands(world, h))).toHaveLength(HOW_MANY + 1);
    expect(objective(world)?.text).toBeDefined();
  });

  it('are on offer in the afternoon of the first day', async () => {
    const sim = await startSim(features);
    storySoFar(sim, 13.4, DONE);
    play(sim, () => sim.world.state(Jobs).offer?.about === HATS, 60);
  });
});
