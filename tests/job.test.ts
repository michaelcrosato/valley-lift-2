/** Plays the first job from the first radio call to getting paid, in the real valley, with the player's own controls. */
import { beforeAll, describe, expect, it } from 'vitest';
import { depot, Hold } from '#features/cargo/api.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { Jobs, type Slip } from '#features/jobs/api.ts';
import { joinNet, onNet } from '#features/net/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { findPerson, homeOf, seated } from '#features/people/api.ts';
import { defineSim, type SimFeature, type World } from '#kernel/index.ts';
import { allFeatures, startSim } from './support/headless.ts';
import { Ear } from './support/heard.ts';
import { follow, play, type Happened } from './support/journey.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

const paid = (log: readonly Happened[]): Slip => log.find((e) => e.type === 'jobs:paid')!.data.slip as Slip;
const said = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => String(e.data.line));
/** How far somebody is from their front door. */
const fromHome = (world: World, who: string): number => {
  const p = findPerson(world, who)!;
  const home = homeOf(world, p)!;
  return Math.hypot(p.x - home.x, p.z - home.z);
};

describe('the first job', () => {
  it('goes from the radio call to money in the box', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    const log = follow(sim);
    const ear = await Ear.on(sim);
    const before = {
      cash: world.state(Outfit).money,
      trust: standing(world, 'sorrel'),
      front: standing(world, 'front'),
    };
    play(sim, () => {
      ear.frame(0.05);
      return world.state(Jobs).done.length > 0;
    });

    const story = log
      .filter((e) =>
        /^(jobs|cargo:(un)?loaded|people:(boarded|left)|flight:(engine|liftoff|landed|crash|damage)|landmark|radio:answered)/.test(
          e.type,
        ),
      )
      .map((e) =>
        e.type === 'flight:engine'
          ? `${e.type} ${String(e.data.state)}`
          : e.type.startsWith('landmark')
            ? `${e.type} ${String(e.data.id)}`
            : e.type,
      );
    // Nothing went wrong on the way.
    expect(story).not.toContain('flight:crash');
    expect(story).not.toContain('flight:damage');
    // And it went in the order a player would tell it.
    const order = [
      'jobs:offered',
      'jobs:accepted',
      'flight:engine starting',
      'flight:engine running',
      'jobs:stage',
      'flight:liftoff',
      'landmark:in gorge',
      'radio:answered',
      'landmark:in six-arch',
      'landmark:out six-arch',
      'flight:landed',
      'people:left',
      'cargo:unloaded',
      'jobs:paid',
    ];
    let at = -1;
    for (const step of order) {
      const next = story.indexOf(step, at + 1);
      expect(next, `${step} after ${at < 0 ? 'the start' : story[at]!}`).toBeGreaterThan(at);
      at = next;
    }
    expect(story).toContain('people:boarded');

    const slip = paid(log);
    expect(slip.lines.reduce((n, l) => n + l.amount, 0)).toBe(slip.total);
    // Careful flying earns the bonus. Some of what is in the sock is buttons.
    expect(slip.lines.map((l) => Math.sign(l.amount))).toEqual([1, 1, -1]);
    expect(world.state(Outfit).money).toBe(before.cash + slip.total);
    expect(standing(world, 'sorrel')).toBeGreaterThan(before.trust);
    // The autopilot tells the rebels the truth.
    expect(standing(world, 'front')).toBeGreaterThan(before.front);
    expect(world.need(playerCraft(world)!.entity, Hold).crates).toEqual([]);
    expect(findPerson(world, 'emil')!.lives).toMatchObject({ place: 'sorrel' });
    // Whoever flew well hears about it, and whatever is said comes while it still matters.
    expect(said(log)).toContain('dagny.down.first');
    for (const { id, at } of ear.heard) {
      const { time, data } = log.findLast((e) => e.type === 'radio:say' && e.data.line === id)!;
      if (data.behind === undefined) expect(at - time, id).toBeLessThan(12);
    }
    // Long enough to be a journey, short enough for a first job.
    expect(world.time).toBeGreaterThan(120);
    expect(world.time).toBeLessThan(260);

    // On the way home the town comes on the air, with what you brought.
    play(sim, () => onNet('sorrel')(world), 60);
    expect(world.time - paid(log).job.since).toBeLessThan(90);
    expect(depot(world, 'sorrel')).toEqual([]);
    expect(findPerson(world, 'emil')!.holds).toBeNull();
    sim.advance(1);
    expect(said(log)).toEqual(expect.arrayContaining(['emil.net.1', 'emil.net.5']));

    // And its first wish is the next job.
    play(sim, () => world.state(Jobs).done.length === 2, 400);
    expect(world.state(Jobs).done.map((d) => d.about)).toEqual(['emil.radio', 'sorrel.flour']);
    expect(said(log)).toContain('narrows.mother.2');
  });

  it('is offered again after a crash, and can still be finished', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    const log = follow(sim);
    play(sim, () => world.state(Jobs).active?.stage === 'fly' && playerCraft(world)!.craft.read.height > 25);
    sim.send('flight:assist', { assist: 'raw' });
    sim.send('flight:stick', { pitch: 1, roll: 0.4, yaw: 0, climb: -1 });
    sim.advance(20);
    expect(log.some((e) => e.type === 'flight:crash')).toBe(true);
    expect(log.some((e) => e.type === 'jobs:failed')).toBe(true);
    const poorer = world.state(Outfit).money;

    sim.send('player:recover', {});
    sim.send('flight:assist', { assist: 'full' });
    sim.advance(1);
    expect(playerCraft(world)!.craft.wrecked).toBe(false);
    expect(world.state(Outfit).money).toBeLessThan(poorer);
    // Emil has walked away from it too, and Dagny has mended his radio.
    play(sim, () => world.state(Jobs).offer !== null);
    expect(fromHome(world, 'emil')).toBeLessThan(0.5);
    expect(findPerson(world, 'emil')!.holds!.condition).toBe(1);
    play(sim, () => world.state(Jobs).done.length > 0);
    expect(world.state(Outfit).money).toBeGreaterThan(poorer - 600);
  });

  it('pays less, and takes them longer, when the radio on his knees is broken', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    const log = follow(sim);
    const { entity } = playerCraft(world)!;
    play(sim, () => world.state(Jobs).active?.stage === 'fly');
    expect(seated(findPerson(world, 'emil')!, entity)).toBe(true);
    // Up a little, and down again as if from a roof.
    world.emit('flight:touchdown', { craft: entity, speed: 4.6, drift: 0, grade: 'hard', aloft: 30 });
    sim.advance(0.1);
    expect(findPerson(world, 'emil')!.holds!.condition).toBeLessThan(0.75);
    play(sim, () => world.state(Jobs).done.length > 0);
    expect(paid(log).total).toBeLessThan(paid(log).job.pay * 0.94);
    sim.advance(2);
    expect(said(log)).toContain('emil.out.broken');
  });

  it.each([
    ['truth', 1],
    ['half', 0],
    [null, -1],
  ] as const)('has the rebels remember what you told them: %s', async (answer, sign) => {
    const sim = await startSim(features);
    const { world } = sim;
    const log = follow(sim);
    const before = standing(world, 'front');
    world.emit('radio:answered', { id: 'emil.hail', who: 'ylva', line: 'emil.hail', answer });
    sim.advance(0.2);
    expect(Math.sign(standing(world, 'front') - before)).toBe(sign);
    expect(said(log)).toEqual([1, 2].map((n) => `emil.answer.${answer ?? 'silence'}.${n}`));
    // Half of the truth is worse once the town is heard on the air.
    const then = standing(world, 'front');
    joinNet(world, 'sorrel');
    sim.advance(0.2);
    expect(standing(world, 'front') < then).toBe(answer === 'half');
  });
});

