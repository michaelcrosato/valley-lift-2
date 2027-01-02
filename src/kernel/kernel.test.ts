import { describe, expect, it } from 'vitest';
import {
  defineComponent,
  defineRegistry,
  defineSim,
  defineState,
  orderFeatures,
  Simulation,
  TICK_HZ,
  type Entity,
  type SimEnv,
  type SimFeature,
} from '#kernel/index.ts';

declare module '#kernel/events.ts' {
  interface GameEvents {
    'test:paid': { amount: number };
    'test:echo': { depth: number };
  }
  interface GameCommands {
    'test:work': { hours: number };
  }
}

const env: SimEnv = { asset: () => Promise.reject(new Error('no assets in this test')) };
const boot = (features: SimFeature[], save?: Parameters<typeof Simulation.create>[0]['save']) =>
  Simulation.create({ features, env, seed: 7, ...(save ? { save } : {}) });

const Money = defineState('money', () => ({ cash: 100 }));
const Worker = defineComponent<{ tired: number }>('worker');

/** Stands in for a feature that already exists and must not be touched. */
const work = (): SimFeature =>
  defineSim({
    id: 'work',
    states: [Money],
    components: [Worker],
    commands: {
      'test:work': ({ hours }, world) => {
        for (const [, w] of world.query(Worker)) w.tired += hours;
        const amount = hours * 10;
        world.state(Money).cash += amount;
        world.emit('test:paid', { amount });
      },
    },
    systems: [
      {
        id: 'work.rest',
        phase: 'story',
        every: 0.5,
        run: (world, dt) => {
          for (const [, w] of world.query(Worker))
            w.tired = Math.max(0, w.tired - dt * world.rng('rest').next());
        },
      },
    ],
    start: (world) => {
      world.add(world.spawn(), Worker, { tired: 0 });
    },
  });

describe('adding a feature', () => {
  it('reacts to another feature and changes the outcome without that feature knowing', async () => {
    const Tax = defineState('tax', () => ({ owed: 0 }));
    const tax = defineSim({
      id: 'tax',
      requires: ['work'],
      states: [Tax],
      on: {
        'test:paid': ({ amount }, world) => {
          world.state(Tax).owed += amount * 0.2;
        },
      },
      systems: [
        {
          id: 'tax.collect',
          phase: 'story',
          after: ['work.rest'],
          run: (world) => {
            const t = world.state(Tax);
            world.state(Money).cash -= t.owed;
            t.owed = 0;
          },
        },
      ],
    });

    const without = await boot([work()]);
    const withTax = await boot([work(), tax]);
    for (const sim of [without, withTax]) {
      sim.send('test:work', { hours: 5 });
      sim.tick();
    }
    expect(without.world.state(Money).cash).toBe(150);
    expect(withTax.world.state(Money).cash).toBe(140);
  });

  it('can hear everything that happens, after the features that asked by name', async () => {
    const heard: string[] = [];
    const gossip = defineSim({
      id: 'a-gossip',
      any(e, world) {
        heard.push(`gossip ${e.type}`);
        if (e.type === 'test:paid') world.emit('test:echo', { depth: e.data.amount });
      },
    });
    const bank = defineSim({ id: 'bank', on: { 'test:paid': () => heard.push('bank test:paid') } });
    const sim = await boot([work(), gossip, bank]);
    sim.listen((e) => heard.push(`outside ${e.type}`));
    sim.send('test:work', { hours: 1 });
    sim.tick();
    expect(heard).toEqual([
      'bank test:paid',
      'gossip test:paid',
      'outside test:paid',
      'gossip test:echo',
      'outside test:echo',
    ]);
  });

  it('can add entries to a list another feature reads', async () => {
    const Jobs = defineRegistry<{ pay: number }>('jobs');
    const sim = await boot([
      { id: 'jobs', content: [Jobs.entry('supply', { pay: 5 })] },
      { id: 'more-jobs', content: [Jobs.entry('rescue', { pay: 9 })] },
    ]);
    expect([...sim.world.content(Jobs).keys()]).toEqual(['supply', 'rescue']);
    expect(sim.world.define(Jobs, 'rescue').pay).toBe(9);
  });
});

