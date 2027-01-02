/** The job in which a wire goes across the gap: from the yes in the camp to the pay, and what can go wrong on the way. */
import { beforeAll, describe, expect, it } from 'vitest';
import { dist3, set3, type SaveData, type SimFeature, type Simulation, type World } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { free, loadOf } from '#features/hook/api.ts';
import { Jobs, objective, workingOn } from '#features/jobs/api.ts';
import { BRACKETS, inBridge, onRoad, ROAD, toBridge } from '#features/narrows/api.ts';
import { BRIDGE, POST } from '#features/narrows/bridge.ts';
import { findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, play } from '../../../tests/support/journey.ts';
import { Wire, WIRE } from './api.ts';
import { bankOf, besideDrum, drumOf, far, inCamp, loose } from './drum.ts';
import { GAP } from './gap.ts';
import { DOWN } from './job.ts';
import { STAYS } from './work.ts';

const DONE = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats'];
let features: SimFeature[];
/** The game as it was at certain moments of one whole flight. */
const saved = new Map<string, SaveData>();
let whole: { sim: Simulation; log: ReturnType<typeof follow>; before: { front: number; sorrel: number } };

const stage = (sim: Simulation): string | undefined => sim.world.state(Jobs).active?.stage;
const total = (sim: Simulation): number | undefined =>
  sim.world.state(Jobs).done.find((d) => d.about === WIRE)?.total;
const paid = (sim: Simulation): boolean => total(sim) !== undefined;
const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
const wait = (sim: Simulation, seconds: number, done = (): boolean => false): void => {
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
  for (let i = 0; i < seconds * 2 && !done(); i++) sim.advance(0.5);
};
/** Flies there itself instead of where the job says, until something is true. */
const fly = (sim: Simulation, goal: Autopilot['goal'], done: () => boolean, most = 90): void => {
  const pilot = new Autopilot(byCommand(sim));
  pilot.goal = goal;
  for (let i = 0; i < most * 20 && !done(); i++) {
    pilot.fly();
    sim.advance(0.05);
  }
  expect(done()).toBe(true);
};
const bare = (world: World): boolean => loadOf(world, playerCraft(world)!.entity) === undefined;
/** Nobody has ever stood anywhere on the bridge but on its road. */
const watched = (sim: Simulation): (() => number) => {
  let least = Infinity;
  sim.listen(() => {
    for (const who of ['emil', 'ylva']) {
      const p = findPerson(sim.world, who);
      if (!p || p.aboard) continue;
      const { x, z } = toBridge(p.x, p.z);
      if (Math.abs(x) < 6 && Math.abs(z) < 60) least = Math.min(least, p.y ?? 0);
    }
  });
  return () => least;
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await startSim(features);
  const { world } = sim;
  sim.advance(1);
  storySoFar(sim, 8.6, DONE);
  const log = follow(sim);
  play(sim, () => world.state(Jobs).offer?.about === WIRE);
  const before = { front: standing(world, 'front'), sorrel: standing(world, 'sorrel') };
  for (const at of ['fly', 'tie', 'cross', 'given'])
    play(
      sim,
      () => {
        if (stage(sim) !== at) return false;
        keep(sim, at);
        return true;
      },
      200,
    );
  play(sim, () => paid(sim), 200);
  keep(sim, 'paid');
  whole = { sim, log: [...log], before };
});

