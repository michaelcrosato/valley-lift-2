/** A place that nobody mentions, a dyer who asks after some smoke, and his brother. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFeature, Simulation } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt } from '#app/debug/hover.ts';
import { storySoFar } from '#app/debug/story.ts';
import { onNet } from '#features/net/api.ts';
import { findPerson, onAir } from '#features/people/api.ts';
import { PLACES, standAt } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { said } from '#features/talk/api.ts';
import { fromSite } from '#world/site.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { found, Teasel, TEASEL } from './api.ts';
import { flash, roundOf, signals, UNIT } from './mirror.ts';
import site from './site.json' with { type: 'json' };

let features: SimFeature[];
beforeAll(async () => {
  features = await allFeatures();
});

interface Trip {
  readonly sim: Simulation;
  readonly ear: Ear;
  /** Lets so many seconds go by, or fewer when this comes true. */
  readonly wait: (seconds: number, done?: () => boolean) => void;
  /** Comes in over the trees and lands on their green. */
  readonly land: () => void;
  /** Takes off again, and goes far enough for them to breathe out. */
  readonly leave: () => void;
  readonly answer: (id: string) => void;
}
/** Some day after Sorrel has got its radio, at this hour, in the air over the hills. */
const trip = async (hour = 10, done?: readonly string[]): Promise<Trip> => {
  const sim = await startSim(features);
  storySoFar(sim, hour, done);
  sim.advance(10);
  const { world } = sim;
  const ear = await Ear.on(sim);
  const pilot = new Autopilot(byCommand(sim));
  const wait: Trip['wait'] = (seconds, until) => {
    const end = world.time + seconds;
    while (world.time < end && !until?.()) {
      if (pilot.goal) pilot.fly();
      sim.advance(0.05);
      ear.frame(0.05);
    }
  };
  hoverAt(sim, site.x + 700, site.z + 260, 60, -1.2, 20);
  return {
    ...{ sim, ear, wait },
    land() {
      const { visits } = world.state(Teasel);
      pilot.goal = { x: site.x, z: site.z, land: true };
      wait(120, () => world.state(Teasel).visits > visits);
      pilot.goal = undefined;
      sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
      expect(world.state(Teasel).visits).toBe(visits + 1);
    },
    leave() {
      hoverAt(sim, site.x + 700, site.z + 260, 60, 1.2, 20);
      wait(2);
    },
    answer: (id) => sim.send('radio:answer', { answer: id }),
  };
};
const known = ({ sim: { world } }: Trip): boolean => world.define(PLACES, TEASEL).known!(world);
const lines = ({ ear }: Trip): string[] =>
  ear.heard.map((h) => h.id).filter((id) => id.startsWith('teasel.'));

describe('the mirror in the window', () => {
  it('sends one letter over and over, and never flickers', () => {
    // How long it is bright and how long it is dark, in units, over three rounds.
    const step = 0.01;
    const turns: { on: boolean; lasts: number }[] = [];
    for (let t = 0; t < 3 * roundOf('S'); t += step) {
      const on = flash(t, 'S') > 0.05;
      const last = turns.at(-1);
      if (last?.on === on) last.lasts += step;
      else turns.push({ on, lasts: step });
    }
    const bright = turns.filter((t) => t.on);
    expect(bright).toHaveLength(9);
    for (const b of bright) expect(b.lasts / UNIT).toBeCloseTo(0.93, 0);
    // Not even twice a second.
    for (const d of turns.slice(1, -1).filter((t) => !t.on)) expect(d.lasts).toBeGreaterThan(0.28);
    for (let t = 0; t < 40; t += 0.05) {
      expect(flash(t, 'TILDA')).toBeGreaterThanOrEqual(0);
      expect(flash(t, 'TILDA')).toBeLessThanOrEqual(1);
    }
  });

  it('needs sun, and somebody in the air who could see it', async () => {
    const t = await trip(10);
    const { world } = t.sim;
    expect(rainAt(world, site.x, site.z)).toBeLessThan(0.05);
    expect(signals(world)).toBe(true);
    hoverAt(t.sim, site.x + 2900, site.z + 2900, 90);
    t.wait(1);
    expect(signals(world)).toBe(false);
    expect(signals((await trip(20)).sim.world)).toBe(false);
  });
});

