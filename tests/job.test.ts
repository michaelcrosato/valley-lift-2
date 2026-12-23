/** Plays the first job from the first radio call to getting paid, in the real valley, with the player's own controls. */
import { beforeAll, describe, expect, it } from 'vitest';
import { Hold } from '#features/cargo/api.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { Outfit } from '#features/outfit/api.ts';
import type { SimFeature } from '#kernel/index.ts';
import { allFeatures, startSim } from './support/headless.ts';
import { follow, play } from './support/journey.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

describe('the first job', () => {
  it('goes from the radio call to money in the box', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    const log = follow(sim);
    const before = { cash: world.state(Outfit).money, trust: standing(world, 'hands') };
    play(sim, () => world.state(Jobs).done.length > 0);

    const story = log
      .filter((e) =>
        /^(jobs|cargo:(un)?loaded|flight:(engine|liftoff|landed|crash|damage)|landmark)/.test(e.type),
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
      'landmark:in six-arch',
      'landmark:out six-arch',
      'flight:landed',
      'cargo:unloaded',
      'jobs:paid',
    ];
    let at = -1;
    for (const step of order) {
      const next = story.indexOf(step, at + 1);
      expect(next, `${step} after ${at < 0 ? 'the start' : story[at]!}`).toBeGreaterThan(at);
      at = next;
    }

    const slip = log.find((e) => e.type === 'jobs:paid')!.data.slip as {
      total: number;
      lines: { amount: number }[];
    };
    expect(slip.lines.reduce((n, l) => n + l.amount, 0)).toBe(slip.total);
    // Careful flying earns the bonus.
    expect(slip.lines.length).toBe(2);
    expect(world.state(Outfit).money).toBe(before.cash + slip.total);
    expect(standing(world, 'hands')).toBeGreaterThan(before.trust);
    expect(world.need(playerCraft(world)!.entity, Hold).crates).toEqual([]);
    // Long enough to be a journey, short enough for a first job.
    expect(world.time).toBeGreaterThan(120);
    expect(world.time).toBeLessThan(260);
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
    play(sim, () => world.state(Jobs).done.length > 0);
    expect(world.state(Outfit).money).toBeGreaterThan(poorer - 600);
  });

  it('leads to another one', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    play(sim, () => world.state(Jobs).done.length === 2, 700);
    expect(world.state(Jobs).done.map((d) => d.id)).toEqual([1, 2]);
  });
});
