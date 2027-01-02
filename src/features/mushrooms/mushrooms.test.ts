/** An old woman, a white umbrella, and a circle on a chart. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { daysLater, hireLookout, nextUp, storySoFar } from '#app/debug/story.ts';
import { dayOf, hourOf, isDark } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { finished, Jobs, objective, quiet } from '#features/jobs/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { Mushrooms, SEARCH, SHE, strings, type Outing } from './api.ts';
import { nookFor } from './nook.ts';

const DONE = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', 'casper.home'],
  ...['bicycle', 'oil-sorrel', 'ferry-boat'],
];
let features: SimFeature[];
/** The game as it was at certain moments of one whole afternoon. */
const saved = new Map<string, SaveData>();
let whole: { log: readonly Happened[]; circles: number[]; total: number };

const far = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
const outing = (world: World): Outing => world.state(Mushrooms).out!;
const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
const wait = (sim: Simulation, seconds: number): void => {
  for (let i = 0; i < seconds * 2; i++) sim.advance(0.5);
};
const lines = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => String(e.data['line']));
/** On the ground somewhere off to the side of her, with everything switched off. */
const listen = (sim: Simulation, off: number): void => {
  const { world } = sim;
  const { stands, field } = outing(world).nook;
  const ground = world.use(Ground);
  for (let a = 0; a < 40; a++) {
    const at = { x: field.x + Math.sin(a) * off, z: field.z + Math.cos(a) * off };
    if (ground.water(at.x, at.z) !== undefined || ground.trees(at.x, at.z, 9).length > 0) continue;
    if (far(at, stands) < 60) continue;
    parkAt(sim, at.x, at.z);
    wait(sim, 2);
    if (playerAt(world)?.craft.read.landed) return;
  }
  throw new Error('There is nowhere to land');
};

/** An afternoon on which she has gone, and nobody else needs anything. */
const gone = async (): Promise<Simulation> => {
  const sim = await startSim(features);
  const { world } = sim;
  storySoFar(sim, 7, DONE);
  for (const id of ['arnica.radio', 'casper.told']) world.state(Talk).told[id] = { at: world.time };
  nextUp(sim, SEARCH);
  again(sim);
  return sim;
};
/** From one day to the next, until she goes. */
const again = (sim: Simulation): void => {
  const { world } = sim;
  quiet(world, 1e6);
  // Nobody sees her go, so nobody is there.
  parkAt(sim, -880, 1080);
  for (let day = 0; !world.state(Mushrooms).out; day++) {
    if (day > 8) throw new Error('She stays at home');
    daysLater(sim, 1, 12.5);
    sim.send('clock:pass', { until: 16.1 });
    wait(sim, 12);
  }
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await gone();
  const { world } = sim;
  keep(sim, 'gone');
  // Until somebody misses her.
  quiet(world, 62);
  const log = follow(sim);
  play(sim, () => world.state(Jobs).offer?.about === SEARCH, 400);
  keep(sim, 'offer');
  play(sim, () => world.state(Jobs).active?.about === SEARCH, 60);
  keep(sim, 'look');
  const circles = new Set<number>();
  play(
    sim,
    () => {
      circles.add(outing(world).known);
      return outing(world).found;
    },
    900,
  );
  keep(sim, 'found');
  play(sim, () => world.state(Jobs).active?.stage === 'fly', 200);
  keep(sim, 'aboard');
  play(sim, () => finished(SEARCH)(world), 300);
  keep(sim, 'back');
  const total = world.state(Jobs).done.find((d) => d.about === SEARCH)?.total ?? 0;
  wait(sim, 90);
  whole = { log: [...log], circles: [...circles], total };
}, 300_000);

