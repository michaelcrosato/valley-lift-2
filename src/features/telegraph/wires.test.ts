/** Wires and a helicopter, on the real line beside the real road. */
import { beforeAll, describe, expect, it } from 'vitest';
import { hoverAt } from '#app/debug/hover.ts';
import { Craft, playerCraft, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import type { SaveData, SimFeature, Simulation } from '#kernel/index.ts';
import { endsOf, sagOf, WIRES } from '#world/line.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { fallen, join, legs, raise, seeTo, Telegraph, tiltOf, Wires, wiresNear, wiresOf } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

interface Spot {
  readonly span: number;
  /** The middle of the wires, how high they are there, and which way is across. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly dx: number;
  readonly dz: number;
}
/** The stretch with all its wires that has the fewest trees and the most level ground on the way across. */
const pick = (sim: Simulation, among?: readonly number[]): Spot => {
  const { line, up } = sim.world.use(Telegraph);
  const ground = sim.world.use(Ground);
  let best: (Spot & { bad: number }) | undefined;
  for (const [span, s] of line.spans.entries()) {
    if (among ? !among.includes(span) : up[span] !== (1 << WIRES) - 1) continue;
    const [a, b] = endsOf(line, s, 1);
    const x = (a.x + b.x) / 2;
    const z = (a.z + b.z) / 2;
    const long = Math.hypot(b.x - a.x, b.z - a.z);
    const dx = (b.z - a.z) / long;
    const dz = -(b.x - a.x) / long;
    let bad = 0;
    for (let d = -40; d <= 60; d += 10) {
      bad += 10 * ground.trees(x + dx * d, z + dz * d, 12).length;
      bad += Math.max(0, ground.height(x + dx * d, z + dz * d) - ground.height(x, z)) * 0.4;
    }
    // Near the edge of the map a gale turns everybody back.
    if (Math.max(Math.abs(x), Math.abs(z)) > 3000) continue;
    if ((among ?? long > 38) && bad < (best?.bad ?? Infinity))
      best = { span, x, y: (a.y + b.y) / 2 - sagOf(s, 1), z, dx, dz, bad };
  }
  if (!best || (!among && best.bad > 8)) throw new Error(`No open stretch: ${best?.bad}`);
  return best;
};

interface Flight {
  readonly sim: Simulation;
  readonly at: Spot;
  readonly craft: CraftData;
  readonly body: BodyData;
  readonly events: { type: string; data: Record<string, unknown> }[];
}
/** Puts the helicopter this far in front of the wires, with this part of it level with them. */
const approach = async (
  away: number,
  level: number,
  speed: number,
  sim?: Simulation,
  among?: readonly number[],
): Promise<Flight> => {
  sim ??= await startSim(features);
  const at = pick(sim, among);
  hoverAt(sim, at.x - at.dx * away, at.z - at.dz * away, 5, Math.atan2(at.dx, -at.dz), speed);
  const p = playerCraft(sim.world)!;
  const body = sim.world.need(p.entity, Body);
  body.p.y = at.y - level;
  p.craft.hold.height = body.p.y;
  const events: Flight['events'] = [];
  sim.listen((e) => {
    if (/^(telegraph|flight:(damage|crash))/.test(e.type)) events.push({ type: e.type, data: e.data });
  });
  return { sim, at, craft: sim.world.need(p.entity, Craft), body, events };
};
const cuts = (f: Flight): Record<string, unknown>[] =>
  f.events.filter((e) => e.type === 'telegraph:cut').map((e) => e.data);
const pitch = (f: Flight, stick: number, seconds: number): void => {
  f.sim.send('flight:stick', { pitch: stick, roll: 0, yaw: 0, climb: 0 });
  f.sim.advance(seconds);
};

describe('flying into the wires', () => {
  it('with the nose breaks them and does harm, but a sound helicopter gets away with it', async () => {
    const f = await approach(16, -0.3, 20);
    pitch(f, 0.5, 2);
    expect(cuts(f).length).toBe(WIRES);
    expect(cuts(f).every((c) => c.by === 'body')).toBe(true);
    expect(f.craft.wrecked).toBe(false);
    expect(f.craft.condition).toBeGreaterThan(0.3);
    expect(f.craft.condition).toBeLessThan(0.7);
    expect(f.sim.world.use(Telegraph).up[f.at.span]).toBe(0);
  });

  it('with the blades is worse, and the second time is the last', async () => {
    const f = await approach(16, 1.75, 14);
    pitch(f, 0.3, 2);
    expect(cuts(f).some((c) => c.by === 'rotor')).toBe(true);
    expect(f.craft.wrecked).toBe(false);
    expect(f.craft.condition).toBeLessThan(0.45);

    const again = await approach(16, 1.75, 14);
    again.craft.condition = 0.3;
    pitch(again, 0.3, 2);
    expect(again.craft.wrecked).toBe(true);
    expect(again.events.find((e) => e.type === 'flight:crash')?.data.cause).toBe('wire');
  });

  it('slowly only pushes back', async () => {
    const f = await approach(4.6, -0.3, 0.7);
    // Nobody at the controls: it wants to stop, and the first wire helps.
    pitch(f, 0, 6);
    expect(f.events.some((e) => e.type === 'telegraph:caught')).toBe(true);
    expect(cuts(f)).toEqual([]);
    expect(f.craft.condition).toBe(1);
  });

  it('is easily avoided from above', async () => {
    const f = await approach(30, -5, 20);
    pitch(f, 0.5, 3);
    expect(f.events).toEqual([]);
  });

  it('is remembered in a saved game', async () => {
    const f = await approach(16, -0.3, 20);
    pitch(f, 0.5, 2);
    const save = JSON.parse(JSON.stringify(f.sim.save())) as SaveData;
    const again = await startSim(features, { save });
    expect(again.world.use(Telegraph).up[f.at.span]).toBe(0);
    expect(again.world.state(Wires).count).toBe(WIRES);
  });
});

describe('a line that somebody mends', () => {
  /** From the bridge on, where most of it is down. */
  const [FROM, TO] = [112, 98];
  const mended = async (): Promise<Simulation> => {
    const sim = await startSim(features);
    const { world } = sim;
    seeTo(world, FROM);
    for (const { span, wire, pole } of legs(world.use(Telegraph).line, FROM, TO, 1)) {
      seeTo(world, pole);
      join(world, span, wire, pole);
    }
    return sim;
  };

  it('is one long wire, from insulator to insulator', async () => {
    const sim = await mended();
    const { line, up, live, seen } = sim.world.use(Telegraph);
    const way = legs(line, FROM, TO, 1);
    expect(way.length).toBe(FROM - TO);
    let at: { x: number; y: number; z: number } | undefined;
    let pole = FROM;
    let went = 0;
    for (const leg of way) {
      const s = line.spans[leg.span]!;
      const { from, to } = wiresOf(line)[leg.span]![leg.wire]!;
      const [here, there] = s.from === pole ? [from, to] : [to, from];
      if (at) expect(here).toEqual(at);
      went += Math.hypot(there.x - here.x, there.z - here.z);
      at = there;
      pole = leg.pole;
      // The two in the middle of an arm, and never one further out: a mended pole has no others.
      expect([1, 2]).toContain(leg.pin);
      expect(up[leg.span]! & (1 << leg.wire)).not.toBe(0);
      expect(live[leg.span]).toBe(1 << leg.wire);
      expect(seen[leg.pole]).toBe(1);
    }
    expect(pole).toBe(TO);
    expect(went).toBeGreaterThan(400);
    // There was hardly anything left to see to the way back either.
    const back = legs(line, TO, FROM, way.at(-1)!.pin);
    expect(back.map((l) => [l.span, l.wire]).reverse()).toEqual(way.map((l) => [l.span, l.wire]));
  });

  it('can be flown into where nothing hung before, and that is worse than an old one', async () => {
    const before = await startSim(features);
    const way = legs(before.world.use(Telegraph).line, FROM, TO, 1).map((l) => l.span);
    const bare = way.filter((s) => before.world.use(Telegraph).up[s] === 0);
    expect(bare.length).toBeGreaterThan(5);

    const f = await approach(14, -0.3, 18, await mended(), bare);
    pitch(f, 0.5, 2);
    expect(cuts(f).length).toBe(1);
    expect(cuts(f)[0]).toMatchObject({ live: true, by: 'body' });
    const { world } = f.sim;
    expect(world.use(Telegraph).up[f.at.span]).toBe(0);
    expect(fallen(world).map((w) => w.span)).toEqual([f.at.span]);
    // Until somebody has climbed up there once more. Then it is as if nothing had happened.
    const [w] = fallen(world);
    join(world, w!.span, w!.wire, FROM);
    expect(fallen(world)).toEqual([]);
    expect(world.use(Telegraph).live[f.at.span]).toBe(1 << w!.wire);
  });

  it('stays mended in a saved game, and a pole that is halfway up stays there', async () => {
    const sim = await mended();
    const half = sim.world.use(Telegraph).line.poles.findIndex((p, i) => p.broken && i < TO);
    raise(sim.world, half, 0.4);
    const save = JSON.parse(JSON.stringify(sim.save())) as SaveData;
    const [a, b] = [sim, await startSim(features, { save })].map((s) => s.world.use(Telegraph));
    for (const of of ['up', 'live', 'seen', 'raised'] as const) expect(b![of]).toEqual(a![of]);
    expect(b!.raised[half]).toBeCloseTo(0.4, 5);
    expect(b!.raised[FROM]).toBe(1);
  });

  it('gets new poles that come up out of the grass, and nothing else can be raised', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    const { line, raised } = world.use(Telegraph);
    const ground = world.use(Ground);
    const height = (x: number, z: number): number => ground.height(x, z);
    const broken = line.poles.flatMap((p, i) => (p.broken ? [i] : []));
    expect(broken.length).toBeGreaterThan(8);
    for (const i of broken) {
      const p = line.poles[i]!;
      // It lies along the ground, also where that falls away, and then stands up straight.
      const tilts = [0, 0.25, 0.5, 0.75, 1].map((share) => tiltOf(p, share, height));
      expect(tilts[0]).toBeGreaterThan(1);
      expect(tilts[4]).toBe(0);
      expect(tilts).toEqual([...tilts].sort((a, b) => b - a));
    }
    const sound = line.poles.findIndex((p) => !p.broken);
    raise(world, sound, 0.5);
    expect(raised[sound]).toBe(0);
  });
});

it('knows how far off the next wires are', async () => {
  const sim = await startSim(features);
  const at = pick(sim);
  const near = wiresNear(sim.world, at.x + at.dx * 30, at.z + at.dz * 30)!;
  expect(near.away).toBeGreaterThan(29);
  expect(near.away).toBeLessThan(31);
  expect(Math.abs(near.top - at.y)).toBeLessThan(1.6);
});
