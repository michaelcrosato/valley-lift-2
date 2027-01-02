import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { Arnica } from '#features/arnica/api.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { depot } from '#features/cargo/api.ts';
import '#features/casper/api.ts';
import { hourOf } from '#features/clock/api.ts';
import '#features/ferry/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import '#features/fog/api.ts';
import { STANDING } from '#features/ground/api.ts';
import { JOB_TYPES, Jobs, perJob, type Job } from '#features/jobs/api.ts';
import '#features/narrows/api.ts';
import '#features/net/api.ts';
import { book, HOME, Outfit } from '#features/outfit/api.ts';
import { ERRANDS, findPerson, leave, letGo, ROUND, seated, sendHome } from '#features/people/api.ts';
import '#features/physics/api.ts';
import { LANDINGS, PLACES, playerAt } from '#features/places/api.ts';
import { fromSite } from '#world/site.ts';
import '#features/showers/api.ts';
import '#features/sorrel/api.ts';
import { answered, remark, said, SILENCES, unsaid, type Remark } from '#features/talk/api.ts';
import { Teasel } from '#features/teasel/api.ts';
import { AGAIN, BY, Market, MARKET, open, SHE, TOWN, WARES, YLVA, type Ware } from './api.ts';
import { hers, onBridge } from './hers.ts';
import { marketJob } from './job.ts';
import { mark, ROOM } from './spots.ts';
import { browsing, counts, dataOf, rings, stalls, standing as solid, tidies, walls } from './stalls.ts';

/** What two spans of wool cost that nobody else wants, because they are too short for anything. */
const WOOL = 15;
/** So far off nobody sees how somebody gets home, metres. */
const UNSEEN = 420;
/** Where the picture looks while people are buying, and from where: across the pad, in the axes of the town. */
const [LOOK, FROM] = [
  { x: 2, z: 17 },
  { x: -3, z: 6 },
] as const;

type Offer = GameEvents['jobs:offered' | 'jobs:accepted'];
type When = (world: World) => boolean;

const jobNow = (world: World): Job | null => {
  const { active } = world.state(Jobs);
  return active?.type === MARKET ? active : null;
};
const first = (_: World, e: Offer): boolean => e.job.about === MARKET;
const again = (_: World, e: Offer): boolean => e.job.about === AGAIN;
/** There has not been one before this. */
const debut: When = (world) => jobNow(world)?.about === MARKET;
const during =
  (...stages: readonly string[]): When =>
  (world) =>
    stages.includes(jobNow(world)?.stage ?? '');
/** She sits beside you. */
const aboard: When = (world) => {
  const you = playerCraft(world);
  const p = findPerson(world, SHE);
  return you !== undefined && p?.busy === BY && seated(p, you.entity);
};
const flies =
  (seconds: number): When =>
  (world) =>
    aboard(world) && (playerCraft(world)?.craft.read.airborneFor ?? 0) > seconds;
/** This is the pad that you have come down on: whoever has just touched it is not counted as standing yet. */
const over =
  (place: string): When =>
  (world) =>
    playerAt(world)?.place === place;
const at =
  (place: string): When =>
  (world) => {
    const you = playerAt(world);
    return you?.place === place && you.craft.read.landed && !you.craft.wrecked;
  };
/** You are asked to fetch this, and it still waits. */
const wants =
  (ware: Ware): When =>
  (world) => {
    const job = jobNow(world);
    const d = job && dataOf(job);
    return d?.fetch?.includes(ware) === true && (ware !== 'carved' || d.carved === undefined);
  };
/** People have been buying for so many seconds. */
const sold =
  (seconds: number): When =>
  (world) =>
    open(world) && world.time - (world.state(Market).bell ?? 0) > seconds;
const stands =
  (ware: Ware): When =>
  (world) =>
    world.state(Market).stands[ware] !== undefined;
const count = (world: World): number => Object.keys(world.state(Market).stands).length;
/** Somebody has a table and nothing to put on it. */
const empty: When = (world) => {
  const job = jobNow(world);
  const { fetch = [], there = [] } = job ? dataOf(job) : {};
  return count(world) < fetch.length + there.length;
};

