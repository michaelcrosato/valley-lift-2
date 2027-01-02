/** Four crates of flour, one more than the book allows: a run-up over the meadow, or no way out of the camp. */
import { beforeAll, describe, expect, it } from 'vitest';
import { wrapAngle, type SaveData, type SimFeature, type Simulation, type World } from '#kernel/index.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { nextUp, storySoFar } from '#app/debug/story.ts';
import { hoursAt, rushing } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { Jobs, objective } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson, freeAt, type PersonData } from '#features/people/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { inStock, useUp } from '#features/stock/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { HEAVY, heavy } from './api.ts';
import { sight } from './oleg.ts';
import { OUT } from './way.ts';

let features: SimFeature[];
/** On the pad at home with all of it aboard, and the doors just closed. */
let loaded: SaveData;

const STORY = ['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', 'casper.home'];
const stage = (world: World): string | undefined => world.state(Jobs).active?.stage;

beforeAll(async () => {
  features = await allFeatures();
  const sim = await startSim(features);
  storySoFar(sim, 9.2, STORY);
  nextUp(sim, HEAVY);
  play(sim, () => stage(sim.world) === 'fly', 150);
  loaded = sim.save();
}, 120_000);

const start = async (): Promise<{ sim: Simulation; log: Happened[] }> => {
  const sim = await startSim(features, { save: loaded });
  return { sim, log: follow(sim) };
};
const fly = (sim: Simulation, seconds: number, stick: { pitch?: number; climb?: number }): void => {
  sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0, ...stick });
  sim.advance(seconds);
};
const said = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => (e.data as { line: string }).line);
const height = (sim: Simulation): number => playerCraft(sim.world)!.craft.read.height;
const DEG = Math.PI / 180;

