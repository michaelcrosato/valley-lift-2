/** Oleg's bakery: a fire when there is flour, a queue at the hatch, and a loaf for everybody. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation, World } from '#kernel/index.ts';
import { storySoFar } from '#app/debug/story.ts';
import { hourOf, hoursAt, rushing } from '#features/clock/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { engage, findPerson, housed, indoors, letGo } from '#features/people/api.ts';
import { inStock, putBy } from '#features/stock/api.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { play } from '../../../tests/support/journey.ts';
import { Bakery, burns, queueing, smokes } from './api.ts';
import { BAKES, heat, lights } from './oven.ts';
import { isAt } from './town.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** The town by itself at some hour, with nothing in the cellar. */
const town = async (hour: number): Promise<Simulation> => {
  const sim = await startSim(only(features, 'bakery', 'showers', 'emil'));
  sim.send('showers:none', { none: true });
  pass(sim, hour);
  return sim;
};
const pass = (sim: Simulation, until: number): void => {
  sim.send('clock:pass', { until });
  sim.advance(0.2);
  while (rushing(sim.world)) sim.advance(0.1);
};
const flour = (world: World, kg: number): void => {
  putBy(world, 'sorrel', 'flour', kg);
};
const has = (world: World, who: string): string | undefined => findPerson(world, who)?.holds?.kind;
const until = (sim: Simulation, done: () => boolean, most: number): void => {
  for (let t = 0; !done(); t += 0.25) {
    if (t > most) throw new Error(`Nothing after ${most} s`);
    sim.advance(0.25);
  }
};

describe('the oven', () => {
  it.each([
    ['at dawn, if there is flour', 29.6, 11, 330, true],
    ['not in the middle of the night', 28.3, 11, 330, false],
    ['not without any', 29.6, 11, 60, false],
    ['at noon when it only came then', 11.3, -Infinity, 330, true],
    ['not twice at once', 12.7, 11.3, 990, false],
    ['a second time when there is enough for tomorrow', 36.7, 29.5, 660, true],
    ['not a second time when there is not', 36.7, 29.5, 330, false],
    ['never a third time', 39.4, 36.7, 990, false],
    ['not so late that nobody gets any today', 40, -Infinity, 330, false],
  ])('is lit %s', (_, now, last, kg, yes) => {
    expect(lights(now, last, kg)).toBe(yes);
  });

  it('smokes hard at first, less when the bread is in, and is cold in the evening', () => {
    expect(heat(-1)).toBe(0);
    expect(heat(0.5)).toBe(1);
    expect(heat(3)).toBeCloseTo(0.5, 1);
    expect(heat(12)).toBe(0);
  });
});

