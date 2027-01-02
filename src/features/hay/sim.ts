import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { between, dayOf, strikes } from '#features/clock/api.ts';
import '#features/countryside/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { finished, perJob, workingOn, type Objective } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson, locals } from '#features/people/api.ts';
import { LANDINGS, playerAt } from '#features/places/api.ts';
import { rainAt, staysDry } from '#features/showers/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { Hay, HATS, MEADOW } from './api.ts';
import {
  ASIDE,
  far,
  heaps,
  middle,
  open,
  RAIN,
  rainGap,
  safe,
  SHEET,
  spotIn,
  stands,
  TOWN,
} from './meadow.ts';
import { abandon, begin, doorOf, HOW_MANY, IN_BALE, jump, run } from './work.ts';

/** What a haycock that stays dry is worth to them, and all of them. */
const EACH = 6;
const EVERY = 50;
/** Metres from the sheet at which they still come to you. The way is long from the pad, but nobody sends you off again. */
const COMES = 150;

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === HATS;
const flying = workingOn(HATS, 'fly');
const stage =
  (...these: readonly string[]) =>
  (world: World): boolean =>
    these.includes(world.state(Hay).stage);
/** It has gone over the hay while there was nothing on it. */
const late = (world: World): boolean => !open(world) && safe(world) === 0;
const near =
  (metres: number) =>
  (world: World): boolean => {
    const you = playerAt(world);
    return you !== undefined && far(you, spotIn(world, SHEET)) < metres;
  };
/** The rain has come this close, and has not come yet. */
const comes =
  (metres: number) =>
  (world: World): boolean => {
    const gap = rainGap(world);
    return gap !== undefined && gap > 0 && gap < metres && !late(world);
  };
const inMeadow = (world: World, e: { readonly x: number; readonly z: number }): boolean =>
  stage('waits', 'works', 'over')(world) && heaps(world).some((h) => far(h, e) < 1);
const dry =
  (from: number, to = Infinity) =>
  (_: World, e: GameEvents['hay:over']): boolean =>
    e.dry >= from && e.dry <= to;
const airborne = (world: World): boolean => playerCraft(world)?.craft.read.landed === false;

/** What to do next, and how much time there is. */
const goal = (world: World, at: string): Objective | undefined => {
  const s = world.state(Hay);
  if (at === 'fly') {
    if (late(world)) return { text: 'hay.goal.late' };
    const gap = Math.max(0, rainGap(world) ?? 0);
    return gap < 950
      ? { text: 'hay.goal.fly.near', params: { m: Math.round(gap / 50) * 50 } }
      : { text: 'hay.goal.fly', params: { km: Math.round(gap / 100) / 10 } };
  }
  if (s.asks) return { text: 'hay.goal.sheet', target: { ...spotIn(world, ASIDE), land: true } };
  if (s.aboard > 0) return { text: 'hay.goal.take', progress: 1 - s.aboard / HOW_MANY };
  const all = heaps(world).filter((h) => stands(world, h)).length;
  const n = safe(world);
  return { text: 'hay.goal.hats', params: { n, all }, progress: n / all };
};

/**
 * Sorrel’s hay is still out, their wagon has lost a wheel, and rain comes down the valley. Dagny has cut up a tent: fifty
 * hats, with a nut in every corner. There are fifty-one haycocks.
 */
