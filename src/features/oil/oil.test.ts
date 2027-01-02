/** Lamp oil for Sorrel: four drums in a net from the camp onto a tablecloth between the houses, and from there into a rack. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { toSite } from '#world/site.ts';
import { parkAt } from '#app/debug/hover.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
import { hoursAt } from '#features/clock/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { Person, findPerson } from '#features/people/api.ts';
import { PLACES } from '#features/places/api.ts';
import { rigging } from '#features/rig/api.ts';
import { inStock, putBy, useUp } from '#features/stock/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { DRUM, DRUMS, LIGHT, Oil, OIL, TOWN } from './api.ts';
import { netOf } from './net.ts';
import { drumAt } from './roll.ts';
import { ROUND, squareAt } from './town.ts';
import { far } from './way.ts';

const STORY = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap'],
  ...['casper.home', 'heavy.flour'],
];

let features: SimFeature[];
/** The net has just been hung into the hook; it hangs low over the middle of the cloth; two drums roll at once. */
let hooked: SaveData;
let above: SaveData;
let rolling: SaveData;
let whole: Happened[];
/** What one hears on the way to the hook, and for a while after it. */
let ear: Ear;
/** How near anybody was to the net on the ground while it hung over the town, and how far a drum got in a twentieth second. */
let nearest = Infinity;
let furthest = 0;
/** How near two drums came to each other that were both on their way, and how near one came to Hedda's wall. */
let between = Infinity;
let wall = Infinity;

const net = (world: World) => netOf(world)!;
const at = (world: World): number => far(net(world).body.p, squareAt(world));
const high = (world: World): number => {
  const { p } = net(world).body;
  return p.y - world.use(Ground).height(p.x, p.z);
};
const stage = (world: World): string | undefined => world.state(Jobs).active?.stage;
const lines = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => (e.data as { line: string }).line);

const begin = async (hour: number, story: readonly string[] = STORY): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, story);
  // The big crates came yesterday.
  for (const d of sim.world.state(Jobs).done)
    if (d.about === 'heavy.flour') Object.assign(d, { hour: hoursAt(sim.world) });
  return sim;
};
const from = async (save: SaveData): Promise<{ sim: Simulation; world: World; log: Happened[] }> => {
  const sim = await startSim(features, { save });
  return { sim, world: sim.world, log: follow(sim) };
};

/** Hedda's wall on this side, in the axes of the town: from there on things are inside her house. */
const inHouse = (world: World, x: number, z: number): number => {
  const p = toSite(world.define(PLACES, TOWN), x, z);
  return (p.x + 5.8) * 0.991 - (p.z - 28.6) * 0.134;
};
const watch = (world: World, before: Map<number, { x: number; y: number; z: number }>): void => {
  const s = world.state(Oil);
  if (s.net !== null && net(world).slung.up && at(world) < 60)
    for (const [, p] of world.query(Person))
      if (!p.aboard) nearest = Math.min(nearest, far(p, net(world).body.p));
  const now = s.rolls.map((r) => ({ r, ...drumAt(world, r) }));
  for (const { r, p } of now) {
    const was = before.get(r.drum);
    if (was) furthest = Math.max(furthest, Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z));
    before.set(r.drum, { ...p });
    if (r.at > 0) wall = Math.min(wall, inHouse(world, p.x, p.z));
    for (const o of now)
      if (o.r.drum > r.drum && o.r.at > 0 && r.at > 0) between = Math.min(between, far(o.p, p));
  }
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await begin(15.9);
  const { world } = sim;
  whole = follow(sim);
  ear = await Ear.on(sim);
  const hears = (done: () => boolean) => (): boolean => {
    ear.frame(0.05);
    return done();
  };
  play(
    sim,
    hears(() => stage(world) === 'fly'),
    120,
  );
  hooked = sim.save();
  play(
    sim,
    hears(() => {
      watch(world, new Map());
      return at(world) < 0.9 && high(world) < 2.2;
    }),
    200,
  );
  above = sim.save();
  const before = new Map<number, { x: number; y: number; z: number }>();
  play(sim, () => world.state(Oil).rolls.filter((r) => r.at > 1).length === 2, 90);
  rolling = sim.save();
  play(
    sim,
    () => {
      watch(world, before);
      return world.state(Jobs).slip !== null;
    },
    90,
  );
  play(sim, () => whole.some((e) => e.type === 'oil:done') && !world.state(Oil).cloth, 90);
}, 240_000);