describe('ordering', () => {
  it('puts features after what they require, whatever order they are given in', () => {
    const order = orderFeatures([{ id: 'a', requires: ['c'] }, { id: 'b' }, { id: 'c', requires: ['b'] }]);
    expect(order.map((f) => f.id)).toEqual(['b', 'c', 'a']);
  });

  it('explains a missing or circular requirement', () => {
    expect(() => orderFeatures([{ id: 'a', requires: ['nope'] }])).toThrow(/"a" requires "nope"/);
    expect(() =>
      orderFeatures([
        { id: 'a', requires: ['b'] },
        { id: 'b', requires: ['a'] },
      ]),
    ).toThrow(/circle/);
  });

  it('runs systems by phase, then by after and before', async () => {
    const seen: string[] = [];
    const sys = (id: string, phase: 'sense' | 'push', extra = {}) => ({
      id,
      phase,
      ...extra,
      run: () => seen.push(id),
    });
    const sim = await boot([
      { id: 'one', systems: [sys('push.b', 'push'), sys('push.a', 'push', { before: ['push.b'] })] },
      { id: 'two', systems: [sys('sense.x', 'sense'), sys('push.c', 'push', { after: ['push.b'] })] },
    ]);
    sim.tick();
    expect(seen).toEqual(['sense.x', 'push.a', 'push.b', 'push.c']);
  });

  it('runs a slow system at its own pace', async () => {
    let runs = 0;
    const sim = await boot([
      { id: 'slow', systems: [{ id: 'slow.tick', phase: 'story', every: 0.25, run: () => (runs += 1) }] },
    ]);
    sim.advance(10);
    expect(runs).toBeGreaterThanOrEqual(39);
    expect(runs).toBeLessThanOrEqual(41);
  });
});

describe('mistakes are caught with a clear message', () => {
  it('two features with one command, or none', async () => {
    const other = defineSim({ id: 'other', commands: { 'test:work': () => undefined } });
    await expect(boot([work(), other])).rejects.toThrow(/Two features handle the command "test:work"/);
    const sim = await boot([]);
    sim.send('test:work', { hours: 1 });
    expect(() => sim.tick()).toThrow(/Nothing handles/);
  });

  it('events that answer each other for ever', async () => {
    const loop = defineSim({
      id: 'loop',
      on: { 'test:echo': ({ depth }, world) => world.emit('test:echo', { depth: depth + 1 }) },
      start: (world) => world.emit('test:echo', { depth: 0 }),
    });
    await expect(boot([loop])).rejects.toThrow(/loop/);
  });
});

