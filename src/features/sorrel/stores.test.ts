/** What Sorrel lives on: when they ask for it, and what there is to hear when they do not. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
import { hourOf, hoursAt } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { LOADS } from '#features/glass/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt } from '#features/places/api.ts';
import { mayRest } from '#features/rest/api.ts';
import { putBy, useUp } from '#features/stock/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { play } from '../../../tests/support/journey.ts';

const STORES = 'sorrel.stores';
const SHELVES = 'sorrel.shelves';
let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** At the camp with every story told, on a day on which Emil mends the line and nobody else wants anything. */
const TOLD = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'hay.hats'],
  ...['wire-gap', 'casper.home', 'heavy.flour', 'bicycle', 'arnica.basket', 'market', ...LOADS],
];
const campAt = async (hour: number, flour = 400): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, 8, TOLD);
  // There was a market this morning, and the big crates came yesterday. Nobody knows where the flour went.
  const since = (about: string, hours: number): void => {
    const last = sim.world.state(Jobs).done.find((d) => d.about === about)!;
    Object.assign(last, { hour: hoursAt(sim.world) - hours });
  };
  since('market', 1);
  daysLater(sim, 1, hour);
  since('heavy.flour', 20);
  useUp(sim.world, 'sorrel', 'flour', Infinity);
  putBy(sim.world, 'sorrel', 'flour', flour);
  sim.advance(18);
  return sim;
};
const offer = ({ world }: Simulation): string | undefined => world.state(Jobs).offer?.about;

describe('stores for Sorrel', () => {
  it.each([
    [5, undefined],
    [7.5, STORES],
    [11.5, undefined],
    [13.5, STORES],
    [21, undefined],
  ])('are wanted when somebody is up to unload them: at %s h %s', async (hour, about) => {
    expect(offer(await campAt(hour))).toBe(about);
  });

  it('are everything but flour while the baker has enough of it', async () => {
    expect(offer(await campAt(7.5, 1400))).toBe(SHELVES);
    expect(offer(await campAt(11.5, 1400))).toBe(undefined);
  });

  it('come in the morning, not again before the afternoon, and leave time to lie down', async () => {
    const sim = await campAt(7.2);
    const { world } = sim;
    const s = world.state(Jobs);
    const before = s.done.length;
    play(sim, () => s.done.length > before);
    expect(s.done.at(-1)?.about).toBe(STORES);
    // Home again, and there is nothing to do.
    play(sim, () => playerAt(world)?.place === HOME && playerCraft(world)!.craft.read.landed);
    expect(hourOf(world)).toBeLessThan(10.4);
    const ear = await Ear.on(sim);
    sim.send('flight:engine', { on: false });
    for (let i = 0; i < 700; i++) {
      sim.advance(0.05);
      ear.frame(0.05);
    }
    expect(s.offer).toBe(null);
    expect(ear.heard.filter((h) => /^dagny\.free\.\d$/.test(h.id))).toHaveLength(1);
    expect(mayRest(world)).toBe(true);
    sim.send('clock:pass', { until: 13 });
    sim.advance(16);
    expect(offer(sim)).toBe(STORES);
  });

  it('are taken off the table when it is too late for them, and Dagny says so', async () => {
    const sim = await campAt(9.9);
    expect(offer(sim)).toBe(STORES);
    const lines: string[] = [];
    sim.listen((e) => e.type === 'radio:say' && lines.push(e.data.line));
    sim.advance(0.5 * 180);
    expect(offer(sim)).toBe(undefined);
    expect(lines).toContain('sorrel.stores.gone');
  });
});
