/** Cream, a helicopter that rattles, and two girls who have known each other for weeks and have never met. */
import { beforeAll, describe, expect, it } from 'vitest';
import type { SaveData, SimFeature, Simulation, World } from '#kernel/index.ts';
import { Autopilot, byCommand } from '#app/debug/autopilot.ts';
import { hoverAt, parkAt } from '#app/debug/hover.ts';
import { comesNext, daysLater, nextUp, storySoFar } from '#app/debug/story.ts';
import { depot, type Crate } from '#features/cargo/api.ts';
import { Cows } from '#features/cows/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { finished, Jobs, objective, quiet } from '#features/jobs/api.ts';
import { findPerson } from '#features/people/api.ts';
import { PLACES, playerAt } from '#features/places/api.ts';
import { Talk } from '#features/talk/api.ts';
import { allFeatures, startSim } from '../../../tests/support/headless.ts';
import { Ear } from '../../../tests/support/heard.ts';
import { follow, play, type Happened } from '../../../tests/support/journey.ts';
import { AGAIN, ANSWERS, Butter, BUTTER, dozes, FROM, OPENS, STEPS, TALKS, TO, type Step } from './api.ts';
import { churns } from './churn.ts';
import { butterJob } from './job.ts';

const DONE = [
  ...['emil.radio', 'sorrel.flour', 'sorrel.pump', 'wire-gap', 'casper.home'],
  ...['bicycle', 'oil-sorrel', 'ferry-boat'],
];
let features: SimFeature[];
/** The game as it was at certain moments of one whole morning. */
const saved = new Map<string, SaveData>();
let whole: {
  log: readonly Happened[];
  heard: string[];
  slip: { text: string; amount: number }[];
  /** How near two girls came to each other at each step, and how far off he had his hammer. */
  apart: Partial<Record<Step, number>>;
};

const keep = (sim: Simulation, name: string): void =>
  void saved.set(name, JSON.parse(JSON.stringify(sim.save())) as SaveData);
const from = (name: string): Promise<Simulation> =>
  startSim(features, { save: structuredClone(saved.get(name)!) });
const wait = (sim: Simulation, seconds: number, done?: () => boolean): void => {
  for (let i = 0; i < seconds * 10 && done?.() !== true; i++) sim.advance(0.1);
};
const until = (sim: Simulation, seconds: number, done: () => boolean): void => {
  wait(sim, seconds, done);
  expect(done()).toBe(true);
};
/** Flies itself, but at this speed. */
const fly = (sim: Simulation, cruise: number, done: () => boolean, most: number, gentle = false): void => {
  const pilot = new Autopilot(byCommand(sim));
  pilot.gentle = gentle;
  pilot.cruise = cruise;
  for (let i = 0; i < most * 20 && !done(); i++) {
    pilot.work();
    sim.advance(0.05);
  }
  expect(done()).toBe(true);
};
const stage = (world: World): string | undefined => world.state(Jobs).active?.stage;
const far = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);
const between = ({ world }: Simulation): number =>
  far(findPerson(world, TALKS)!, findPerson(world, ANSWERS)!);
type Standing = Crate & { at: { x: number; z: number; heading: number } };
const trough = (world: World): Standing | undefined =>
  depot(world, TO).find((c): c is Standing => c.kind === 'trough' && 'x' in c.at);
const lines = (log: readonly Happened[]): string[] =>
  log.filter((e) => e.type === 'radio:say').map((e) => String(e.data['line']));
const slipOf = (log: readonly Happened[]): { text: string; amount: number }[] =>
  (log.findLast((e) => e.type === 'jobs:paid')!.data as never as { slip: { lines: [] } }).slip.lines;
/** Lands there at once, with whatever is on board. */
const land = (sim: Simulation, place: string): void => {
  const { x, z } = sim.world.define(PLACES, place);
  parkAt(sim, x, z);
};
const leave = (sim: Simulation, place: string, off = 700): void => {
  const { x, z } = sim.world.define(PLACES, place);
  hoverAt(sim, x + off, z, 70, 1.5, 20);
};

/** A morning on which there is more cream than anybody can drink. */
const morning = async (about: string = BUTTER): Promise<Simulation> => {
  const sim = await startSim(features);
  const { world } = sim;
  storySoFar(sim, 8.5, DONE);
  for (const id of ['arnica.radio', 'casper.told', 'loaf.cold'])
    world.state(Talk).told[id] = { at: world.time };
  nextUp(sim, about);
  quiet(world, 5);
  return sim;
};