describe('a wire for Six Arch', () => {
  it('goes across, and is paid for', () => {
    const { sim, log } = whole;
    const { world } = sim;
    const at = (type: string, who?: string): number =>
      log.find((e) => e.type === type && (who === undefined || e.data['who'] === who))?.time ?? NaN;
    // A drum that is still round, and what a table is worth.
    expect(total(sim)).toBe(540 + 90 + 15);
    const order = [
      at('jobs:accepted'),
      at('rig:on', 'dagny'),
      at('hook:lifted'),
      at('hook:freed'),
      at('people:left', 'emil'),
      at('wire:tied', 'emil'),
      at('rig:on', 'emil'),
      at('wire:tied', 'ylva'),
      at('jobs:paid'),
    ];
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // Nobody makes you wait for long.
    expect(at('rig:on', 'dagny') - at('jobs:accepted')).toBeLessThan(35);
    expect(at('rig:on', 'emil') - at('people:left', 'emil')).toBeLessThan(35);

    const { strung, clip, top } = world.state(Wire);
    expect(strung).toMatchObject({ tied: true, fast: true });
    expect(strung!.first).toEqual(BRACKETS.far.at);
    expect(strung!.last).toEqual(BRACKETS.hers.at);
    // It hangs in a gentle bow, and not down to the river.
    const apart = dist3(BRACKETS.far.at, BRACKETS.hers.at);
    expect(strung!.out - apart).toBeGreaterThan(0.02);
    expect(strung!.out - apart).toBeLessThan(0.4);
    expect(clip).toBe('off');
    // And she eats at a table again when you come home.
    expect(top.on).toBe('crates');

    // She is back at her post, and he has stayed where he can hold on to it.
    expect(far(findPerson(world, 'ylva')!, POST)).toBeLessThan(0.4);
    expect(findPerson(world, 'ylva')!.busy).toBeNull();
    expect(far(findPerson(world, 'emil')!, STAYS)).toBeLessThan(0.4);
    expect(bankOf(drumOf(world)!)).toBe('hers');
  });

  it('says what there is to say, and nobody talks about soup meanwhile', () => {
    const { sim, log } = whole;
    for (const id of ['offer', 'take', 'on', 'up', 'why', 'near', 'far', 'set', 'tied', 'go', 'down', 'paid'])
      expect([id, said(`wire.${id}`)(sim.world)]).toEqual([id, true]);
    const [yes, end] = ['jobs:accepted', 'jobs:paid'].map((t) => log.find((e) => e.type === t)!.time);
    const lines = log
      .filter((e) => e.type === 'radio:say' && e.time > yes! + 0.2 && e.time < end!)
      .map((e) => String(e.data['line']));
    expect(lines.filter((l) => l.startsWith('narrows.hello') || l.startsWith('emil.'))).toEqual([]);
  });

  it('is remembered by those who wanted to listen, and by those who did not want them to', async () => {
    const { sim, before } = whole;
    expect(standing(sim.world, 'front')).toBeLessThan(before.front);
    expect(standing(sim.world, 'sorrel')).toBeGreaterThan(before.sorrel);

    const [on, silent] = [await from('given'), await from('given')];
    for (const s of [on, silent]) {
      // She does not tie a knot under a helicopter.
      hoverAt(s, -300, 300, 40);
      wait(s, 60, () => s.world.state(Radio).question !== null);
    }
    on.send('radio:answer', { answer: 'on' });
    on.advance(0.5);
    expect(on.world.state(Wire).clip).toBe('on');
    expect(standing(on.world, 'front')).toBeGreaterThan(before.front);
    expect(standing(on.world, 'sorrel')).toBeLessThan(before.sorrel);
    // Nobody has to answer.
    wait(silent, 20);
    expect(silent.world.state(Wire).clip).toBe('river');
  });

  it.each(['fly', 'tie', 'cross', 'given'])('goes on in a saved game: %s', async (when) => {
    const sim = await from(when);
    const least = watched(sim);
    play(sim, () => paid(sim), 260);
    expect(total(sim)).toBe(total(whole.sim));
    expect(least()).toBeGreaterThan(ROAD - 0.1);
  });

  it('marks the same spot beside the drum while he turns it', async () => {
    const sim = await from('tie');
    const { world } = sim;
    const { p } = drumOf(world)!.body;
    const own = toBridge(p.x, p.z);
    let last = besideDrum(world)!;
    for (let i = 1; i < 60; i++) {
      // Some hand's breadths this way and that, and never off the side of the bridge.
      const aside = own.x - Math.sign(own.x) * 0.35 * Math.sin(i / 9) ** 2;
      Object.assign(p, inBridge(aside, own.z + 0.35 * Math.sin(i / 7)));
      const now = besideDrum(world)!;
      expect(far(now, last)).toBeLessThan(1);
      expect(now.heading).toBe(last.heading);
      last = now;
    }
  }, 60_000);

  it('waits until somebody is near enough to the drum', async () => {
    const sim = await from('fly');
    const { world } = sim;
    const log = follow(sim);
    const at = DOWN.far;
    fly(sim, { x: at.x, z: at.z, land: false, set: true }, () => bare(world) && loose(drumOf(world)!), 160);
    // Further down the road, and the other way round.
    const there = onRoad(1.2, 39.5, 180);
    hoverAt(sim, there.x, there.z, 2, there.heading);
    fly(sim, { ...there, land: true }, () => (playerAt(world)?.craft.read.landedFor ?? 0) > 2);
    expect(stage(sim)).toBe('land');
    expect(log.filter((e) => e.type === 'wire:short')).toHaveLength(1);
    expect(objective(world)?.text).toBe('wire.goal.short');
    expect(findPerson(world, 'emil')!.aboard).not.toBeNull();
    play(sim, () => paid(sim), 260);
  });

  it('can be flown into once it hangs there, and hangs there again the next morning', async () => {
    const sim = await from('paid');
    const { world } = sim;
    const log = follow(sim);
    const trust = standing(world, 'sorrel');
    const { strung } = world.state(Wire);
    // Up the river, between the two halves of the bridge, a little below the wire.
    const at = inBridge(-20, 0);
    hoverAt(sim, at.x, at.z, 40, BRIDGE.heading + Math.PI / 2, 17);
    const { entity, craft } = playerCraft(world)!;
    const { p } = world.need(entity, Body);
    p.y = strung!.first.y - 0.6;
    craft.hold.height = p.y;
    sim.send('flight:stick', { pitch: 0.4, roll: 0, yaw: 0, climb: 0 });
    sim.advance(2);
    expect(log.filter((e) => e.type === 'telegraph:cut').map((e) => e.data)).toMatchObject([
      { id: GAP, live: true, by: 'body' },
    ]);
    expect(craft.wrecked).toBe(false);
    expect(craft.condition).toBeLessThan(1);
    expect(world.state(Wire).strung).toBeNull();
    expect(standing(world, 'sorrel')).toBeLessThan(trust);
    sim.advance(1);
    expect(said('wire.cut')(world)).toBe(true);
    // Nobody tells you that this one had been dead for four years.
    sim.advance(6);
    expect(said('dagny.wires.live')(world)).toBe(true);
    expect(said('dagny.wires.cut')(world)).toBe(false);

    hoverAt(sim, -870, 1070, 0, 0);
    sim.send('clock:pass', { until: 6 });
    sim.advance(4);
    expect(world.state(Wire).strung).toBeNull();
    sim.send('clock:pass', { until: 8 });
    sim.advance(4);
    expect(world.state(Wire).strung).toMatchObject({ tied: true, fast: true });
    expect(world.state(Wire).strung!.out).toBeCloseTo(strung!.out, 1);
  });

  it('comes off when it is taken too far, and is tied again', async () => {
    const sim = await from('cross');
    const { world } = sim;
    const log = follow(sim);
    const least = watched(sim);
    const away = onRoad(150, 60);
    fly(sim, { x: away.x, z: away.z, land: false }, () => world.state(Wire).strung === null);
    expect(log.map((e) => e.type).filter((t) => t === 'wire:long' || t === 'wire:off')).toEqual([
      'wire:long',
      'wire:off',
    ]);
    sim.advance(0.2);
    expect(objective(world)?.text).toBe('wire.goal.far');
    play(sim, () => paid(sim), 420);
    expect(world.state(Wire).strung).toMatchObject({ tied: true, fast: true });
    expect(least()).toBeGreaterThan(ROAD - 0.1);
  });

  it('is lost with the drum, and there is another one', async () => {
    const sim = await from('fly');
    const { world } = sim;
    const log = follow(sim);
    const { entity } = playerCraft(world)!;
    fly(sim, { x: -500, z: 500, land: false }, () => far(playerAt(world)!, { x: -880, z: 1080 }) > 250);
    free(world, loadOf(world, entity)!.entity, 'snapped');
    wait(sim, 25, () => world.state(Jobs).active === null);
    expect(log.find((e) => e.type === 'jobs:failed')?.data['why']).toBe('lost');
    expect(world.state(Wire).lost).toBe(1);
    // Emil comes home with you, and by then she has rolled out the next one.
    play(sim, () => world.state(Jobs).offer?.about === WIRE, 400);
    expect(inCamp(world, drumOf(world)!.body.p)).toBe(true);
    expect(drumOf(world)!.slung.condition).toBe(1);
    expect(inCamp(world, findPerson(world, 'emil')!)).toBe(true);
    expect(said('wire.lost.1')(world)).toBe(true);
  });

  it('is of no use to Ylva when it is tied to nothing', async () => {
    const sim = await from('fly');
    const { world } = sim;
    const at = DOWN.hers;
    fly(sim, { x: at.x, z: at.z, land: false, set: true }, () => world.state(Jobs).active === null, 200);
    wait(sim, 2);
    expect(said('wire.lost.hers')(world)).toBe(true);
  });

  it('is lost when it goes over the edge on her side before she has the end of it', async () => {
    const sim = await from('given');
    const { world } = sim;
    const log = follow(sim);
    const over = onRoad(-9, -28);
    set3(drumOf(world)!.body.p, over.x, ROAD, over.z);
    // Nobody waits for it to come up again.
    play(sim, () => world.state(Jobs).active === null, 60);
    expect(log.find((e) => e.type === 'jobs:failed')?.data['why']).toBe('lost');
    expect([world.state(Wire).strung, world.state(Wire).lost]).toEqual([null, 1]);
    wait(sim, 2);
    expect(findPerson(world, 'ylva')!.busy).toBeNull();
    // Emil may still be climbing out when you have got your breath back. Then it is something else first.
    play(sim, () => world.state(Jobs).offer?.about === WIRE, 900);
  });

  it('can be given up, and Emil gets home when nobody looks', async () => {
    const sim = await from('tie');
    const { world } = sim;
    const emil = findPerson(world, 'emil')!;
    sim.advance(4);
    sim.send('jobs:drop', {});
    sim.advance(0.2);
    expect(world.state(Jobs).active).toBeNull();
    expect(world.state(Wire).strung).toBeNull();
    expect(emil.busy).toBeNull();
    // Not while you stand beside him.
    wait(sim, 20);
    expect(emil.y).toBeCloseTo(ROAD, 1);
    fly(sim, { x: -880, z: 1080, land: true }, () => workingOn(WIRE)(world) || inCamp(world, emil), 400);
    expect(inCamp(world, emil)).toBe(true);
  });
});