describe('the bakery', () => {
  it('has a queue before it opens when there is flour again, and a loaf for each of them', async () => {
    const sim = await town(11.3);
    const { world } = sim;
    sim.advance(5);
    expect([smokes(world), queueing(world)]).toEqual([false, false]);
    flour(world, 660);
    sim.advance(40);
    expect(smokes(world)).toBe(true);
    expect(world.state(Bakery).line[0]).toBe('tilda');
    expect(queueing(world)).toBe(true);
    sim.advance(60);
    expect(isAt(world, findPerson(world, 'tilda')!, 'counter')).toBe(true);
    expect(world.state(Bakery).open).toBe(false);

    const sold: string[] = [];
    const carried = new Set<string>();
    sim.listen((e) => e.type === 'bakery:sold' && sold.push(e.data.who));
    until(sim, () => world.state(Bakery).open, BAKES * 180);
    // She serves them, and one sees her do it.
    expect(indoors(world, findPerson(world, 'hedda')!)).toBe(false);
    expect(housed(world, findPerson(world, 'hedda')!)).toBe(true);
    until(
      sim,
      () => {
        for (const who of ['tilda', 'yara', 'oleg', 'hedda'])
          if (has(world, who) === 'loaf') carried.add(who);
        return !world.state(Bakery).open;
      },
      400,
    );
    expect(sold[0]).toBe('tilda');
    expect(new Set(sold).size).toBe(sold.length);
    expect(sold).toContain('yara');
    // Out of her hands into theirs.
    expect([...carried]).toEqual(['hedda', 'tilda', 'yara']);
    expect(has(world, 'hedda')).toBe(undefined);
    // It is on the table by now, and everybody is back where they were.
    sim.advance(60);
    expect(has(world, 'yara')).toBe(undefined);
    expect(isAt(world, findPerson(world, 'yara')!, 'well-side')).toBe(true);
    expect(inStock(world, 'sorrel', 'flour')).toBe(330);
  });

  it('is at work before anybody is up, and does not need you to be there', async () => {
    // It came so late that he keeps it for the morning.
    const sim = await town(17);
    const { world } = sim;
    flour(world, 330);
    sim.advance(30);
    expect([smokes(world), queueing(world)]).toEqual([false, false]);
    pass(sim, 6.2);
    const s = world.state(Bakery);
    expect(s.batch!.lit % 24).toBeCloseTo(5.55, 1);
    expect(inStock(world, 'sorrel', 'flour')).toBe(0);
    // That is what one sees from the camp: his smoke, and nobody there yet.
    expect(burns(world)).toBe(1);
    expect(s.line).toEqual([]);
    pass(sim, 7.55);
    expect(s.line[0]).toBe('tilda');
    until(sim, () => s.open, 90);
    expect(hourOf(world)).toBeLessThan(7.9);
    // By the evening it is sold, and cold.
    pass(sim, 19);
    expect([s.open, s.loaves, s.line, burns(world)]).toEqual([false, 0, [], 0]);
  });

  it('lights the oven by itself if nobody sleeps through it', async () => {
    const sim = await town(5.2);
    const { world } = sim;
    flour(world, 330);
    until(sim, () => smokes(world), 100);
    expect(hourOf(world)).toBeCloseTo(5.55, 1);
    // One man is up. The town is not.
    expect(indoors(world, findPerson(world, 'yara')!)).toBe(true);
  });

  it('says on the next morning that there is nothing to bake with, and only then', async () => {
    const sim = await town(12);
    const { world } = sim;
    const days: number[] = [];
    sim.listen((e) => e.type === 'bakery:bare' && days.push(e.data.day));
    flour(world, 330);
    sim.advance(60);
    pass(sim, 6.2);
    sim.advance(60);
    expect(smokes(world)).toBe(false);
    expect(days).toEqual([2]);
  });

  it('keeps nobody who is needed for something else', async () => {
    const sim = await town(11.3);
    const { world } = sim;
    flour(world, 330);
    sim.advance(60);
    const s = world.state(Bakery);
    expect(s.line).toContain('yara');
    engage(world, 'yara', 'test');
    sim.advance(1);
    expect(s.line).not.toContain('yara');
    letGo(world, 'yara', 'test');
    sim.advance(1);
    expect(s.line.at(-1)).toBe('yara');
  });
});

describe('bread on the radio', () => {
  /** With everybody who might say something, and an ear on the set. */
  const listening = async (
    hour: number,
    jobs?: string[],
  ): Promise<{ sim: Simulation; listen: (seconds: number) => void; said: () => string[] }> => {
    const sim = await startSim(features);
    sim.send('showers:none', { none: true });
    storySoFar(sim, hour, jobs);
    sim.advance(1);
    const ear = await Ear.on(sim);
    return {
      sim,
      listen: (seconds) => {
        for (let t = 0; t < seconds; t += 0.1) {
          sim.advance(0.1);
          ear.frame(0.1);
        }
      },
      said: () => ear.heard.filter((h) => h.id.startsWith('bakery.')).map((h) => `${h.who} ${h.id}`),
    };
  };

  it('is about the first smoke since the spring, once, and after that only when it was missed', async () => {
    const { sim, listen, said } = await listening(11.3, ['emil.radio']);
    flour(sim.world, 330);
    listen(60);
    expect(said()).toEqual(['tilda bakery.lit.1', 'dagny bakery.lit.2']);
    // Two mornings without.
    pass(sim, 6.2);
    listen(30);
    expect(said().slice(2)).toEqual(['tilda bakery.bare']);
    pass(sim, 6.2);
    listen(30);
    expect(said()[3]).toMatch(/^tilda bakery\.bare\.again\.\d$/);
    pass(sim, 11.3);
    flour(sim.world, 330);
    listen(60);
    expect(said()[4]).toMatch(/^tilda bakery\.lit\.again\.\d$/);
  });

  it('is nobody’s business before Sorrel has a radio', async () => {
    const { sim, listen, said } = await listening(11.3, []);
    flour(sim.world, 330);
    listen(60);
    expect(smokes(sim.world)).toBe(true);
    expect(said()).toEqual([]);
  });
});

describe('two crates of flour', () => {
  it('are on fire, so to speak, before the pilot has read the slip', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    storySoFar(sim, 10.2, ['emil.radio']);
    const s = world.state(Jobs);
    play(sim, () => s.done.some((d) => d.about === 'sorrel.flour'));
    const paid = hoursAt(world);
    // He takes a sack from the pile and carries it home on his shoulder.
    let sack = false;
    until(
      sim,
      () => {
        sack ||= has(world, 'oleg') === 'sack';
        return smokes(world);
      },
      70,
    );
    expect(sack).toBe(true);
    expect((hoursAt(world) - paid) * 180).toBeLessThan(65);
  });
});
