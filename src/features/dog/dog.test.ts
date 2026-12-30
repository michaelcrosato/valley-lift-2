/** A stray dog, a camp and a helicopter. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { storySoFar } from '#app/debug/story.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { playerCraft } from '#features/flight/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { PLACES } from '#features/places/api.ts';
import { Body } from '#features/physics/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Dog, type DogData } from './api.ts';

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

interface Camp {
  readonly sim: Simulation;
  readonly dog: DogData;
  /** What has happened to the dog, in order. */
  readonly seen: string[];
  /** From the dog to the middle of the helicopter. */
  readonly away: () => number;
  /** Lets so many seconds go by, or fewer when this comes true. */
  readonly wait: (seconds: number, done?: () => boolean) => void;
}
const camp = async (done?: readonly string[]): Promise<Camp> => {
  const sim = await startSim(features);
  storySoFar(sim, 10, done);
  const { world } = sim;
  const dog = world.state(Dog);
  const seen: string[] = [];
  sim.listen((e) => {
    if (e.type.startsWith('dog:')) seen.push(e.type);
  });
  return {
    ...{ sim, dog, seen },
    away() {
      const { p } = world.need(playerCraft(world)!.entity, Body);
      return Math.hypot(p.x - dog.x, p.z - dog.z);
    },
    wait(seconds, until) {
      const end = world.time + seconds;
      while (world.time < end && !until?.()) sim.advance(0.1);
    },
  };
};

describe('the dog at the camp', () => {
  it('is not there before you have worked for a while', async () => {
    const { dog, wait } = await camp(['emil.radio']);
    wait(20);
    expect(dog.stage).toBe('hidden');
  });

  it('comes nearer as long as it is quiet, and then it stays', async () => {
    const { sim, dog, seen, away, wait } = await camp();
    wait(30, () => seen.includes('dog:seen'));
    expect(dog.stage).toBe('shy');
    expect(away()).toBeGreaterThan(15);
    wait(60, () => seen.includes('dog:nearer'));
    expect(away()).toBeLessThan(20);
    wait(90, () => dog.stage === 'home');
    expect(seen).toEqual(['dog:seen', 'dog:nearer', 'dog:stays']);
    // Right at the door, and not in it.
    expect(away()).toBeGreaterThan(1.3);
    expect(away()).toBeLessThan(5);
    // And it answers to its name, which nobody meant to give it.
    wait(40, () => seen.filter((e) => e === 'dog:barks').length >= 4);
    expect(seen.filter((e) => e === 'dog:barks')).toHaveLength(4);
    expect(said('dog.stays')(sim.world)).toBe(true);
  });

  it('runs back when a rotor turns, and has not forgotten everything', async () => {
    const { sim, dog, seen, away, wait } = await camp();
    wait(80, () => seen.includes('dog:nearer'));
    const { entity } = playerCraft(sim.world)!;
    const { p } = sim.world.need(entity, Body);
    const [x, z, near, trust] = [p.x, p.z, away(), dog.trust];
    hoverAt(sim, x, z, 1.5);
    wait(6);
    expect(seen).toContain('dog:fled');
    expect(away()).toBeGreaterThan(near + 5);
    expect(dog.trust).toBeLessThan(trust);
    expect(dog.trust).toBeGreaterThan(0.2);
    parkAt(sim, x, z);
    wait(160, () => dog.stage === 'home');
    expect(dog.stage).toBe('home');
  });

  it('barks at whoever comes in, and sits at the door when it is quiet again', async () => {
    const { sim, dog, seen, wait, away } = await camp();
    wait(170, () => dog.stage === 'home');
    wait(60);
    const { x, z } = sim.world.define(PLACES, HOME);
    const { p } = sim.world.need(playerCraft(sim.world)!.entity, Body);
    const [px, pz] = [p.x, p.z];
    seen.length = 0;
    // From the west, over level ground, and straight for it.
    hoverAt(sim, x - 300, z, 60, Math.PI / 2, 15);
    wait(8);
    const barks = seen.filter((e) => e === 'dog:barks').length;
    expect(barks).toBeGreaterThanOrEqual(3);
    expect(barks).toBeLessThanOrEqual(5);
    parkAt(sim, px, pz);
    wait(40, () => seen.includes('dog:greets'));
    expect(seen).toContain('dog:greets');
    expect(away()).toBeLessThan(5);
  });

  it('is where it was in a game that has been saved', async () => {
    const { sim, dog, wait } = await camp();
    wait(45);
    const back = await startSim(features, { save: sim.save() });
    expect(back.world.state(Dog)).toEqual(dog);
  });
});