describe('a haul', () => {
  /** The real valley, with nothing to do in it but this. */
  const only = async (id: string, early: boolean): Promise<Awaited<ReturnType<typeof startSim>>> => {
    const sim = await startSim([
      ...features,
      defineSim({
        id: 'test-haul',
        requires: ['haul'],
        content: [
          HAULS.entry(id, {
            client: 'hands',
            to: 'sorrel',
            crates: [{ kind: 'flour', mass: 200, fragile: 0 }],
            pay: 100,
            bonus: 10,
            ...(early && { early: true as const }),
          }),
        ],
      }),
    ]);
    const s = sim.world.state(Jobs);
    // As if the others had been done.
    for (const [about] of sim.world.content(HAULS))
      if (about !== id)
        s.done.push({ id: 0, type: 'haul', about, client: 'hands', to: 'sorrel', total: 0, time: 0 });
    return sim;
  };

  it('stays on the ground until you say yes', async () => {
    const sim = await only('test.sand', false);
    const { world } = sim;
    sim.advance(30);
    expect(world.state(Jobs).offer?.about).toBe('test.sand');
    expect(depot(world, HOME)).toHaveLength(1);
    sim.send('jobs:accept', {});
    sim.advance(16);
    expect(world.state(Jobs).active?.stage).toBe('fly');
  });

  it('counts what you flew there before you had said yes', async () => {
    const sim = await only('test.sand', true);
    const { world } = sim;
    const { entity } = playerCraft(world)!;
    sim.advance(40);
    const { crates } = world.need(entity, Hold);
    expect(crates).toHaveLength(1);
    // Some people just go.
    crates[0]!.at = { x: 1120, z: -930, heading: 0 };
    depot(world, 'sorrel').push(...crates.splice(0));
    sim.send('jobs:accept', {});
    sim.advance(1);
    expect(world.state(Jobs).active?.stage).toBe('fly');
    play(sim, () => world.state(Jobs).done.at(-1)?.about === 'test.sand');
  });
});
