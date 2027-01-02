/** Somebody who has to get home without being seen, his sister with a rifle, and his mother with a spoon. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation, World } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { standing } from '#features/factions/api.ts';
import { crash, playerCraft } from '#features/flight/api.ts';
import { GIVEN, Jobs } from '#features/jobs/api.ts';
import { unlit } from '#features/lights/api.ts';
import { astir, beside, findPerson, indoors } from '#features/people/api.ts';
import { PLACES, WINDOWS } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import { said } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow, type Happened } from '../../../tests/support/journey.ts';
import { Casper, type Stage } from './api.ts';

const LIFT = 'casper.home';
const WHOLE = 60_000;
let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

/** An evening at the camp, with a radio in Sorrel and a guard who has told you what her mother paints. */
const evening = async (
  hour = 19,
  { done, heard }: { readonly done?: readonly string[]; readonly heard?: readonly string[] } = {},
): Promise<Simulation> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, done, heard);
  sim.advance(20);
  return sim;
};
const offer = (world: World): string | undefined => world.state(Jobs).offer?.about;
const stage = (world: World): Stage => world.state(Casper).stage;
const window = (world: World): number => world.content(WINDOWS).get('window-hedda')!(world);

interface Trip {
  readonly lit?: boolean;
  /** What to tell his sister, if she asks. */
  readonly say?: 'truth' | 'half';
}
/** Flies until something is true, with the lights off or on, and does nothing but watch once somebody has got out. */
const fly = (sim: Simulation, done: () => boolean, { lit = false, say }: Trip = {}, most = 260): void => {
  const { world } = sim;
  const pilot = new Autopilot({
    ...byCommand(sim),
    yes() {
      if (world.state(Radio).question && say) sim.send('radio:answer', { answer: say });
      if (world.state(Jobs).offer) sim.send('jobs:accept', {});
    },
  });
  pilot.height = 90;
  const end = world.time + most;
  while (!done()) {
    if (world.time > end) throw new Error(`Nothing after ${most} s`);
    pilot.work();
    if (!lit && beside('casper')(world) && !unlit(world, playerCraft(world)!.entity))
      sim.send('lights:switch', {});
    sim.advance(0.05);
  }
};
const boarded = (sim: Simulation): (() => boolean) => {
  return () => beside('casper')(sim.world) && sim.world.state(Jobs).active?.stage === 'fly';
};
/** Straight to where the river gorge begins, which saves a minute. */
const skip = (sim: Simulation): void => {
  hoverAt(sim, -560, 520, 100, 0.76, 26);
};
const types = (log: readonly Happened[], some: RegExp): string[] =>
  log.map((e) => e.type).filter((t) => some.test(t));