describe('lamp oil for Sorrel', () => {
  it('is hung into the hook, set down on a tablecloth, rolled away and paid for by the drum', () => {
    const paid = whole.find((e) => e.type === 'jobs:paid')!.data as { slip: { total: number } };
    expect(paid.slip.total).toBeGreaterThanOrEqual(DRUMS * 90 + 60);
    expect(whole.some((e) => e.type === 'flight:crash' || e.type === 'hook:hurt')).toBe(false);
    expect(whole.filter((e) => e.type === 'oil:racked')).toHaveLength(DRUMS);
    const said = lines(whole);
    for (const line of [
      'oil.call.1',
      'oil.take.1',
      'oil.lifted',
      'oil.near',
      'oil.set',
      'oil.rolls',
      'oil.thanks',
    ])
      expect(said).toContain(line);
    // And nobody talks about what did not happen.
    expect(said.filter((l) => /^oil\..*(again|off|far|leaks|lost|kneel)/.test(l))).toEqual([]);
  });

  it('is not explained to somebody who has already hooked it on', () => {
    const ids = ear.heard.map((h) => h.id);
    const on = ids.findIndex((id) => id.startsWith('oil.hooked'));
    expect(on).toBeGreaterThan(0);
    expect(ids.slice(on).filter((id) => id.startsWith('oil.take'))).toEqual([]);
  });

  it('comes down where nobody stands', () => {
    expect(nearest).toBeGreaterThan(5);
  });

  it('rolls without a jump, clear of the wall and of the drum before it', () => {
    // A twentieth of a second at the pace of somebody who walks.
    expect(furthest).toBeGreaterThan(0.03);
    expect(furthest).toBeLessThan(0.1);
    expect(between).toBeGreaterThan(2 * ROUND);
    expect(wall).toBeGreaterThan(ROUND);
  });

  it('goes on rolling in a saved game', async () => {
    const { sim, world } = await from(rolling);
    const before = world.state(Oil).rolls.map((r) => r.at);
    sim.advance(1);
    expect(world.state(Oil).rolls.every((r, i) => r.at > before[i]!)).toBe(true);
    play(sim, () => world.state(Oil).rack.length === DRUMS, 60);
    expect(inStock(world, TOWN, OIL)).toBe(DRUMS * DRUM);
  });

  it('is all put away when hours go by', async () => {
    const { sim, world } = await from(rolling);
    sim.send('clock:pass', { until: 21 });
    sim.advance(20);
    const s = world.state(Oil);
    expect(s).toMatchObject({ net: null, unload: null, rolls: [], crew: {}, cloth: false });
    expect(s.rack).toHaveLength(DRUMS);
    // And the lamps have been lit with one of them.
    expect(inStock(world, TOWN, OIL)).toBe((DRUMS - 1) * DRUM);
    for (const who of ['oleg', 'yara', 'hedda'])
      expect(findPerson(world, who)).toMatchObject({ busy: null, holds: null });
  });

  it('pays less for a net that was dropped, and the empty drums stay where they are', async () => {
    const { sim, world, log } = await from(above);
    sim.send('hook:free', {});
    play(sim, () => world.state(Jobs).slip !== null, 120);
    const { drums } = log.find((e) => e.type === 'oil:set')!.data as { drums: number };
    expect(drums).toBeGreaterThan(0);
    expect(drums).toBeLessThan(DRUMS);
    expect(world.state(Jobs).slip!.total).toBe(drums * 90 + 60);
    expect(world.state(Oil).rack).toHaveLength(drums);
    expect(netOf(world)).toBeDefined();
    expect(lines(log)).toContain('oil.set.leaks');
    // Once nobody looks somebody clears it away.
    sim.advance(5);
    const pad = world.define(PLACES, 'larkspur');
    parkAt(sim, pad.x, pad.z, pad.heading);
    sim.advance(5);
    expect(world.state(Oil)).toMatchObject({ net: null, unload: null });
    // And Hedda wants her tablecloth back.
    sim.advance(40);
    expect(world.state(Oil).cloth).toBe(false);
  });

  it('is lost if it falls into a field', async () => {
    const { sim, world, log } = await from(hooked);
    const pad = world.define(PLACES, 'larkspur');
    play(sim, () => net(world).slung.up && far(net(world).body.p, pad) > 150 && high(world) > 12, 60);
    sim.send('hook:free', {});
    sim.advance(8);
    expect(log.find((e) => e.type === 'jobs:failed')?.data).toMatchObject({ why: 'lost' });
    expect(lines(log)).toContain('oil.lost');
  });

  it('is hung up once more if it is let go in the camp', async () => {
    const { sim, world } = await from(hooked);
    sim.send('hook:free', {});
    sim.advance(1);
    expect(stage(world)).toBe('hook');
    play(sim, () => stage(world) === 'fly' && net(world).slung.up, 90);
    expect(rigging(world, net(world).entity)?.does).toBe('clears');
  });
});