describe('saves', () => {
  const play = (sim: Simulation, ticks: number): void => {
    for (let i = 0; i < ticks; i++) {
      if (i % 40 === 0) sim.send('test:work', { hours: 2 });
      sim.tick();
    }
  };

  it('a loaded game carries on exactly like one that never stopped', async () => {
    const straight = await boot([work()]);
    play(straight, TICK_HZ * 2);
    const save = JSON.parse(JSON.stringify(straight.save())) as ReturnType<Simulation['save']>;
    play(straight, TICK_HZ * 2);

    const resumed = await boot([work()], save);
    play(resumed, TICK_HZ * 2);
    expect(resumed.save()).toEqual(straight.save());
  });

  it('keeps the data of a feature that is switched off, and gives it back', async () => {
    const Diary = defineState('diary', () => ({ pages: ['day one'] }));
    const diary = defineSim({ id: 'diary', states: [Diary] });
    const before = await boot([work(), diary]);
    before.world.state(Diary).pages.push('day two');

    const without = await boot([work()], before.save());
    const after = await boot([work(), diary], without.save());
    expect(after.world.state(Diary).pages).toEqual(['day one', 'day two']);
  });

  it('puts aside what is of a kind that nobody knows any more, and gives it back whole', async () => {
    const Kinds = defineRegistry<{ legs: number }>('kinds');
    const Animal = defineComponent<{ kind: string }>('animal', { needs: (a) => [Kinds, a.kind] });
    const Name = defineComponent<string>('name');
    const zoo = defineSim({ id: 'zoo', components: [Animal], content: [Kinds.entry('dog', { legs: 4 })] });
    const names = defineSim({ id: 'names', components: [Name] });
    let [dog, spider] = [0, 0] as [number, number];
    const spiders = defineSim({
      id: 'spiders',
      requires: ['zoo', 'names'],
      content: [Kinds.entry('spider', { legs: 8 })],
      start(world) {
        for (const [kind, name] of [
          ['dog', 'Rex'],
          ['spider', 'Ada'],
        ] as const) {
          const e = world.spawn();
          world.add(e, Animal, { kind });
          world.add(e, Name, name);
          if (kind === 'dog') dog = e;
          else spider = e;
        }
      },
    });
    const legs = ({ world }: Simulation): [number, string | undefined, number][] =>
      [...world.query(Animal)].map(([e, a]) => [e, world.get(e, Name), world.define(Kinds, a.kind).legs]);

    const all = await boot([zoo, names, spiders]);
    const both = legs(all);
    expect(both).toEqual([
      [dog, 'Rex', 4],
      [spider, 'Ada', 8],
    ]);
    // First nobody knows spiders, then nobody knows names either, and then only the names are back.
    const without = await boot([zoo, names], all.save());
    expect(legs(without)).toEqual([[dog, 'Rex', 4]]);
    expect(without.world.spawn()).toBeGreaterThan(spider);
    const less = await boot([zoo], without.save());
    expect(legs(less)).toEqual([[dog, undefined, 4]]);
    const more = await boot([zoo, names], less.save());
    expect(legs(more)).toEqual([[dog, 'Rex', 4]]);
    expect(legs(await boot([zoo, names, spiders], more.save()))).toEqual(both);
    // With the names gone first, hers must not get lost on the way.
    const nameless = await boot([zoo], all.save());
    expect(legs(await boot([zoo, names, spiders], nameless.save()))).toEqual(both);
  });

  it('upgrades old data and refuses data from the future', async () => {
    const V1 = defineState('fuel', () => ({ litres: 80 }));
    const V2 = defineState('fuel', () => ({ kg: 0 }), {
      version: 2,
      migrate: (old) => ({ kg: (old as { litres: number }).litres * 0.8 }),
    });
    const old = (await boot([{ id: 'fuel', states: [V1] }])).save();
    const now = await boot([{ id: 'fuel', states: [V2] }], old);
    expect(now.world.state(V2).kg).toBe(64);
    await expect(boot([{ id: 'fuel', states: [V1] }], now.save())).rejects.toThrow(/newer version/);
  });

  it('is a copy, so playing on does not change it', async () => {
    const sim = await boot([work()]);
    const save = sim.save();
    play(sim, 10);
    expect((save.states['money']?.d as { cash: number }).cash).toBe(100);
  });
});

describe('world', () => {
  it('forgets everything about an entity that is gone', async () => {
    const { world } = await boot([work()]);
    const [[e]] = [...world.query(Worker)] as [[Entity, unknown]];
    world.despawn(e);
    expect([...world.query(Worker)]).toEqual([]);
    expect(() => world.add(e, Worker, { tired: 0 })).toThrow(/does not exist/);
  });

  it('keeps random streams apart', async () => {
    const a = (await boot([])).world;
    const b = (await boot([])).world;
    a.rng('weather').next();
    expect(a.rng('crew').next()).toBe(b.rng('crew').next());
  });
});