beforeAll(async () => {
  features = await allFeatures();
  const sim = await morning();
  const { world } = sim;
  comesNext(sim, 'butter');
  const ear = await Ear.on(sim);
  const log = follow(sim);
  const apart: Partial<Record<Step, number>> = {};
  const pilot = new Autopilot(byCommand(sim));
  let now: string | undefined;
  while (!finished(BUTTER)(world)) {
    if (world.time > 800) throw new Error(`Nothing after all that time but ${stage(world)}`);
    pilot.work();
    sim.advance(0.05);
    ear.frame(0.05);
    const { meet } = world.state(Butter);
    if (meet) apart[meet.step] = Math.min(apart[meet.step] ?? Infinity, between(sim));
    if (stage(world) === now) continue;
    now = stage(world);
    if (now !== undefined) keep(sim, now);
  }
  const slip = slipOf(log);
  sim.send('jobs:read', {});
  wait(sim, 30);
  keep(sim, 'over');
  whole = { log: [...log], heard: ear.heard.filter((h) => h.read > 0.7).map((h) => h.id), slip, apart };
}, 300_000);

describe('shaking', () => {
  it('does nothing to cream where a helicopter flies well, and something where it does not', () => {
    const read = (shake: number, bump = 0, sway = 0): Parameters<typeof churns>[0] =>
      ({ shake, bump, sway }) as never;
    expect(churns(read(0))).toBe(0);
    expect(churns(read(0.15))).toBe(0);
    expect(churns(read(1))).toBe(1);
    expect(churns(read(0.3))).toBeGreaterThan(0.1);
    expect(churns(read(0.3))).toBeLessThan(churns(read(0.4)));
  });

  it('takes a good part of the way there, and one hears how far it is', () => {
    const { log } = whole;
    const turned = log.filter((e) => e.type === 'butter:turned');
    expect(turned.map((e) => e.data['stuff'])).toEqual(['whipped', 'lumps', 'butter']);
    const off = log.find((e) => e.type === 'jobs:stage' && e.data['stage'] === 'fly')!.time;
    expect(turned[2]!.time - off).toBeGreaterThan(60);
    expect(turned[2]!.time - off).toBeLessThan(110);
  });

  it('has no use for somebody who flies as one should', async () => {
    const sim = await from('fly');
    const { world } = sim;
    const log = follow(sim);
    // At full speed, and then as if nailed to the sky.
    for (const speed of [33, 0]) {
      hoverAt(sim, 700, -1400, 60, -0.8, speed);
      for (let i = 0; i < 240; i++) {
        // It would not do this by itself.
        world.state(Butter).churned = Math.min(world.state(Butter).churned, 0.1);
        if (speed === 0) sim.send('flight:stick', { pitch: 0, roll: 0, yaw: 0, climb: 0 });
        else sim.send('flight:stick', { pitch: 0.75, roll: 0, yaw: 0, climb: 0 });
        sim.advance(0.05);
      }
    }
    expect(world.state(Butter).idle).toBeGreaterThan(4);
    expect(log.filter((e) => e.type === 'butter:turned')).toHaveLength(0);
  });

  it('says so when nothing happens in there', async () => {
    const sim = await from('fly');
    const { world } = sim;
    hoverAt(sim, 700, -1400, 60, -0.8, 0);
    const log = follow(sim);
    wait(sim, 26);
    expect(objective(world)?.text).toBe('butter.goal.smooth');
    expect(lines(log).some((id) => id.startsWith('butter.smooth.'))).toBe(true);
  });

  it('throws some of it out past the lid while it still runs, and then there is less butter', async () => {
    const sim = await from('fly');
    const { world } = sim;
    hoverAt(sim, 800, -1250, 70, -0.8, 11);
    const s = world.state(Butter);
    const log = follow(sim);
    const { craft } = playerCraft(world)!;
    until(sim, 60, () => {
      // Somebody who cannot keep his hands still.
      const t = world.time;
      sim.send('flight:stick', { pitch: Math.sin(t * 2.4), roll: Math.sin(t * 3.1), yaw: 0, climb: 0.2 });
      return log.filter((e) => e.type === 'butter:spilt').length >= 3 || craft.wrecked;
    });
    expect(craft.wrecked).toBe(false);
    const left = log.findLast((e) => e.type === 'butter:spilt')!.data['left'] as number;
    expect(left).toBeLessThan(0.95);
    s.churned = 1;
    land(sim, TO);
    play(sim, () => finished(BUTTER)(world), 400);
    const butter = slipOf(log).find((l) => l.text === 'butter.slip.butter')!;
    expect(butter.amount).toBeLessThan(80);
    expect(butter.amount).toBeGreaterThan(40);
  }, 60_000);
});

