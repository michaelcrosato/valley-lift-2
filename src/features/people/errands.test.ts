/** People who are somewhere for a reason of their own: in a queue, or at work where one sees them through a hatch. */
import { beforeAll, describe, expect, it } from 'vitest';
import { defineSim, type SimFeature, type Simulation, type World } from '#kernel/index.ts';
import { fromSite, toSite } from '#world/site.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { hoursAt } from '#features/clock/api.ts';
import { PLACES, standAt, type Block } from '#features/places/api.ts';
import { allFeatures, only, startSim } from '../../../tests/support/headless.ts';
import {
  engage,
  ERRANDS,
  findPerson,
  gapTo,
  homeOf,
  housed,
  indoors,
  letGo,
  passing,
  upSteps,
  type Errand,
  type PersonData,
  type Wall,
} from './api.ts';

/** What the people in the test are out for, and what else there is for them. */
const wants: Record<string, Errand | undefined> = {};
const others: Record<string, Errand | undefined> = {};
const reasons = defineSim({
  id: 'test',
  requires: ['people'],
  content: [ERRANDS.entry('test', (_, p) => wants[p.who]), ERRANDS.entry('others', (_, p) => others[p.who])],
});

let features: SimFeature[];
beforeAll(async () => {
  features = [...only(await allFeatures(), 'sorrel', 'player', 'showers'), reasons];
});
const start = async (hour: number): Promise<Simulation> => {
  for (const all of [wants, others]) for (const who of Object.keys(all)) all[who] = undefined;
  const sim = await startSim(features);
  sim.send('clock:pass', { until: hour });
  sim.advance(1);
  return sim;
};
const spot = (world: World, name: string): Errand => {
  const p = world.define(PLACES, 'sorrel');
  return { ...standAt(p, p.spots![name]!) };
};
const wallOf = (world: World, b: Block): Wall => ({
  ...standAt(world.define(PLACES, 'sorrel'), b),
  wide: b.size[0],
  long: b.size[2],
});
const person = (world: World, who: string): PersonData => findPerson(world, who)!;
const away = (p: PersonData, q: { x: number; z: number } | undefined): number =>
  q ? Math.hypot(p.x - q.x, p.z - q.z) : Infinity;

