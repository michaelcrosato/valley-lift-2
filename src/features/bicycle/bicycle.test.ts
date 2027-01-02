/** A bicycle for somebody on a bridge where nobody can land: from the yes in the camp to the bell. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { crash, Guide, playerCraft } from '#features/flight/api.ts';
import { GIVEN, Jobs } from '#features/jobs/api.ts';
import { inBridge, ROAD, toBridge } from '#features/narrows/api.ts';
import { BRIDGE, POST } from '#features/narrows/bridge.ts';
import { findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { Bicycle, BICYCLE } from './api.ts';
import { far, mark, poseNow } from './work.ts';

const DONE = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats', 'wire-gap', 'casper.home'];
let features: SimFeature[];
const saved = new Map<string, SaveData>();
let whole: { sim: Simulation; log: Happened[] };

const active = (world: World): string | undefined => world.state(Jobs).active?.stage;
const total = (world: World): number | undefined =>
  world.state(Jobs).done.find((d) => d.about === BICYCLE)?.total;
const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
const wait = (sim: Simulation, seconds: number, done = (): boolean => false): void => {
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
  for (let i = 0; i < seconds * 4 && !done(); i++) sim.advance(0.25);
};
const fly = (sim: Simulation, goal: Autopilot['goal'], done: () => boolean, most = 60): void => {
  const pilot = new Autopilot(byCommand(sim));
  pilot.goal = goal;
  for (let i = 0; i < most * 20 && !done(); i++) {
    pilot.fly();
    sim.advance(0.05);
  }
  expect(done()).toBe(true);
};
const at = (log: readonly Happened[], type: string): number => log.find((e) => e.type === type)?.time ?? NaN;
/** To the last of the gorge, on her side, without the two minutes before it. */
const skip = (sim: Simulation): void => {
  const { x, z } = inBridge(60, -40);
  hoverAt(sim, x, z, 45, BRIDGE.heading - 1.2, 10);
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await startSim(features);
  const { world } = sim;
  sim.advance(1);
  storySoFar(sim, 9, DONE);
  const log = follow(sim);
  play(sim, () => world.state(Jobs).offer?.about === BICYCLE, 120);
  keep(sim, 'offer');
  play(sim, () => world.state(Bicycle).his.does === 'lines', 240);
  keep(sim, 'wheels');
  play(sim, () => active(world) === 'fly', 60);
  keep(sim, 'fly');
  play(sim, () => active(world) === 'hold', 240);
  keep(sim, 'hold');
  play(sim, () => active(world) === GIVEN, 60);
  keep(sim, 'given');
  play(sim, () => total(world) !== undefined, 300);
  // And until she is back with her soup.
  play(sim, () => world.state(Bicycle).hers.does === 'done', 60);
  whole = { sim, log: [...log] };
}, 60_000);