describe('two girls who meet', () => {
  it('goes from the first call to the slip, with everything said that there is to say', () => {
    const { log, heard, slip } = whole;
    expect(log.filter((e) => e.type === 'flight:crash')).toEqual([]);
    expect(slip.map((l) => l.text).slice(0, 2)).toEqual(['butter.slip.fee', 'butter.slip.butter']);
    expect(slip[1]!.amount).toBe(80);
    const order = [
      ...['butter.call.1', 'butter.call.4', 'butter.take', 'butter.nails', 'butter.stay', 'butter.beside'],
      ...[
        'butter.stiff.1',
        'butter.lumps',
        'butter.done',
        'butter.there',
        'butter.stairs',
        'butter.smaller.1',
      ],
      ...['butter.smaller.2', 'butter.smaller.3', 'butter.shakes', 'butter.opened.butter.1'],
      ...['butter.opened.butter.2', 'butter.parts.1', 'butter.parts.2', 'butter.four'],
    ].map((id) => [id, heard.indexOf(id)] as const);
    expect(order.filter(([, n]) => n < 0)).toEqual([]);
    expect([...order].sort((a, b) => a[1] - b[1])).toEqual(order);
    // Nobody talks about anything else while they stand there.
    const [hello, bye] = [heard.indexOf('butter.stairs'), heard.indexOf('butter.parts.2')];
    expect(heard.slice(hello, bye).filter((id) => !id.startsWith('butter.'))).toEqual([]);
  });

  it('has them walk up to each other, shake hands, look at the butter and wave', () => {
    const { log, apart } = whole;
    const steps = log.filter((e) => e.type === 'butter:meets');
    expect(steps.map((e) => e.data['step'])).toEqual(STEPS);
    // Nothing is over before it has begun.
    for (const [i, e] of steps.slice(1).entries()) expect(e.time - steps[i]!.time).toBeGreaterThan(1.5);
    expect(apart.words).toBeGreaterThan(1.1);
    expect(apart.hands).toBeLessThan(0.95);
    expect(apart.hands).toBeGreaterThan(0.7);
    expect(log.filter((e) => e.type === 'butter:blow')).toHaveLength(5);
  });

  it('holds hands that meet in the middle, for too long', async () => {
    const sim = await from('meet');
    const { world } = sim;
    until(sim, 60, () => world.state(Butter).meet?.step === 'hands');
    wait(sim, 4);
    const high: number[] = [];
    for (let i = 0; i < 30; i++) {
      sim.advance(0.05);
      for (const who of [TALKS, ANSWERS]) {
        const p = findPerson(world, who)!;
        expect(p.hand).not.toBeNull();
        high.push(p.hand!.y * (p.size ?? 1));
      }
    }
    expect(Math.max(...high) - Math.min(...high)).toBeGreaterThan(0.06);
    // Both hands are as high above the ground, though one of them is two years older.
    for (let i = 0; i < high.length; i += 2) expect(Math.abs(high[i]! - high[i + 1]!)).toBeLessThan(0.03);
    until(sim, 20, () => world.state(Butter).meet?.step === 'opens');
    expect(findPerson(world, TALKS)!.hand).toBeNull();
  });

  it('has him open it from his side, and the lid leans there', async () => {
    const sim = await from('meet');
    const { world } = sim;
    const place = world.define(PLACES, TO);
    until(sim, 80, () => world.state(Butter).meet?.step === 'looks');
    const box = trough(world)!;
    expect(box.look).toBe('trough-butter');
    const he = findPerson(world, OPENS)!;
    // The lid leans on the side that is at +z of the trough as it is drawn.
    const side = (p: { x: number; z: number }): number =>
      (p.x - box.at.x) * -Math.sin(box.at.heading) + (p.z - box.at.z) * Math.cos(box.at.heading);
    expect(side(he)).toBeGreaterThan(0.8);
    for (const who of [TALKS, ANSWERS]) expect(side(findPerson(world, who)!)).toBeLessThan(-0.8);
    expect(Math.abs(Math.cos(box.at.heading - place.heading))).toBeGreaterThan(0.99);
    // He has to taste it.
    until(sim, 3, () => he.works?.does === 'dip');
    until(sim, 40, () => world.state(Butter).meet === null);
    expect(he.works?.does).not.toBe('dip');
    expect(he.busy).toBeNull();
    expect(findPerson(world, ANSWERS)!.busy).toBeNull();
  });

  it('leaves the open trough where it is for as long as you can see it', async () => {
    const sim = await from('back');
    const { world } = sim;
    wait(sim, 20);
    expect(trough(world)?.look).toBe('trough-butter');
    leave(sim, TO);
    wait(sim, 5);
    expect(trough(world)).toBeUndefined();
  });

  for (const [churned, dish, amount] of [
    [0.1, 'cream', 0],
    [0.6, 'whipped', 30],
    [0.9, 'whipped', 30],
  ] as const)
    it(`takes it as it comes at ${churned}`, async () => {
      const sim = await from('fly');
      const { world } = sim;
      world.state(Butter).churned = churned;
      const log = follow(sim);
      land(sim, TO);
      until(sim, 90, () => trough(world)?.look !== undefined);
      expect(trough(world)?.look).toBe(`trough-${dish}`);
      wait(sim, 3);
      expect(lines(log)).toContain(`butter.opened.${dish}.1`);
      play(sim, () => finished(BUTTER)(world), 300);
      expect(slipOf(log)).toContainEqual(expect.objectContaining({ text: `butter.slip.${dish}`, amount }));
      wait(sim, 20);
      expect(lines(log)).toContain(`butter.paid.${dish}`);
    }, 60_000);

  it('goes on without you, and she waits there until you come back for her', async () => {
    const sim = await from('meet');
    const { world } = sim;
    wait(sim, 6);
    leave(sim, TO);
    const log = follow(sim);
    fly(sim, 30, () => stage(world) === 'home', 300);
    expect(lines(log)).toContain('butter.left');
    expect(findPerson(world, TALKS)!.aboard).not.toBeNull();
    expect(world.state(Butter).met).not.toBeNull();
  }, 60_000);

  it('gets everybody home when the job is given back, or the helicopter is', async () => {
    for (const how of ['drop', 'crash'] as const) {
      const sim = await from('back');
      const { world } = sim;
      if (how === 'drop') sim.send('jobs:drop', {});
      else {
        const { x, z } = world.define(PLACES, TO);
        hoverAt(sim, x + 300, z, 3, 1.5, 30);
        until(sim, 60, () => playerCraft(world)?.craft.wrecked === true);
      }
      wait(sim, 2);
      expect(stage(world)).toBeUndefined();
      const she = findPerson(world, TALKS)!;
      if (how === 'drop') leave(sim, FROM, 300);
      else sim.send('player:recover', {});
      wait(sim, 30);
      expect(far(she, world.define(PLACES, FROM))).toBeLessThan(120);
      expect(she.busy).not.toBe('butter');
    }
  }, 60_000);
});

