/** A tub of paint without a lid: from Luka's vats to a helicopter in another colour. */
import { beforeAll, describe, expect, it } from 'vitest';
import { quatToHeading, type SaveData, type SimFeature, type Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { tubAtHome } from '#app/debug/paint.ts';
import { daysLater, storySoFar } from '#app/debug/story.ts';
import { depot, Hold, type Crate } from '#features/cargo/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Coats, COATS, type Coat } from '#features/heron/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import { HOME, Outfit } from '#features/outfit/api.ts';
import { findPerson } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import { said, Talk } from '#features/talk/api.ts';
import { TEASEL } from '#features/teasel/api.ts';
import { COATS as SHOWN } from '#view/solid.ts';
import { toSite } from '#world/site.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Painted, Stains, type Stain } from './api.ts';
import { SHE } from './brush.ts';
import { colourOf, paintIn, type Paint } from './dyes.ts';
import { PRICE } from './sale.ts';

let features: SimFeature[];
const saved = new Map<string, SaveData>();
const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });

const until = (sim: Simulation, seconds: number, done: () => boolean): void => {
  for (let i = 0; i < seconds * 10 && !done(); i++) sim.advance(0.1);
  expect(done()).toBe(true);
};
const wait = (sim: Simulation, seconds: number): void => {
  for (let i = 0; i < seconds * 4; i++) sim.advance(0.25);
};
const park = (sim: Simulation, place: string): void => {
  const { x, z } = sim.world.define(PLACES, place);
  parkAt(sim, x, z);
};
const asked = ({ world }: Simulation): string | undefined => world.state(Radio).question?.id;
const answer = (sim: Simulation, id: string): void => {
  sim.send('radio:answer', { answer: id });
  sim.advance(0.25);
};
const you = ({ world }: Simulation): NonNullable<ReturnType<typeof playerCraft>> => playerCraft(world)!;
const aboard = (sim: Simulation): readonly Crate[] => sim.world.get(you(sim).entity, Hold)?.crates ?? [];
const coats = (sim: Simulation): readonly Coat[] => sim.world.get(you(sim).entity, Coats)?.list ?? [];
const floor = (sim: Simulation): readonly Stain[] => sim.world.get(you(sim).entity, Stains)?.list ?? [];
const tub = ({ world }: Simulation): Crate | undefined =>
  depot(world, HOME).find((c) => paintIn(c.kind) !== undefined);

/** Some dry morning after they have said what they want from you at Teasel. */
const start = async (hour = 9): Promise<Simulation> => {
  const sim = await startSim(features);
  sim.advance(1);
  storySoFar(sim, hour);
  sim.world.state(Talk).told['teasel.wants'] = { at: sim.world.time - 600 };
  sim.advance(1);
  return sim;
};
/** In the camp, with so much of a tub beside the pad. */
const inCamp = async (left: number, paint: Paint = 'madder', hour = 9): Promise<Simulation> => {
  const sim = await start(hour);
  park(sim, HOME);
  tubAtHome(sim, paint, left);
  return sim;
};
const atWork = (sim: Simulation): boolean => sim.world.state(Painted).job !== null;
/** Lets her finish, in as few seconds as an afternoon takes that somebody sleeps through. */
const finishes = (sim: Simulation): void => {
  until(sim, 60, () => atWork(sim));
  sim.send('clock:pass', { until: 15 });
  until(sim, 60, () => !atWork(sim));
};
/** And the next morning there is another tub. */
const nextTub = (sim: Simulation, paint: Paint, left: number): void => {
  daysLater(sim, 1, 9);
  tubAtHome(sim, paint, left);
  finishes(sim);
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await start();
  park(sim, TEASEL);
  until(sim, 60, () => asked(sim)?.startsWith('paint.offer.') === true);
  keep(sim, 'offer');
}, 60_000);

describe('Luka has a tub of it', () => {
  it('and is paid in money, which he has not seen for years', async () => {
    const sim = await from('offer');
    const { world } = sim;
    const { money } = world.state(Outfit);
    const paint = asked(sim)!.split('.').at(-1)!;
    answer(sim, 'take');
    expect(world.state(Outfit).money).toBe(money - PRICE);
    expect(world.state(Outfit).ledger[0]).toMatchObject({ what: 'paint.ledger', amount: -PRICE });
    until(sim, 60, () => aboard(sim).length === 1);
    expect(aboard(sim)[0]).toMatchObject({ kind: `paint-${paint}`, condition: 1, to: HOME });
    // Nobody wants to have anything flown while that stands behind your seat, and he has no second tub.
    wait(sim, 30);
    const { active, offer } = world.state(Jobs);
    expect([active, offer, asked(sim)]).toEqual([null, null, undefined]);
    keep(sim, 'loaded');
  });
});