describe('people with a reason of their own', () => {
  it('run from under a low rotor, but not into a house', async () => {
    const sim = await start(10);
    const { world } = sim;
    const place = world.define(PLACES, 'sorrel');
    const counter = spot(world, 'counter');
    wants.yara = { ...counter, stays: true };
    sim.advance(60);
    expect(away(person(world, 'yara'), counter)).toBeLessThan(0.2);
    // Between her and the helicopter there is nothing, and behind her is the baker's wall.
    const from = fromSite(place.site, 9.4, 14.6);
    let nearest = Infinity;
    for (let i = 0; i < 60; i++) {
      if (i % 4 === 0) hoverAt(sim, from.x, from.z, 5, 0);
      sim.advance(0.25);
      const p = person(world, 'yara');
      for (const b of place.solids!) nearest = Math.min(nearest, gapTo(wallOf(world, b), p));
    }
    expect(nearest).toBeGreaterThan(0.1);
    expect(away(person(world, 'yara'), from)).toBeGreaterThan(9.5);
  });

  it('stay in a queue when a helicopter comes, while everybody else goes to meet it', async () => {
    const sim = await start(10);
    const { world } = sim;
    const [queue, well] = [spot(world, 'queue'), spot(world, 'shop')];
    wants.yara = { ...queue, stays: true };
    wants.oleg = well;
    sim.advance(60);
    expect(away(person(world, 'yara'), queue)).toBeLessThan(0.2);
    expect(away(person(world, 'oleg'), well)).toBeLessThan(0.2);
    const { x, z } = world.define(PLACES, 'sorrel');
    for (let t = 0; t < 30; t += 0.25) {
      hoverAt(sim, x + 60, z - 60, 40);
      sim.advance(0.25);
    }
    expect(away(person(world, 'yara'), queue)).toBeLessThan(0.2);
    expect(away(person(world, 'oleg'), homeOf(world, person(world, 'oleg'), 'meet'))).toBeLessThan(0.5);
    // Somebody who needs her gets her all the same, and then she goes back.
    expect(engage(world, 'yara', 'test')).toBeDefined();
    letGo(world, 'yara', 'test');
    wants.yara = undefined;
    sim.advance(60);
    expect(away(person(world, 'yara'), queue)).toBeGreaterThan(5);
  });

  it('do what is idle only as long as there is nothing else', async () => {
    const sim = await start(10);
    const { world } = sim;
    const [queue, well] = [spot(world, 'queue'), spot(world, 'well')];
    wants.yara = { ...well, stays: true, idle: true };
    sim.advance(40);
    expect(away(person(world, 'yara'), well)).toBeLessThan(0.2);
    others.yara = { ...queue, stays: true };
    sim.advance(40);
    expect(away(person(world, 'yara'), queue)).toBeLessThan(0.2);
  });

  it('stop where they are and turn their back on it, to shield what they have in their arms', async () => {
    const sim = await start(10);
    const { world } = sim;
    const yara = person(world, 'yara');
    wants.yara = { ...spot(world, 'queue'), stays: true };
    sim.advance(4);
    expect(yara.way.length).toBeGreaterThan(0);
    const at = { x: yara.x, z: yara.z };
    wants.yara = { ...at, heading: 0, stays: true, shields: true };
    for (let t = 0; t < 5; t += 0.25) {
      hoverAt(sim, at.x + 30, at.z, 20);
      sim.advance(0.25);
    }
    expect(away(yara, at)).toBeLessThan(0.5);
    // It is east of her, and she looks west.
    expect(Math.sin(yara.heading)).toBeLessThan(-0.9);
  });

  it('leave it for a shower, unless they have something to put on or do not care', async () => {
    const sim = await start(13.5);
    const { world } = sim;
    sim.send('showers:none', { none: true });
    const queue = spot(world, 'queue');
    for (const who of ['hedda', 'tilda']) wants[who] = { ...queue, stays: true };
    sim.advance(60);
    const { x, z } = world.define(PLACES, 'sorrel');
    sim.send('showers:add', { from: hoursAt(world), lasts: 4, x, z, vx: 0, vz: 0, wide: 700, hard: 0.9 });
    sim.advance(90);
    expect(away(person(world, 'tilda'), queue)).toBeLessThan(0.2);
    expect(away(person(world, 'hedda'), homeOf(world, person(world, 'hedda'), 'dry'))).toBeLessThan(0.5);
    // What cannot wait is done in the rain.
    wants.hedda = { ...queue, soaks: true };
    sim.advance(60);
    expect(away(person(world, 'hedda'), queue)).toBeLessThan(0.2);
  });

  it('are up in the middle of the night if it has to be', async () => {
    const sim = await start(3);
    const { world } = sim;
    wants.yara = { ...spot(world, 'well'), stays: true };
    wants.oleg = { ...spot(world, 'well-side'), stays: true, wakes: true };
    sim.advance(60);
    expect(indoors(world, person(world, 'yara'))).toBe(true);
    expect(away(person(world, 'oleg'), spot(world, 'well-side'))).toBeLessThan(0.2);
  });

  it('go in by the door, and are seen again behind the hatch, as high as the street', async () => {
    const sim = await start(10);
    const { world } = sim;
    const place = world.define(PLACES, 'sorrel');
    const door = place.spots!['oleg-in']!;
    const hedda = person(world, 'hedda');
    wants.hedda = { ...spot(world, 'bakery'), stays: true };
    const seen: string[] = [];
    let opened = false;
    for (let t = 0; t < 90; t += 0.1) {
      sim.advance(0.1);
      opened ||= passing(world, place, door);
      const now = indoors(world, hedda) ? 'in' : housed(world, hedda) ? 'hatch' : 'out';
      if (seen.at(-1) !== now) seen.push(now);
      // Nobody walks through a wall of that house: outside its door, she is either before it or out of sight.
      const { x, z } = toSite(world.define(PLACES, 'sorrel'), hedda.x, hedda.z);
      if (now === 'out') expect(Math.hypot(x - 19.5, z - 24)).toBeGreaterThan(3.2);
    }
    expect(seen).toEqual(['out', 'in', 'hatch']);
    expect(opened).toBe(true);
    expect(away(hedda, spot(world, 'bakery'))).toBeLessThan(0.2);
    expect(upSteps(world, hedda)).toBe(0);
    // And from there to the oven, in the same house.
    wants.hedda = { ...spot(world, 'oven'), stays: true };
    seen.length = 0;
    for (let t = 0; t < 20; t += 0.1) {
      sim.advance(0.1);
      expect(housed(world, hedda)).toBe(true);
    }
    expect(away(hedda, spot(world, 'oven'))).toBeLessThan(0.2);
  });
});