describe('where she is', () => {
  it('is under an old tree beside a meadow that one can land on', async () => {
    const sim = await from('gone');
    const { world } = sim;
    const ground = world.use(Ground);
    const town = world.define(PLACES, 'sorrel');
    const rng = world.rng('nooks');
    for (let i = 0; i < 12; i++) {
      const nook = nookFor(world, rng, town, i % 2 === 0 ? [450, 1000] : [800, 1500])!;
      const { tree, stands, field } = nook;
      expect(far(field, town)).toBeGreaterThan(i % 2 === 0 ? 440 : 790);
      expect(far(field, town)).toBeLessThan(i % 2 === 0 ? 1010 : 1510);
      expect(ground.trees(field.x, field.z, 15)).toHaveLength(0);
      expect(ground.trees(tree.x, tree.z, 42).length).toBeGreaterThan(8);
      expect(far(tree, stands)).toBeLessThan(2);
      expect(far(field, stands)).toBeLessThan(42);
      expect(ground.water(stands.x, stands.z)).toBeUndefined();
      // She stands between her tree and the meadow.
      expect(far(field, stands)).toBeLessThan(far(field, tree));
    }
  }, 60_000);

  it('lies in every circle that anybody draws, and never in the middle of one', async () => {
    const { world } = await from('gone');
    const { circles, nook } = outing(world);
    expect(circles).toHaveLength(4);
    for (const c of circles.slice(0, -1)) {
      expect(far(c, nook.field)).toBeLessThan(c.r * 0.6);
      expect(far(c, nook.field)).toBeGreaterThan(c.r * 0.1);
    }
    expect(circles.at(-1)).toMatchObject({ ...nook.field, r: 0 });
  });

  it('is somewhere only after the boy has come home, when it stays dry, and not every day', async () => {
    const sim = await startSim(features);
    storySoFar(
      sim,
      12.5,
      DONE.filter((id) => id !== 'casper.home'),
    );
    daysLater(sim, 3, 16.2);
    expect(sim.world.state(Mushrooms).out).toBeNull();

    const later = await from('back');
    const { world } = later;
    const { last } = world.state(Mushrooms);
    daysLater(later, 1, 16.3);
    wait(later, 10);
    expect(world.state(Mushrooms).out).toBeNull();
    again(later);
    expect(dayOf(world)).toBeGreaterThanOrEqual(last + 3);
  }, 120_000);
});