describe('four crates of flour', () => {
  it('are flown to Oleg by the autopilot, low over the meadow first', async () => {
    const { sim, log } = await start();
    const { world } = sim;
    const before = inStock(world, 'sorrel', 'flour');
    const pad = world.define(PLACES, HOME);
    let highest = 0;
    expect(heavy(world)).toBe(true);
    expect(objective(world)?.target).toMatchObject(OUT);
    play(sim, () => {
      const you = playerAt(world)!;
      if (Math.hypot(you.x - pad.x, you.z - pad.z) < 60 && stage(world) === 'fly')
        highest = Math.max(highest, height(sim));
      return world.state(Jobs).slip !== null;
    });
    // It cannot get higher than this standing still, and does not try.
    expect(highest).toBeLessThan(6);
    expect(log.some((e) => e.type === 'flight:crash')).toBe(false);
    expect(world.state(Jobs).slip!.total).toBeGreaterThanOrEqual(600);
    expect(inStock(world, 'sorrel', 'flour')).toBeGreaterThan(before + 1700);
    // She talks you through it, and says nothing about what is not happening.
    const lines = said(log).filter((l) => l.startsWith('heavy.'));
    expect(lines.some((l) => l.startsWith('heavy.up.'))).toBe(true);
    expect(lines.some((l) => l.startsWith('heavy.flies.'))).toBe(true);
    expect(lines).toContain('heavy.down');
    expect(lines.filter((l) => /stuck|stops|trees|mast|sinks|still/.test(l))).toEqual([]);
  });

  it('end with Oleg sitting on them, until he has rested or you come too close', async () => {
    const { sim, log } = await start();
    const { world } = sim;
    const town = world.define(PLACES, 'sorrel');
    hoverAt(sim, town.x, town.z, 8, town.heading);
    play(sim, () => world.state(Jobs).slip !== null, 200);
    expect(said(log)).toContain('heavy.thanks');
    const oleg = (): PersonData => findPerson(world, 'oleg')!;
    const you = playerCraft(world)!;
    // Looks at whoever brought it, and somebody who walks over to see it stands clear of everything.
    sim.advance(6);
    const he = oleg();
    expect(he).toMatchObject({ rests: 'sits', busy: 'heavy' });
    expect(he.y! - world.use(Ground).height(he.x, he.z)).toBeGreaterThan(0.4);
    const from = sight(world, you.entity)!.from!;
    expect(freeAt(world, from, 0.35, ['oleg'])).toBe(true);
    const looks = Math.atan2(from.x - he.x, he.z - from.z);
    expect(Math.abs(wrapAngle(looks - he.heading))).toBeLessThan(0.9);

    const later = await startSim(features, { save: sim.save() });
    later.advance(80);
    expect(findPerson(later.world, 'oleg')).toMatchObject({ rests: null, y: null, busy: null });

    // A rotor that comes over him is another matter.
    hoverAt(sim, he.x + 2, he.z, 5, 0);
    sim.advance(3);
    expect(oleg()).toMatchObject({ rests: null, y: null, busy: null });
  });

  it('do not go straight up, and Dagny says what to do instead', async () => {
    const { sim, log } = await start();
    fly(sim, 25, { climb: 1 });
    expect(height(sim)).toBeGreaterThan(3);
    expect(height(sim)).toBeLessThan(11);
    // The nose still points at the wood.
    expect(said(log)).toContain('heavy.stuck.turn');
    expect(objective(sim.world)?.text).toBe('heavy.goal.out');
  });

  it('get away from the pad with everything held forward, by somebody who has not read a word', async () => {
    const { sim, log } = await start();
    const { x, z } = sim.world.define(PLACES, HOME);
    hoverAt(sim, x, z, 1, 220 * DEG);
    fly(sim, 24, { pitch: 1, climb: 1 });
    expect(height(sim)).toBeGreaterThan(24);
    expect(log.some((e) => e.type === 'flight:crash')).toBe(false);
    sim.advance(1);
    expect(objective(sim.world)?.text).not.toBe('heavy.goal.out');
  });

  it.each([
    ['the wood', 140, 1, 'heavy.trees'],
    ['the camp', 344, 0.5, 'heavy.mast'],
  ])('bring a warning before they are flown into %s', async (_, heading, pitch, line) => {
    const { sim, log } = await start();
    const { x, z } = sim.world.define(PLACES, HOME);
    const h = heading * DEG;
    hoverAt(sim, x - Math.sin(h) * 20, z + Math.cos(h) * 20, 3, h, 4);
    const warned = (): boolean => said(log).some((l) => l.startsWith(line));
    for (let t = 0; t < 30 && !warned(); t += 0.5) fly(sim, 0.5, { pitch });
    expect(warned()).toBe(true);
    // Early enough for somebody who takes two seconds to let go.
    fly(sim, 2, { pitch });
    fly(sim, 14, {});
    expect(log.some((e) => e.type === 'flight:crash')).toBe(false);
    expect(playerCraft(sim.world)!.craft.read.speed).toBeLessThan(1.5);
  });

  it('are asked for on the second day, and again when there is little left', async () => {
    const sim = await startSim(features);
    const { world } = sim;
    const asked = (): boolean => world.content(HAULS).get(HEAVY)!.when!(world);
    storySoFar(sim, 9.2, STORY);
    sim.advance(0.2);
    while (rushing(world)) sim.advance(0.2);
    const { done } = world.state(Jobs);
    const flour = done.findIndex((d) => d.about === 'sorrel.flour');
    done[flour] = { ...done[flour]!, hour: hoursAt(world) - 3 };
    expect(asked()).toBe(false);
    done[flour] = { ...done[flour], hour: hoursAt(world) - 20 };
    expect(asked()).toBe(true);
    // It came yesterday, and Oleg has used up what there was.
    done.push({ ...done[flour], about: HEAVY });
    useUp(world, 'sorrel', 'flour', 1e6);
    expect(asked()).toBe(false);
    done.push({ ...done.pop()!, hour: hoursAt(world) - 50 });
    expect(asked()).toBe(true);
  });
});