describe('somebody who is not tired', () => {
  it('falls asleep when you fly calmly, and sleeps until it gets quiet', async () => {
    const sim = await from('home');
    const { world } = sim;
    const log = follow(sim);
    fly(sim, 28, () => dozes(world), 90, true);
    const she = findPerson(world, TALKS)!;
    expect(she.drowsy).toBe(1);
    expect(objective(world)?.text).toBe('butter.goal.asleep');
    fly(sim, 28, () => finished(BUTTER)(world), 200, true);
    expect(log.filter((e) => e.type === 'butter:awake').map((e) => e.data['by'])).toEqual(['quiet']);
    expect(slipOf(log)).toContainEqual(expect.objectContaining({ text: 'butter.slip.slept', amount: 20 }));
    expect(she.drowsy).toBeUndefined();
  }, 60_000);

  it('wakes up of whatever would wake anybody', async () => {
    const sim = await from('home');
    const { world } = sim;
    const s = world.state(Butter);
    const log = follow(sim);
    const sleeps = (): void => {
      Object.assign(s.nap!, { asleep: true, drowsy: 1, stirs: 0, quiet: 0 });
    };
    leave(sim, FROM, 900);
    wait(sim, 0.5);
    sleeps();
    fly(sim, 11, () => !dozes(world), 30);
    sleeps();
    land(sim, FROM);
    wait(sim, 0.3);
    expect(dozes(world)).toBe(true);
    const { entity: craft } = playerCraft(world)!;
    world.emit('flight:touchdown', { craft, speed: 2, drift: 0, grade: 'hard', aloft: 30 });
    wait(sim, 0.2);
    expect(dozes(world)).toBe(false);
    expect(log.filter((e) => e.type === 'butter:awake').map((e) => e.data['by'])).toEqual(['shaken', 'bump']);
    until(sim, 60, () => finished(BUTTER)(world));
    expect(slipOf(log).some((l) => l.text === 'butter.slip.slept')).toBe(false);
  });

  it('is asked after by somebody who is not used to quiet', async () => {
    const sim = await from('home');
    const { world } = sim;
    const log = follow(sim);
    leave(sim, FROM, 900);
    wait(sim, 0.5);
    const s = world.state(Butter);
    Object.assign(s.nap!, { drowsy: 0.999 });
    until(sim, 20, () => {
      if (s.nap && !s.nap.asleep) s.nap.drowsy = Math.max(s.nap.drowsy, 0.99);
      return dozes(world);
    });
    until(sim, 20, () => {
      if (s.nap) s.nap.stirs = 0;
      return lines(log).includes('butter.gone');
    });
    sim.send('radio:answer', { answer: 'asleep' });
    until(sim, 5, () => lines(log).includes('butter.gone.round'));
  });
});