export default defineSim({
  id: 'hay',
  requires: [
    ...['haul', 'jobs', 'cargo', 'people', 'places', 'net', 'talk', 'clock', 'showers', 'countryside'],
    ...['flight', 'ground', 'outfit', 'larkspur', 'dagny', 'sorrel', 'narrows'],
  ],
  states: [Hay],
  systems: [
    { id: 'hay.run', phase: 'story', every: 0.1, run },
    { id: 'hay.jump', phase: 'story', run: jump },
  ],
  on: {
    'jobs:accepted'({ job }, world) {
      if (job.about === HATS) begin(world);
    },
    'jobs:failed'({ job }, world) {
      if (job.about === HATS) abandon(world);
    },
  },
  content: [
    LANDINGS.entry(MEADOW, {
      name: 'hay.meadow',
      by: TOWN,
      at: SHEET,
      radius: COMES,
      mark: SHEET,
      spares: { all: (world) => heaps(world).filter((h) => stands(world, h)), tall: 2.1, stands: 4 },
      when: workingOn(HATS),
    }),
    HAULS.entry(HATS, {
      client: TOWN,
      to: MEADOW,
      crates: Array.from({ length: Math.ceil(HOW_MANY / IN_BALE) }, () => ({
        ...{ kind: 'hats', mass: 60, fragile: 0 },
      })),
      via: ['gorge', 'six-arch'],
      pay: 100,
      bonus: 0,
      risk: 'hay.hats.risk',
      terms: { text: 'hay.hats.terms', params: { each: EACH } },
      fee: 'hay.slip.fee',
      extras(world) {
        const n = safe(world);
        return [
          { text: 'hay.slip.dry', params: { n }, amount: n * EACH },
          { text: 'hay.slip.all', amount: n === heaps(world).length ? EVERY : 0 },
        ];
      },
      goal,
      once: true,
      urgent: true,
      when: (world) =>
        finished('sorrel.flour')(world) &&
        onNet(TOWN)(world) &&
        between(12, 15.6)(world) &&
        dayOf(world) > world.state(Hay).day &&
        // With fewer than four pairs of hands it cannot be done.
        locals(world, TOWN).filter((p) => p.who !== 'tilda').length >= 4 &&
        staysDry([HOME, TOWN], 2, [RAIN])(world),
      ends: (world) => {
        const s = world.state(Hay);
        return s.stage === 'quiet' || (s.stage === 'over' && world.time - s.since > 2.5);
      },
    }),
    // The door, for as long as they come to it for hats, and then wherever most of them are running about.
    SIGHTS.entry('hay', (world) => {
      const s = world.state(Hay);
      if (s.stage !== 'works') return undefined;
      const step = s.aboard > 0 ? doorOf(world)?.step : undefined;
      if (step) return { x: step.x, z: step.z };
      let [x, z, n] = [0, 0, 0];
      for (const h of s.hands) {
        const p = h.does === 'looks' ? undefined : findPerson(world, h.who);
        if (p) [x, z, n] = [x + p.x, z + p.z, n + 1];
      }
      return n > 0 ? { x: x / n, z: z / n } : undefined;
    }),

    remark('hay.offer', { on: 'jobs:offered', who: ['tilda', 'dagny'], when: [about], once: true }),
    remark('hay.offer.again', { on: 'jobs:offered', who: 'dagny', when: [about, said('hay.offer', 60)] }),
    remark('hay.withdrawn', { on: 'jobs:withdrawn', who: 'dagny', when: [about, said('hay.offer')] }),
    remark('hay.take', { on: 'jobs:accepted', who: 'dagny', when: [about, () => true] }),
    remark('hay.dropped', {
      on: 'jobs:failed',
      who: 'dagny',
      when: [about, (_, e) => e.why === 'dropped', () => true],
    }),
    remark('hay.up', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [mine, flying, (world) => !near(700)(world), () => true],
      once: perJob,
    }),
    remark('hay.slow', {
      on: 'watch',
      who: 'dagny',
      when: [
        flying,
        near(330),
        (world) => playerCraft(world)?.craft.read.landed === false,
        (world) => (playerCraft(world)?.craft.read.speed ?? 0) > 26,
        () => true,
      ],
      once: perJob,
      hush: true,
    }),
    remark('hay.ylva', {
      on: 'landmark:in',
      who: 'ylva',
      when: [(_, e) => e.id === 'six-arch', flying, said('narrows.mother'), () => true, () => true],
      once: true,
    }),

    // She stands on the wagon and says what she sees.
    ...([2500, 1500, 750, 330] as const).map((metres, i) =>
      remark(`hay.rain.${i + 1}`, {
        on: 'watch',
        who: 'tilda',
        when: [stage('waits', 'works'), comes(metres), ...Array.from({ length: i }, () => () => true)],
        once: perJob,
        urgency: i < 2 ? 'next' : 'chat',
      }),
    ),
    remark('hay.near', {
      on: 'watch',
      who: 'tilda',
      when: [flying, near(950), stage('waits'), airborne, (world) => !late(world), () => true, () => true],
      once: perJob,
      hush: true,
      urgency: 'now',
    }),
    remark('hay.near.late', {
      on: 'watch',
      who: 'tilda',
      when: [flying, near(950), airborne, late, () => true, () => true],
      once: perJob,
      hush: true,
    }),
    remark('hay.begun', {
      on: 'hay:begun',
      who: 'tilda',
      when: [open],
      once: perJob,
      hush: true,
      urgency: 'now',
    }),
    remark('hay.begun.sheet', {
      on: 'hay:begun',
      who: 'tilda',
      when: [open, near(4)],
      once: perJob,
      hush: true,
      urgency: 'now',
    }),
    remark('hay.blown', {
      on: 'countryside:ruined',
      who: 'tilda',
      when: [mine, inMeadow, onNet(TOWN), () => true, () => true],
      once: perJob,
      urgency: 'now',
    }),
    remark('hay.gone', {
      on: 'countryside:bared',
      who: 'tilda',
      when: [mine, inMeadow, (_, e) => e.what === 'hat'],
      once: perJob,
      urgency: 'now',
    }),
    remark('hay.gone.sheet', {
      on: 'countryside:bared',
      who: 'tilda',
      when: [mine, inMeadow, (_, e) => e.what === 'sheet'],
      once: perJob,
      urgency: 'now',
    }),
    remark('hay.last', { on: 'hay:last', who: 'tilda', once: perJob, hush: true }),
    remark('hay.last.under', {
      on: 'hay:last',
      who: 'tilda',
      when: [(_, e) => e.onSheet],
      once: perJob,
      hush: true,
      urgency: 'now',
    }),
    remark('hay.over', { on: 'hay:over', who: 'tilda', hush: true, params: (_, e) => ({ n: e.dry }) }),
    remark('hay.over.all', {
      on: 'hay:over',
      who: 'tilda',
      when: [(_, e) => e.dry === e.all, (world) => world.state(Hay).sheet === 'heap'],
      hush: true,
    }),
    remark('hay.over.even', {
      on: 'hay:over',
      who: 'tilda',
      when: [
        (_, e) => e.dry === e.all,
        (world, e) => e.all < heaps(world).length,
        (world) => world.state(Hay).sheet === 'grass',
      ],
      hush: true,
    }),
    remark('hay.over.one', {
      on: 'hay:over',
      who: 'tilda',
      when: [(_, e) => e.dry === e.all - 1, (_, e) => e.dry > 1, () => true],
      hush: true,
    }),
    remark('hay.over.none', { on: 'hay:over', who: 'tilda', when: [dry(0, 0)], hush: true }),
    remark('hay.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.job.about === HATS, () => true, () => true],
      after: 1,
    }),
    remark('hay.paid.late', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [
        (_, e) => e.slip.job.about === HATS,
        (_, e) => e.slip.lines.length === 1,
        () => true,
        () => true,
      ],
      after: 1,
    }),
    // On your way home, when it has got there.
    remark('hay.sounds', {
      on: 'watch',
      who: 'tilda',
      when: [
        finished(HATS),
        (world) => safe(world) > 40,
        (world) => {
          const m = middle(world);
          return rainAt(world, m.x, m.z) > 0.5;
        },
        said('hay.paid', 6),
      ],
      params: (world) => ({ n: safe(world) }),
      once: true,
    }),
    remark('hay.morning', {
      on: 'clock:struck',
      who: 'tilda',
      when: [strikes(8), finished(HATS), (world) => safe(world) > 10],
      params: (world) => ({ n: safe(world) }),
      once: true,
      urgency: 'chat',
    }),
  ],
});