/** What she says on the way, and on the way home. Each of it once, and with a pause after it, seconds. */
const OUT = ['seat', 'voice', 'heights', 'tins', 'hill'] as const;
const HOMEWARD = ['nine', 'yes'] as const;
const SPARK = ['taller', 'name', 'bird', 'cheese', 'trade'] as const;
const quiet =
  (ids: readonly string[], pause: number): When =>
  (world) =>
    ids.every((id) => unsaid(`market.${id}`)(world) || said(`market.${id}`, pause)(world));
const chat = (
  ids: readonly string[],
  id: string,
  who: string | readonly string[],
  pause: number,
  ...when: readonly When[]
): ReturnType<typeof remark> => {
  const how: Remark<'watch'> = {
    ...{ on: 'watch', who, when: [quiet(ids, pause), ...when] },
    ...{ once: true, urgency: 'chat' },
  };
  return remark(`market.${id}`, how);
};

/**
 * Before the war there was a market in Sorrel. Now somebody has counted the tables. You fly round the valley before ten in
 * the morning and bring what people have made who cannot come themselves, and Dagny, who has sent you out every day and has
 * never sat in the helicopter, comes along to sell her peaches.
 */
export default defineSim({
  id: 'market',
  requires: [
    ...['arnica', 'cargo', 'casper', 'clock', 'ferry', 'flight', 'fog', 'ground', 'jobs'],
    ...['narrows', 'net', 'outfit', 'people', 'physics', 'places', 'showers', 'sorrel', 'talk', 'teasel'],
  ],
  states: [Market],
  systems: [
    {
      id: 'market.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        const job = jobNow(world);
        hers(world, job);
        stalls(world, job);
        if (job) rings(world, job);
      },
    },
    {
      id: 'market.sales',
      phase: 'story',
      every: 0.5,
      run(world) {
        counts(world);
        tidies(world, jobNow(world));
      },
    },
    {
      // You have gone without her, and nobody is going to fetch her any more.
      id: 'market.strays',
      phase: 'story',
      every: 2,
      run(world) {
        const p = findPerson(world, SHE);
        if (p?.busy !== BY || jobNow(world)) return;
        if (p.aboard) {
          leave(p);
          return;
        }
        p.holds = null;
        const camp = world.define(PLACES, HOME);
        if (Math.hypot(p.x - camp.x, p.z - camp.z) < 60) {
          letGo(world, SHE, BY);
          return;
        }
        const you = playerAt(world);
        if (!you || Math.hypot(p.x - you.x, p.z - you.z) > UNSEEN) sendHome(world, p);
      },
    },
  ],
  on: {
    // Whoever sells it comes for it, however soon you are off again.
    'cargo:unloaded'({ crate, place }, world) {
      const job = jobNow(world);
      if (!job || place !== TOWN || !WARES.some((ware) => dataOf(job)[ware] === crate)) return;
      const c = depot(world, TOWN).find((q) => q.id === crate);
      if (c) c.kept = true;
    },
    'radio:answered'({ id, answer }, world) {
      const s = world.state(Market);
      if (id !== 'market.wool' || answer !== 'buy' || s.wool !== null) return;
      book(world, -WOOL, 'market.ledger');
      s.wool = 'bought';
    },
  },
  content: [
    JOB_TYPES.entry(MARKET, marketJob),
    ERRANDS.entry('market', browsing),
    ROUND.entry('market', walls),
    STANDING.entry('market', solid),
    LANDINGS.entry('market-bridge', {
      name: 'narrows.bridge',
      radius: ROOM,
      where: () => mark,
      when: (world) => during('round', 'market')(world) && wants('carved')(world),
    }),
    SIGHTS.entry('market', (world) => {
      if (!open(world) || !at(TOWN)(world)) return undefined;
      const place = world.define(PLACES, TOWN);
      return { ...fromSite(place, LOOK.x, LOOK.z), from: fromSite(place, FROM.x, FROM.z), idle: true };
    }),
    // She is not at the camp, so she says nothing from there.
    SILENCES.entry('market-dagny', {
      who: SHE,
      when: (world) => findPerson(world, SHE)?.busy === BY,
      but: ['market.', 'dagny.warn.'],
    }),
    SILENCES.entry('market-ylva', {
      who: YLVA,
      when: (world) => during('round')(world) && wants('carved')(world),
      but: 'market.',
    }),

    remark('market.call', { on: 'jobs:offered', who: [SHE, 'tilda', SHE], when: [first], once: true }),
    remark('market.call.still', {
      on: 'jobs:offered',
      who: SHE,
      ways: 2,
      when: [first, said('market.call', 60)],
    }),
    remark('market.call.again', { on: 'jobs:offered', who: SHE, ways: 4, when: [again] }),
    remark('market.missed', {
      on: 'jobs:withdrawn',
      who: 'tilda',
      ways: 2,
      when: [(_, { job }) => job.type === MARKET, () => true],
    }),
    remark('market.take', { on: 'jobs:accepted', who: SHE, when: [first], once: true }),
    remark('market.take.again', { on: 'jobs:accepted', who: SHE, ways: 3, when: [again] }),

    remark('market.sits', { on: 'watch', who: SHE, when: [aboard, during('round')], once: true }),
    remark('market.up', {
      on: 'flight:liftoff',
      who: SHE,
      when: [mine, aboard, during('round')],
      once: true,
      after: 2.5,
    }),
    remark('market.up.again', {
      on: 'flight:liftoff',
      who: SHE,
      ways: 4,
      when: [mine, aboard, during('round'), (world) => !debut(world)],
      once: perJob,
      after: 2.5,
    }),
    remark('market.minds', { on: 'watch', who: 'tilda', when: [flies(9), debut], once: true }),
    chat(OUT, 'seat', SHE, 13, flies(20), during('round')),
    chat(OUT, 'voice', SHE, 13, flies(20), during('round')),
    chat(OUT, 'heights', SHE, 13, flies(12), during('round'), said('market.seat')),
    chat(OUT, 'tins', SHE, 13, flies(20), during('round'), said('market.voice')),
    chat(OUT, 'hill', SHE, 13, flies(20), during('round'), said('market.seat')),
    remark('market.half', {
      on: 'watch',
      who: SHE,
      ways: 3,
      when: [aboard, during('round'), (world) => hourOf(world) > 9.4 && hourOf(world) < 9.8],
      once: perJob,
    }),
    remark('market.ten', {
      on: 'watch',
      who: SHE,
      ways: 2,
      when: [aboard, during('round', 'market'), (world) => hourOf(world) > 10.05],
      once: perJob,
    }),

    remark('market.ylva', {
      on: 'landmark:in',
      who: YLVA,
      when: [(_, { id }) => id === 'six-arch', during('round'), wants('carved'), debut],
      once: true,
    }),
    remark('market.ylva.again', {
      on: 'landmark:in',
      who: YLVA,
      ways: 3,
      when: [(_, { id }) => id === 'six-arch', during('round'), wants('carved')],
      once: perJob,
    }),
    remark('market.spoons', {
      on: 'watch',
      who: YLVA,
      when: [onBridge, wants('carved'), (world) => world.state(Market).hers.does === 'goes'],
      once: true,
    }),
    remark('market.given', { on: 'market:given', who: [SHE, YLVA], when: [aboard], once: true, after: 1 }),
    remark('market.given.again', {
      on: 'market:given',
      who: YLVA,
      ways: 3,
      when: [(world) => !debut(world)],
      after: 1,
    }),
    remark('market.runa', {
      on: 'watch',
      who: 'runa',
      when: [at('arnica'), wants('cheese'), (world) => !world.state(Arnica).closed],
      once: true,
    }),
    remark('market.runa.again', {
      on: 'watch',
      who: 'runa',
      ways: 2,
      when: [at('arnica'), wants('cheese'), said('market.runa', 900)],
      once: perJob,
    }),
    remark('market.smudge', {
      on: 'flight:touchdown',
      who: SHE,
      when: [mine, aboard, over('teasel'), (world) => world.state(Teasel).visits > 0],
      once: true,
      after: 1.5,
    }),

    remark('market.people', {
      on: 'flight:touchdown',
      who: SHE,
      when: [mine, aboard, over(TOWN), during('round', 'market')],
      once: true,
      after: 0.8,
    }),
    remark('market.first', {
      on: 'market:stands',
      who: 'tilda',
      when: [(_, e) => e.count === 1, debut],
      once: true,
    }),
    remark('market.opens', {
      on: 'market:opens',
      who: 'tilda',
      when: [(_, e) => !e.early, debut],
      once: true,
      after: 9,
    }),
    remark('market.opens.early', {
      on: 'market:opens',
      who: 'tilda',
      when: [(_, e) => e.early],
      once: true,
      after: 9,
    }),
    remark('market.opens.again', { on: 'market:opens', who: 'tilda', ways: 4, after: 9 }),
    remark('market.empty', { on: 'watch', who: 'tilda', when: [sold(28), empty], once: true }),
    chat(SPARK, 'name', SHE, 9, sold(18), stands('peaches')),
    chat(SPARK, 'taller', 'tilda', 9, sold(30), stands('peaches')),
    chat(SPARK, 'bird', 'casper', 9, sold(40), stands('carved'), said('market.spoons')),
    chat(SPARK, 'cheese', 'tilda', 9, sold(50), stands('cheese')),
    chat(SPARK, 'trade', SHE, 9, sold(70), stands('peaches')),
    remark('market.talk', {
      on: 'watch',
      who: 'tilda',
      ways: 4,
      when: [sold(35), (world) => !debut(world)],
      once: perJob,
      urgency: 'chat',
    }),
    remark('market.blown', {
      on: 'market:blown',
      who: SHE,
      ways: 2,
      when: [(world) => findPerson(world, SHE)?.aboard === null],
      every: 20,
      urgency: 'now',
    }),
    remark('market.wool', {
      on: 'watch',
      who: SHE,
      when: [
        ...[sold(60), stands('peaches'), at(TOWN)],
        (world) => world.state(Market).wool === null && world.state(Outfit).money >= WOOL,
      ],
      every: 1200,
      ask: { answers: ['buy', 'no'], seconds: 24 },
    }),
    remark('market.wool.bought', { on: 'radio:answered', who: SHE, when: [answered('market.wool', 'buy')] }),
    remark('market.wool.pity', { on: 'radio:answered', who: SHE, when: [answered('market.wool', 'no')] }),

    remark('market.over', { on: 'market:over', who: 'tilda', when: [(_, e) => e.count > 1], once: true }),
    remark('market.over.again', { on: 'market:over', who: 'tilda', ways: 3, when: [(_, e) => e.count > 0] }),
    remark('market.over.none', { on: 'market:over', who: SHE, ways: 2, when: [(_, e) => e.count === 0] }),

    remark('market.tied', {
      on: 'flight:liftoff',
      who: SHE,
      when: [mine, aboard, during('home'), (world) => world.state(Market).wool === 'tied', () => true],
      once: true,
      after: 7,
    }),
    remark('market.home', {
      on: 'flight:liftoff',
      who: SHE,
      ways: 4,
      when: [mine, aboard, during('home')],
      once: perJob,
      after: 2,
    }),
    chat(HOMEWARD, 'nine', SHE, 12, flies(22), during('home'), stands('peaches')),
    chat(HOMEWARD, 'yes', SHE, 12, flies(34), during('home'), stands('peaches'), said('market.nine')),
    remark('market.back', {
      on: 'flight:touchdown',
      who: SHE,
      when: [mine, aboard, during('home', 'out'), over(HOME)],
      once: true,
      after: 1.2,
    }),
    remark('market.walk', {
      on: 'jobs:failed',
      who: SHE,
      when: [
        (_, { job, why }) => why === 'dropped' && job.type === MARKET,
        (world) => findPerson(world, SHE)?.busy === BY,
      ],
    }),
  ],
});