describe('the call for it', () => {
  const offer = ({ world }: Simulation): string | undefined => world.state(Jobs).offer?.about;
  it.each([
    ['late in the afternoon', 15.9, STORY, true],
    ['not before', 15, STORY, false],
    ['not for a street without its lamplighter', 15.9, STORY.filter((s) => s !== 'casper.home'), false],
    ['not before the wire hangs over the gorge', 15.9, STORY.filter((s) => s !== 'wire-gap'), false],
    ['not while there is enough', 15.9, [...STORY, LIGHT], false],
  ] as const)('comes %s', async (_, hour, story, comes) => {
    const sim = await begin(hour, story);
    sim.advance(18);
    expect(offer(sim) === LIGHT).toBe(comes);
  });

  it('comes again once the lamps have burnt it', async () => {
    const sim = await begin(15.9, [...STORY, LIGHT]);
    const { world } = sim;
    sim.advance(3);
    expect(world.state(Oil)).toMatchObject({ built: true, rack: [{}, {}, {}, {}] });
    useUp(world, TOWN, OIL, DRUM / 2);
    sim.advance(3);
    expect(world.state(Oil).rack).toHaveLength(4);
    for (let left = DRUMS - 1; left >= 0; left--) {
      for (const until of [6.2, 15.9]) {
        sim.send('clock:pass', { until });
        sim.advance(18);
      }
      expect(world.state(Oil).rack).toHaveLength(left);
      expect(offer(sim) === LIGHT).toBe(left === 0);
    }
  });

  it('comes before the supper, which can wait longer, when somebody has slept until the evening', async () => {
    const sim = await begin(12, [...STORY, 'hay.hats']);
    daysLater(sim, 1, 12);
    const { world } = sim;
    const log = follow(sim);
    const offers = (): string[] =>
      log
        .filter((e) => e.type === 'jobs:offered')
        .map((e) => (e.data as { job: { about: string } }).job.about);
    sim.send('rest:begin', {});
    sim.advance(40);
    expect(offers()).toEqual([LIGHT]);
    play(sim, () => world.state(Jobs).active?.about === 'lineside.supper');
    expect(offers()).toEqual([LIGHT, 'lineside.supper']);
  });

  it('finds the rack as full as the cellars', async () => {
    const sim = await begin(12);
    putBy(sim.world, TOWN, OIL, DRUM * 2.2);
    sim.advance(3);
    expect(sim.world.state(Oil)).toMatchObject({ built: true, rack: [{}, {}, {}] });
  });
});