describe('a bicycle for Ylva', () => {
  it('gets there, in one go, and is paid for out of a jar', () => {
    const { sim, log } = whole;
    const { world } = sim;
    expect(log.filter((e) => e.type === 'flight:crash')).toEqual([]);
    expect(total(world)).toBe(180 + 60);
    const order = ['accepted', 'up', 'perched', 'strap', 'given', 'bell', 'paid'].map((t) =>
      at(log, `${t === 'accepted' || t === 'paid' ? 'jobs' : 'bicycle'}:${t}`),
    );
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(log.filter((e) => e.type === 'bicycle:perched')).toHaveLength(1);
    expect(log.filter((e) => e.type === 'bicycle:bell')).toHaveLength(2);
    // Nobody makes you wait for long, in the town or on the wall.
    const landed = log.find((e) => e.type === 'flight:touchdown' && e.time > at(log, 'jobs:accepted'))!.time;
    expect(at(log, 'bicycle:up') - landed).toBeLessThan(35);
    expect(at(log, 'bicycle:given') - at(log, 'bicycle:perched')).toBeLessThan(20);

    // It stands on her side of the wall, and she is back with her soup.
    const s = world.state(Bicycle);
    expect(s).toMatchObject({ at: 'down', hers: { does: 'done' } });
    expect(toBridge(s.stood!.x, s.stood!.z).x).toBeLessThan(3.35);
    expect(s.stood!.y).toBe(ROAD);
    const ylva = findPerson(world, 'ylva')!;
    expect(far(ylva, POST)).toBeLessThan(0.4);
    expect(ylva).toMatchObject({ busy: null, works: null, hand: null });
    const casper = findPerson(world, 'casper')!;
    expect(casper).toMatchObject({ busy: null, works: null, hand: null });
    expect(playerCraft(world)!.craft.loads['bicycle']?.kg).toBe(0);
    expect(world.has(playerCraft(world)!.entity, Guide)).toBe(false);
  });

  it('says what there is to say', () => {
    const { world } = whole.sim;
    for (const id of ['offer', 'take', 'here', 'on', 'up', 'why', 'seen', 'come', 'perched', 'strap'])
      expect([id, said(`bicycle.${id}`)(world)]).toEqual([id, true]);
    for (const id of ['given', 'bell', 'paid'])
      expect([id, said(`bicycle.${id}`)(world)]).toEqual([id, true]);
  });

  it('never jumps, and never leaves the ground without somebody who holds it', async () => {
    const sim = await from('offer');
    const { world } = sim;
    let last = poseNow(world)!;
    let most = 0;
    let turn = 0;
    const step = (): boolean => {
      const now = poseNow(world)!;
      most = Math.max(most, Math.hypot(now.p.x - last.p.x, now.p.y - last.p.y, now.p.z - last.p.z));
      turn = Math.max(
        turn,
        2 *
          Math.acos(
            Math.min(
              1,
              Math.abs(now.q.x * last.q.x + now.q.y * last.q.y + now.q.z * last.q.z + now.q.w * last.q.w),
            ),
          ),
      );
      last = now;
      return active(world) === 'fly';
    };
    play(sim, step, 240);
    // In a twentieth of a second.
    expect(most).toBeLessThan(0.3);
    expect(turn).toBeLessThan(0.5);
  });

  it('waits where it is if you leave too early, and comes along when you are back', async () => {
    const sim = await from('wheels');
    const { world } = sim;
    const town = playerCraft(world)!;
    fly(
      sim,
      { x: world.need(town.entity, Body).p.x + 120, z: 0, land: false },
      () => world.state(Bicycle).at === 'stands',
    );
    expect(findPerson(world, 'casper')!.busy).toBe('bicycle');
    expect(active(world)).toBe('fetch');
    play(sim, () => active(world) === 'fly', 120);
    expect(town.craft.loads['bicycle']?.kg).toBe(14);
  });

  it('comes off the wall with one strap undone, and she has it open when you are there again', async () => {
    const sim = await from('hold');
    const { world } = sim;
    const s = world.state(Bicycle);
    const log = follow(sim);
    play(sim, () => s.undone > 0.6, 30);
    const { x, z } = inBridge(20, -48);
    fly(sim, { x, z, heading: BRIDGE.heading, land: false }, () => log.some((e) => e.type === 'bicycle:off'));
    const { undone } = s;
    wait(sim, 3);
    expect(s.undone).toBe(undone);
    expect(findPerson(world, 'ylva')!.works).toBeNull();
    play(sim, () => active(world) === GIVEN, 120);
    expect(log.filter((e) => e.type === 'bicycle:strap')).toHaveLength(1);
    // That was not in one go.
    play(sim, () => total(world) !== undefined, 300);
    expect(total(world)).toBe(180);
  });

  it('knows which skid is which', async () => {
    const sim = await from('fly');
    const { world } = sim;
    skip(sim);
    const log = follow(sim);
    // The other way round, with the bicycle over the river.
    const goal = { ...mark, heading: mark.heading + Math.PI, land: false, perch: 102.1 };
    fly(sim, goal, () => log.some((e) => e.type === 'bicycle:wrong'), 90);
    wait(sim, 4);
    expect(said('bicycle.wrong')(world)).toBe(true);
    expect(world.state(Bicycle).undone).toBe(0);
    play(sim, () => active(world) === GIVEN, 120);
  });

  it('does not want a helicopter on the road', async () => {
    const sim = await from('fly');
    const { world } = sim;
    skip(sim);
    const { x, z } = inBridge(-0.3, -50);
    fly(sim, { x, z, heading: BRIDGE.heading, land: true }, () => playerCraft(world)!.craft.read.landed, 90);
    wait(sim, 6);
    expect(said('bicycle.road')(world)).toBe(true);
    expect(active(world)).toBe('fly');
  });

  it('is built again when it is lost, and stays aboard when you only change your mind', async () => {
    const sim = await from('fly');
    const { world } = sim;
    fly(sim, { x: 0, z: 0, land: false }, () => playerCraft(world)!.craft.read.height > 20);
    sim.send('jobs:drop', {});
    sim.advance(1);
    expect(world.state(Bicycle).at).toBe('aboard');
    play(sim, () => world.state(Jobs).offer?.about === BICYCLE, 400);
    sim.send('jobs:accept', {});
    sim.advance(1);
    // Straight to the bridge with it.
    expect(active(world)).toBe('fly');
    fly(sim, { x: 0, z: 0, land: false }, () => playerCraft(world)!.craft.read.height > 20);
    const { entity, craft } = playerCraft(world)!;
    crash(world, entity, craft, 'ground');
    sim.advance(10);
    expect(world.state(Jobs).active).toBeNull();
    expect(world.state(Bicycle).lost).toBe(1);
    expect(said('bicycle.crash')(world)).toBe(true);
    play(sim, () => world.state(Bicycle).at === 'stands', 60);
    expect(world.state(Bicycle)).toMatchObject({ broken: false, undone: 0 });
  });
});