describe('the next time', () => {
  it('is only butter, and he opens it by himself', async () => {
    const sim = await from('over');
    const { world } = sim;
    parkAt(sim, -880, 1080);
    expect(butterJob.make(world)).toBeUndefined();
    daysLater(sim, 2, 9);
    quiet(world, 5);
    comesNext(sim, 'butter');
    const log = follow(sim);
    play(sim, () => stage(world) === 'meet', 500);
    expect(world.state(Jobs).active!.about).toBe(AGAIN);
    expect(findPerson(world, TALKS)!.busy).toBeNull();
    play(sim, () => finished(AGAIN)(world), 120);
    expect(slipOf(log).map((l) => l.text)).toEqual(['butter.slip.again', 'butter.slip.butter']);
    wait(sim, 4);
    const said = lines(log);
    for (const start of [
      'butter.again.call.',
      'butter.again.take.',
      'butter.again.stay.',
      'butter.lid.butter.',
    ])
      expect([start, said.some((id) => id.startsWith(start))]).toEqual([start, true]);
    expect(said.filter((id) => /^butter\.(stiff|lumps|smaller|parts|opened)/.test(id))).toEqual([]);
    // Two hours later there is no more cream than before.
    expect(butterJob.make(world)).toBeUndefined();
  }, 120_000);

  it('finds somebody by the washing who did not leave her window for two years', async () => {
    const sim = await from('over');
    const { world } = sim;
    parkAt(sim, -880, 1080);
    daysLater(sim, 1, 9.2);
    wait(sim, 60);
    const she = findPerson(world, ANSWERS)!;
    const log = follow(sim);
    land(sim, TO);
    until(sim, 60, () => far(she, playerAt(world)!) < 24);
    until(sim, 60, () => lines(log).some((id) => id.startsWith('butter.nela.')));
  }, 60_000);

  it('needs three cows, somebody up there who has learnt a word, and a day on which one sees where it is', async () => {
    const sim = await morning();
    const { world } = sim;
    sim.send('showers:none', { none: true });
    sim.advance(0.1);
    expect(butterJob.make(world)?.about).toBe(BUTTER);
    const { down } = world.state(Cows);
    world.state(Cows).down = down.slice(0, 2);
    expect(butterJob.make(world)).toBeUndefined();
    world.state(Cows).down = down;
    const { told } = world.state(Talk);
    const was = told['teasel.breakfast']!;
    delete told['teasel.breakfast'];
    expect(butterJob.make(world)).toBeUndefined();
    told['teasel.breakfast'] = was;
    sim.send('clock:pass', { until: 19 });
    wait(sim, 20);
    expect(butterJob.make(world)).toBeUndefined();
  });
});