describe('the place that nobody mentions', () => {
  it('has no name until you land there, and then a dyer who asks you about some smoke', async () => {
    const t = await trip(10);
    const { world } = t.sim;
    expect([known(t), found(world)]).toEqual([false, false]);
    t.land();
    expect(known(t)).toBe(true);
    expect(onNet(TEASEL)(world)).toBe(false);
    t.wait(40, () => world.state(Radio).question !== null);
    expect(lines(t)).toEqual(['teasel.hello.1', 'teasel.hello.2']);
    t.wait(12);
    expect(world.state(Radio).question?.id).toBe('teasel.smoke');
    t.answer('flour');
    t.wait(80, () => lines(t).includes('teasel.call.6'));
    t.wait(6);
    expect(lines(t).slice(2)).toEqual([
      ...['teasel.smoke', 'teasel.brother.flour.1', 'teasel.brother.flour.2'],
      ...[1, 2, 3, 4, 5, 6].map((i) => `teasel.call.${i}`),
    ]);
    // Every line of it could be read to its end.
    for (const h of t.ear.heard.filter(({ id }) => id.startsWith('teasel.')))
      expect(h.read, h.id).toBeGreaterThan(0.9);
    // He has come over to you, and it is your radio that he spoke into.
    const luka = findPerson(world, 'luka')!;
    expect(Math.hypot(luka.x - site.x, luka.z - site.z)).toBeLessThan(20);
    t.wait(60, () => !onAir(world, 'luka'));
    expect(onAir(world, 'luka')).toBe(false);
    expect(lines(t)).toHaveLength(11);
    // They have talked it over behind you, and there is one thing they would like.
    t.wait(40);
    expect(lines(t).slice(11)).toEqual(['teasel.wants.1', 'teasel.wants.2']);
  }, 60_000);

  it('asks nothing about smoke while there is none, and calls nobody who sleeps', async () => {
    const t = await trip(10, ['emil.radio']);
    t.land();
    t.wait(60);
    expect(lines(t)).toEqual(['teasel.hello.1', 'teasel.hello.2', 'teasel.smoke.none']);
    const late = await trip(22.5);
    late.land();
    late.wait(45, () => late.sim.world.state(Radio).question !== null);
    late.answer('face');
    late.wait(40);
    expect(lines(late)).toEqual([
      ...['teasel.hello.dark.1', 'teasel.hello.dark.2', 'teasel.smoke'],
      ...['teasel.brother.face.1', 'teasel.brother.face.2'],
    ]);
  }, 60_000);

  it('says something else to whoever comes without having seen the mirror', async () => {
    const t = await trip(17.6);
    t.land();
    t.wait(20);
    expect(lines(t)).toEqual(['teasel.hello.dull.1', 'teasel.hello.dull.2']);
  });

  it('is drawn into her map in pencil by Dagny, if you say what is there', async () => {
    for (const [say, then] of [
      ['dyer', 'teasel.pencil.dyer'],
      ['trees', 'teasel.pencil.trees'],
      [undefined, 'teasel.pencil.silence'],
    ] as const) {
      const t = await trip(10);
      t.land();
      t.wait(8);
      t.sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0.8 });
      t.wait(30, () => t.sim.world.state(Radio).question?.id === 'teasel.map');
      expect(t.sim.world.state(Radio).question?.id).toBe('teasel.map');
      if (say) t.answer(say);
      t.sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
      t.wait(40, () => said(then)(t.sim.world));
      expect(said(then)(t.sim.world), then).toBe(true);
    }
  }, 90_000);

  it('takes its cloth in for the night and for rain, while nobody looks', async () => {
    const t = await trip(18);
    const { world } = t.sim;
    const s = world.state(Teasel);
    t.wait(2);
    expect(s.out).toBe(true);
    // Somebody hovers over it.
    hoverAt(t.sim, site.x + 60, site.z - 60, 40);
    t.sim.send('clock:pass', { until: 18.6 });
    t.wait(5);
    expect(s.out).toBe(true);
    t.leave();
    expect(s.out).toBe(false);
    t.sim.send('clock:pass', { until: 7.5 });
    t.wait(5);
    expect(s.out).toBe(rainAt(world, site.x, site.z) < 0.1);
  });

  it('has a baker look at the sky over it every evening, for the weather', async () => {
    const t = await trip(17.6);
    const { world } = t.sim;
    t.wait(150, () => (findPerson(world, 'oleg')?.way.length ?? 1) === 0);
    const sorrel = world.define(PLACES, 'sorrel');
    const edge = standAt(sorrel, sorrel.spots!.edge!);
    const oleg = findPerson(world, 'oleg')!;
    expect(Math.hypot(oleg.x - edge.x, oleg.z - edge.z)).toBeLessThan(0.5);
    // Straight at it, over two hills.
    const there = fromSite(site, 0, 0);
    const toward = Math.atan2(there.x - oleg.x, -(there.z - oleg.z));
    expect(Math.cos(toward - oleg.heading)).toBeGreaterThan(0.98);
  });
});