describe('the passenger after dark', () => {
  it('is only spoken of in the dark, to somebody who knows his mother and his sister', async () => {
    expect(offer((await evening(19)).world)).toBe(LIFT);
    expect(offer((await evening(7.5)).world)).toBe('sorrel.stores');
    expect(offer((await evening(19, { heard: ['emil.net'] })).world)).toBe(undefined);
  });

  it('stays in his tent when it gets light, and is there again the next evening', async () => {
    // There is something else to do too, and that can wait.
    const sim = await evening(19, { done: ['emil.radio', 'sorrel.flour'] });
    const { world } = sim;
    expect(offer(world)).toBe(LIFT);
    const log = follow(sim);
    sim.send('clock:pass', { until: 5 });
    sim.advance(10);
    expect(types(log, /withdrawn/)).toHaveLength(1);
    expect(offer(world)).toBe('sorrel.pump');
    const casper = findPerson(world, 'casper')!;
    expect(casper.busy).toBe(null);
    expect(indoors(world, casper)).toBe(true);
    const { id } = world.state(Jobs).offer!;
    sim.send('clock:pass', { until: 19 });
    sim.advance(10);
    expect(offer(world)).toBe(LIFT);
    // The other thing has not gone away.
    expect(world.state(Jobs).aside?.id).toBe(id);
  });

  it(
    'gets home unseen, is told off, is held, and his mother puts out the light',
    async () => {
      const sim = await evening();
      const { world } = sim;
      const log = follow(sim);
      const ear = await Ear.on(sim);
      expect(window(world)).toBe(1);
      fly(sim, boarded(sim));
      skip(sim);
      const seen: Stage[] = [];
      fly(sim, () => {
        ear.frame(0.05);
        if (seen.at(-1) !== stage(world)) seen.push(stage(world));
        return world.state(Jobs).slip !== null;
      });
      expect(types(log, /^narrows/)).toEqual(['narrows:slipped']);
      expect(world.state(Jobs).slip?.lines).toEqual([{ text: 'casper.home.jar', amount: 110 }]);
      // They have gone before anybody counts money.
      expect(stage(world)).toBe('in');
      // He says what he has to say, and then nobody says a word until the bridge is behind you.
      const heard = ear.heard.map((h) => h.id);
      const last = heard.indexOf('casper.gorge.dark.2');
      expect(heard[last - 1]).toBe('casper.gorge.dark.1');
      expect(heard[last + 1]).toMatch(/^narrows\.goose/);
      expect(heard[last + 2]).toBe('casper.goose');
      expect(heard.filter((id) => id.startsWith('dagny.') && !id.startsWith('dagny.warn'))).toEqual([]);
      // Nobody flies away before it is over.
      for (let t = 0; t < 60 && stage(world) !== 'home'; t += 0.1) {
        sim.advance(0.1);
        if (seen.at(-1) !== stage(world)) seen.push(stage(world));
      }
      expect(seen).toEqual(['apart', 'near', 'spoon', 'hug', 'in', 'home']);
      expect(types(log, /spoon/)).toHaveLength(3);
      const inside = (): boolean[] =>
        ['casper', 'hedda'].map((who) => indoors(world, findPerson(world, who)!));
      expect(inside()).toEqual([true, true]);
      expect(window(world)).toBe(1);
      sim.advance(15);
      expect(window(world)).toBe(0);
      // Everybody else has come out to look at the helicopter. Those two have better things to do.
      sim.advance(25);
      expect(inside()).toEqual([true, true]);
      sim.send('clock:pass', { until: 10 });
      sim.advance(1);
      const { figure, holds, lives } = findPerson(world, 'casper')!;
      expect({ figure, holds, lives }).toMatchObject({
        figure: 'casper-home',
        holds: null,
        lives: { place: 'sorrel' },
      });
    },
    WHOLE,
  );

  it(
    'has a sister who sees lights, asks, and remembers what she was told',
    async () => {
      const after = async (say?: 'truth' | 'half'): Promise<{ sim: Simulation; front: number }> => {
        const sim = await evening();
        fly(sim, boarded(sim), { lit: true });
        skip(sim);
        const before = standing(sim.world, 'front');
        const answer = `casper.answer.${say ?? 'silence'}`;
        fly(sim, () => said(answer)(sim.world), { lit: true, ...(say && { say }) });
        return { sim, front: standing(sim.world, 'front') - before };
      };
      const truth = await after('truth');
      expect(truth.front).toBeGreaterThan(0.03);
      // Everybody hears everybody, so nobody stays in bed.
      expect(astir(truth.sim.world, 'sorrel')).toBe(true);
      const half = await after('half');
      expect(half.front).toBe(0);
      expect(astir(half.sim.world, 'sorrel')).toBe(false);
      expect((await after()).front).toBeLessThan(0);
    },
    WHOLE,
  );
});

describe('once he has got out in Sorrel', () => {
  /** In the air over the town with him aboard. */
  const above = async (): Promise<Simulation> => {
    const sim = await evening();
    fly(sim, boarded(sim));
    const { x, z } = sim.world.define(PLACES, 'sorrel');
    hoverAt(sim, x, z, 22, 1.9);
    return sim;
  };

  it(
    'he is home, whatever becomes of the helicopter',
    async () => {
      const sim = await above();
      const { world } = sim;
      fly(sim, () => world.state(Jobs).active?.stage === GIVEN);
      const { entity, craft } = playerCraft(world)!;
      crash(world, entity, craft, 'ground');
      sim.advance(1);
      expect(world.state(Jobs).slip?.total).toBe(110);
      sim.advance(50);
      expect(stage(world)).toBe('home');
    },
    WHOLE,
  );

  it(
    'his mother has seen him, even if you had given up by then',
    async () => {
      const sim = await above();
      const { world } = sim;
      fly(sim, () => playerCraft(world)!.craft.read.landed);
      sim.send('jobs:drop', {});
      sim.advance(20);
      expect(stage(world)).not.toBe('apart');
      sim.advance(40);
      expect(stage(world)).toBe('home');
      // Nobody asks you to take him home twice.
      expect(world.state(Jobs).again?.about).not.toBe(LIFT);
      expect([world.state(Jobs).coming, world.state(Jobs).offer].map((j) => j?.about)).not.toContain(LIFT);
    },
    WHOLE,
  );

  it(
    'a saved game goes on in the middle of it',
    async () => {
      const first = await above();
      fly(first, () => stage(first.world) === 'spoon');
      const sim = await startSim(features, { save: structuredClone(first.save()) });
      sim.advance(60);
      expect(stage(sim.world)).toBe('home');
      expect(sim.world.state(Jobs).done.at(-1)?.about).toBe(LIFT);
    },
    WHOLE,
  );
});