describe('the way home', () => {
  /** Flies it there as fast as this, and lands. Returns what is left. */
  const flown = async (cruise: number): Promise<{ sim: Simulation; left: number }> => {
    const sim = await from('loaded');
    const { world } = sim;
    const pilot = new Autopilot(byCommand(sim));
    pilot.cruise = cruise;
    const { x, z } = world.define(PLACES, HOME);
    sim.send('flight:engine', { on: true });
    wait(sim, 20);
    pilot.goal = { x, z, land: true };
    const { craft } = you(sim);
    const home = (): boolean => craft.read.landed && Math.hypot(x - at().x, z - at().z) < 30;
    const at = (): { x: number; z: number } => world.need(you(sim).entity, Body).p;
    for (let i = 0; i < 400 * 20 && !home(); i++) {
      pilot.fly();
      sim.advance(0.05);
    }
    expect(home()).toBe(true);
    sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
    sim.send('flight:engine', { on: false });
    const left = aboard(sim)[0]!.condition;
    return { sim, left };
  };

  it('costs some of it, and that stays on the floor for good', async () => {
    const [slow, fast] = await Promise.all([flown(22), flown(36)]);
    expect(slow.left).toBeGreaterThan(0.85);
    expect(fast.left).toBeLessThan(slow.left);
    expect(fast.left).toBeGreaterThan(0.4);
    // Half a square metre for each litre, if it has not run together anywhere.
    const { sim } = fast;
    const wide = floor(sim).reduce((n, s) => n + Math.PI * s.r ** 2, 0);
    expect(wide).toBeGreaterThan(0.2);
    for (const s of floor(sim)) expect(Math.abs(s.x) + s.r).toBeLessThan(0.96);
    until(sim, 90, () => tub(sim) !== undefined);
    until(sim, 60, () => atWork(sim));
    expect(said('paint.begin')(sim.world)).toBe(true);
  }, 120_000);

  it('can cost all of it', async () => {
    const sim = await from('loaded');
    aboard(sim)[0]!.condition = 0.004;
    park(sim, HOME);
    until(sim, 90, () => said('paint.home.empty')(sim.world));
    wait(sim, 60);
    expect(sim.world.state(Painted).job).toBeNull();
    expect(coats(sim)).toEqual([]);
    hoverAt(sim, 400, 400, 200);
    wait(sim, 4);
    expect(tub(sim)).toBeUndefined();
  });
});

describe('Dagny paints it', () => {
  it('from the nose back, one side and then the other, with her own hands', async () => {
    const sim = await inCamp(1);
    const { world } = sim;
    until(sim, 60, () => coats(sim).length === 1 && coats(sim)[0]!.left > 0.02);
    const she = findPerson(world, SHE)!;
    const { p, q } = world.need(you(sim).entity, Body);
    const at = { x: p.x, z: p.z, heading: quatToHeading(q) };
    // Never in what she paints, and never out of reach of it.
    const beside = (): number => Math.abs(toSite(at, she.x, she.z).x);
    expect(she.works).toMatchObject({ does: 'brush', colour: colourOf('madder') });
    let least = Infinity;
    let was = 0;
    for (let i = 0; i < 4 * 500 && coats(sim)[0]!.right < 0.3; i++) {
      sim.advance(0.25);
      const { left, right } = coats(sim)[0]!;
      expect(left + right).toBeGreaterThanOrEqual(was);
      was = left + right;
      const own = toSite(at, she.x, she.z);
      if (own.z > -4 && own.z < 9) least = Math.min(least, beside());
      // The right side only when the left one is done.
      if (left < 0.99) expect(right).toBe(0);
    }
    expect(coats(sim)[0]!.right).toBeGreaterThan(0.29);
    expect(toSite(at, she.x, she.z).x).toBeGreaterThan(0);
    expect(least).toBeGreaterThan(0.5);
    expect(tub(sim)!.condition).toBeLessThan(0.5);
    keep(sim, 'half');
  }, 120_000);

  it('and it is done when you wake up', async () => {
    const sim = await inCamp(1, 'woad', 17);
    until(sim, 60, () => atWork(sim));
    sim.send('rest:begin', {});
    until(sim, 120, () => !atWork(sim));
    expect(coats(sim)).toMatchObject([{ colour: colourOf('woad') }]);
    const [{ left, right }] = coats(sim) as [Coat];
    expect(Math.min(left, right)).toBeGreaterThan(0.99);
    expect(tub(sim)!.condition).toBe(0);
    expect(findPerson(sim.world, SHE)!.works).toBeNull();
  });

  it('as far as it goes, and as far on one side as on the other', async () => {
    const sim = await inCamp(0.44);
    finishes(sim);
    const [{ left, right }] = coats(sim) as [Coat];
    expect(left).toBeCloseTo(0.5, 1);
    expect(right).toBeCloseTo(left, 2);
    // With the next tub she goes on where the last one ended.
    nextTub(sim, 'madder', 0.3);
    expect(coats(sim)).toHaveLength(1);
    expect(coats(sim)[0]!.left).toBeCloseTo(0.5 + 0.3 / 0.88, 1);
  });

  it('and waits for you with the brush if you leave in the middle', async () => {
    const sim = await from('half');
    const { world } = sim;
    sim.send('flight:engine', { on: true });
    until(sim, 5, () => world.state(Painted).job === null);
    until(sim, 60, () => playerCraft(world)!.craft.engine === 'running');
    const { left, right } = coats(sim)[0]!;
    hoverAt(sim, 1120, -500, 90, 0, 20);
    wait(sim, 20);
    // Somebody down there has eyes in her head.
    until(sim, 60, () => said('paint.seen.half')(world));
    expect(coats(sim)[0]).toMatchObject({ left, right });
    park(sim, HOME);
    until(sim, 90, () => coats(sim)[0]!.right > right);
    expect(said('paint.begin.again')(world)).toBe(true);
    expect(coats(sim)).toHaveLength(1);
  });

  it('over whatever is there, and nothing is kept that nobody sees', async () => {
    const sim = await inCamp(1, 'woad');
    finishes(sim);
    for (const [paint, left] of [
      ['weld', 0.5],
      ['madder', 0.2],
      ['green', 0.1],
    ] as const) {
      nextTub(sim, paint, left);
      expect(coats(sim).at(-1)!.colour).toBe(colourOf(paint));
      expect(coats(sim).length).toBeLessThanOrEqual(COATS);
    }
    nextTub(sim, 'woad', 1);
    nextTub(sim, 'madder', 0.3);
    expect(coats(sim).map((c) => c.colour)).toEqual([colourOf('woad'), colourOf('madder')]);
  }, 120_000);
});

it('is as many coats as the picture can show', () => {
  expect(COATS).toBe(SHOWN);
});