describe('somebody who is late', () => {
  it('is missed before dark, looked for, found and flown home', () => {
    const { log, total } = whole;
    const at = (type: string, id?: string): number =>
      log.findIndex((e) => e.type === type && (id === undefined || e.data['line'] === id));
    const order = [
      at('radio:say', 'mushrooms.call.1'),
      at('jobs:accepted'),
      at('mushrooms:found'),
      log.findIndex((e) => e.type === 'people:boarded' && e.data['who'] === SHE),
      at('radio:say', 'mushrooms.aboard'),
      at('radio:say', 'mushrooms.secret'),
      at('mushrooms:back'),
      at('jobs:paid'),
      at('radio:say', 'mushrooms.ask'),
    ];
    expect(order.every((n) => n >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(log.find((e) => e.type === 'mushrooms:back')?.data['whole']).toBeGreaterThan(0.9);
    expect(total).toBeGreaterThanOrEqual(180);
    expect(lines(log).some((id) => id.startsWith('mushrooms.thanks.'))).toBe(true);
  });

  it('has a daughter who holds on to her, and then has a word with her', async () => {
    const sim = await from('back');
    const { world } = sim;
    const [she, her] = [findPerson(world, SHE)!, findPerson(world, 'hedda')!];
    let least = Infinity;
    let held = false;
    for (let i = 0; i < 300 && world.state(Mushrooms).back; i++) {
      sim.advance(0.2);
      least = Math.min(least, far(she, her));
      held ||= she.hugs > world.time && her.hugs > world.time;
    }
    expect(held).toBe(true);
    expect(least).toBeLessThan(0.6);
    expect(she.busy).toBeNull();
    expect(her.busy).toBeNull();
    wait(sim, 60);
    expect(far(she, world.define(PLACES, 'sorrel'))).toBeLessThan(45);
  });

  it('is worth less when the mushrooms are soup', async () => {
    const sim = await from('aboard');
    const { world } = sim;
    findPerson(world, SHE)!.holds!.condition = 0.2;
    play(sim, () => finished(SEARCH)(world), 300);
    const { total } = world.state(Jobs).done.find((d) => d.about === SEARCH)!;
    expect(whole.total - total).toBe(40);
  });

  it('walks home when nobody comes, and nobody sees her on the way', async () => {
    for (const [name, end] of [
      ['offer', (sim: Simulation) => sim.send('clock:pass', { until: 20 })],
      ['look', (sim: Simulation) => sim.send('jobs:drop', {})],
    ] as const) {
      const sim = await from(name);
      const { world } = sim;
      const log = follow(sim);
      end(sim);
      wait(sim, 30);
      expect(world.state(Mushrooms).out).toBeNull();
      expect(world.state(Jobs).active).toBeNull();
      const she = findPerson(world, SHE)!;
      expect(she.busy).toBeNull();
      expect(far(she, world.define(PLACES, 'sorrel'))).toBeLessThan(45);
      expect(lines(log).some((id) => /^mushrooms\.(walks|dropped)\./.test(id))).toBe(true);
    }
  });

  it('is fetched at midnight by somebody else when you never find her', async () => {
    const sim = await from('look');
    const { world } = sim;
    const log = follow(sim);
    sim.send('clock:pass', { until: 0.3 });
    wait(sim, 20);
    expect(log.find((e) => e.type === 'jobs:failed')?.data['why']).toBe('lost');
    expect(world.state(Mushrooms).out).toBeNull();
    expect(lines(log).some((id) => id.startsWith('mushrooms.midnight.'))).toBe(true);
  });

  it('gets out again on a meadow when you change your mind, and walks', async () => {
    const sim = await from('aboard');
    const { world } = sim;
    sim.send('jobs:drop', {});
    wait(sim, 20);
    expect(findPerson(world, SHE)!.aboard).toBeNull();
    parkAt(sim, -880, 1080);
    wait(sim, 20);
    expect(world.state(Mushrooms).out).toBeNull();
  });
});

describe('looking for her', () => {
  it('draws the circle smaller with everything that somebody remembers', async () => {
    const sim = await from('look');
    const { world } = sim;
    const log = follow(sim);
    const out = outing(world);
    const sizes: number[] = [];
    // Over the circle, and never near enough to see her.
    for (let i = 0; i < 900 && out.known < 3; i++) {
      const c = out.circles[out.known]!;
      if (i % 4 === 0) {
        const away = Math.atan2(c.x - out.nook.field.x, out.nook.field.z - c.z);
        const off = Math.min(c.r + 180, 400);
        hoverAt(sim, c.x + Math.sin(away) * off * 0.6, c.z - Math.cos(away) * off * 0.6, 260);
      }
      sim.advance(0.5);
      const { about } = objective(world)!.target!;
      if (about !== undefined && about !== sizes.at(-1)) sizes.push(about);
      expect(out.found).toBe(false);
    }
    expect(sizes).toEqual([420, 240, 120]);
    expect(objective(world)!.target).toMatchObject(out.nook.field);
    const hints = log.filter((e) => e.type === 'mushrooms:hint').map((e) => e.data['hint']);
    expect(hints).toMatchObject([{ about: 'side' }, { about: 'hill' }, { about: 'spot' }]);
    expect(lines(log).filter((id) => id.startsWith('mushrooms.hint.'))).toHaveLength(3);
    // He who never lands is told what Emil would do.
    expect(lines(log)).toContain('mushrooms.listen');
  });

  it('is done by ear with the engine off: three knocks, and then she listens', async () => {
    const sim = await from('look');
    const { world } = sim;
    const log = follow(sim);
    const blows = (): Happened[] => log.filter((e) => e.type === 'earshot:blow');
    listen(sim, 700);
    wait(sim, 30);
    const { tree } = outing(world).nook;
    const at = blows().map((e) => e.time);
    expect(at.length).toBeGreaterThan(8);
    const gaps = at.slice(1).map((t, i) => t - at[i]!);
    expect(gaps.slice(0, 5).map((g) => (g > 2 ? 'waits' : 'knocks'))).toEqual([
      ...['knocks', 'knocks', 'waits'],
      ...['knocks', 'knocks'],
    ]);
    for (const { data } of blows()) {
      expect(data).toMatchObject({ strikes: 'knock', who: SHE });
      expect(far(data as unknown as { x: number; z: number }, tree)).toBeLessThan(tree.trunk + 0.01);
    }
    expect(objective(world)!.text).toBe('mushrooms.goal.listen');
    expect(findPerson(world, SHE)).toMatchObject({ tool: 'stick', shows: false });

    // With the engine on one hears nothing but the engine.
    sim.send('flight:engine', { on: true });
    wait(sim, 20);
    const so = blows().length;
    wait(sim, 20);
    expect(blows()).toHaveLength(so);
    expect(findPerson(world, SHE)).toMatchObject({ tool: null, shows: true });
  });

  it('hears nothing from the other end of the valley', async () => {
    const sim = await from('look');
    const log = follow(sim);
    listen(sim, 1600);
    wait(sim, 20);
    expect(log.some((e) => e.type === 'earshot:blow')).toBe(false);
  });

  it('goes better with one more pair of eyes, and says on which side she is', async () => {
    const hover = async (lookout: boolean): Promise<Happened[]> => {
      const sim = await from('look');
      const { world } = sim;
      if (lookout) hireLookout(sim);
      const log = follow(sim);
      const { stands } = outing(world).nook;
      const [s, c] = [Math.sin(stands.heading), Math.cos(stands.heading)];
      // Behind her is the tree, so the meadow and what comes after it lies the other way. Her side is the left one.
      const off = 215;
      for (let i = 0; i < 12; i++) {
        hoverAt(sim, stands.x - s * off, stands.z + c * off, 70, stands.heading + Math.PI / 2);
        sim.advance(0.25);
      }
      wait(sim, 3);
      return log;
    };
    expect((await hover(false)).some((e) => e.type === 'mushrooms:found')).toBe(false);
    const log = await hover(true);
    expect(log.find((e) => e.type === 'mushrooms:found')?.data).toMatchObject({ way: 'left', lookout: true });
    expect(lines(log).some((id) => id.startsWith('mushrooms.spied.left.'))).toBe(true);
  });

  it('goes by her lantern after dark', async () => {
    const sim = await from('look');
    const { world } = sim;
    sim.send('clock:pass', { until: 18.6 });
    wait(sim, 20);
    expect(isDark(world)).toBe(true);
    expect(world.state(Jobs).active?.about).toBe(SEARCH);
    const she = findPerson(world, SHE)!;
    expect(she).toMatchObject({ beacon: true, shows: false });
    const { x, z, r } = outing(world).circles[0]!;
    hoverAt(sim, x - r, z, 120);
    sim.advance(0.5);
    expect(objective(world)!.text).toBe('mushrooms.goal.lamp');
    play(sim, () => finished(SEARCH)(world), 900);
    const { total } = world.state(Jobs).done.find((d) => d.about === SEARCH)!;
    expect(total - whole.total).toBe(45);
    expect(hourOf(world)).toBeGreaterThan(18.6);
  }, 120_000);

  it('goes on after a break where it was', async () => {
    const sim = await from('look');
    const out = outing(sim.world);
    listen(sim, 300);
    for (let i = 0; i < 600 && out.known === 0; i++) sim.advance(0.5);
    expect(out.known).toBe(1);
    keep(sim, 'hinted');
    const { world } = await from('hinted');
    expect(outing(world)).toEqual(JSON.parse(JSON.stringify(out)));
    expect(objective(world)!.target).toMatchObject({ about: 240 });
  });
});

describe('where she was', () => {
  const answer = async (say: 'tell' | 'keep'): Promise<{ sim: Simulation; log: Happened[] }> => {
    const sim = await from('back');
    const { world } = sim;
    const log = follow(sim);
    for (let i = 0; i < 300 && !lines(log).includes('mushrooms.ask'); i++) sim.advance(0.5);
    sim.send('radio:answer', { answer: say });
    wait(sim, 3);
    expect(lines(log)).toContain(say === 'tell' ? 'mushrooms.ask.told' : 'mushrooms.ask.kept');
    quiet(world, 1e6);
    parkAt(sim, -880, 1080);
    daysLater(sim, 1, 9.7);
    wait(sim, 20);
    return { sim, log };
  };

  it('is a secret, and there is a string of them at the camp for whoever keeps it', async () => {
    const { sim, log } = await answer('keep');
    expect(strings(sim.world)).toBe(1);
    expect(lines(log)).toContain('mushrooms.string');
    expect(lines(log).some((id) => id.startsWith('mushrooms.boot'))).toBe(false);
  });

  it('is full of people with baskets once you tell, and she walks further', async () => {
    const { sim, log } = await answer('tell');
    const { world } = sim;
    expect(strings(world)).toBe(0);
    expect(lines(log).some((id) => id.startsWith('mushrooms.boot'))).toBe(true);
    again(sim);
    expect(far(outing(world).nook.field, world.define(PLACES, 'sorrel'))).toBeGreaterThan(790);
  }, 120_000);
});
