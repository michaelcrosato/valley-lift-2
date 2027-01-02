import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/cargo/api.ts';
import { between } from '#features/clock/api.ts';
import '#features/cows/api.ts';
import '#features/factions/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import '#features/fog/api.ts';
import '#features/ground/api.ts';
import { finished, hoursSince, JOB_TYPES, Jobs, perJob } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { ERRANDS, findPerson, leave, letGo, sendHome } from '#features/people/api.ts';
import { playerAt, PLACES, standAt } from '#features/places/api.ts';
import '#features/showers/api.ts';
import { answered, remark, said, SILENCES, Talk, unsaid, type Remark } from '#features/talk/api.ts';
import { Teasel } from '#features/teasel/api.ts';
import {
  aboard,
  AGAIN,
  ANSWERS,
  ashore,
  Butter,
  BUTTER,
  BY,
  churning,
  dishOf,
  dozes,
  FROM,
  met,
  OPENS,
  TALKS,
  TO,
  type Dish,
  type Step,
  type Stuff,
} from './api.ts';
import { churn } from './churn.ts';
import { butterJob } from './job.ts';
import { meeting } from './meet.ts';
import { bumped, nap } from './nap.ts';

type Offer = GameEvents['jobs:offered' | 'jobs:accepted'];
type When = (world: World) => boolean;
const first = (_: World, e: Offer): boolean => e.job.about === BUTTER;
const again = (_: World, e: Offer): boolean => e.job.about === AGAIN;
const paid =
  (dish: Dish) =>
  (_: World, { slip: { job } }: GameEvents['jobs:paid']): boolean =>
    job.about === BUTTER && job.data.dish === dish;

/** In the air for so many seconds, with her on board. */
const cruises =
  (seconds: number): When =>
  (world) =>
    aboard(world) && (playerCraft(world)?.craft.read.airborneFor ?? 0) > seconds;
const there: When = churning('fly');
const back: When = (world) => world.state(Butter).nap !== null && !dozes(world);
/** Nothing has happened in the trough for so long, seconds. */
const idle =
  (seconds: number): When =>
  (world) =>
    there(world) && world.state(Butter).idle > seconds;
/** You stand on a green, where one can hear people who have no radio. */
const at =
  (place: string): When =>
  (world) => {
    const you = playerAt(world);
    return you?.place === place && you.craft.read.landed && !you.craft.wrecked;
  };
const near =
  (who: string): When =>
  (world) => {
    const you = playerAt(world);
    const p = findPerson(world, who);
    return at(TO)(world) && p !== undefined && you !== undefined && Math.hypot(p.x - you.x, p.z - you.z) < 24;
  };
/** What she has learnt to send, and believes to be a word. */
const spells = (word: 'over' | 'oser'): When =>
  said(word === 'over' ? 'teasel.breakfast' : 'teasel.breakfast.dare');
const does =
  (step: Step) =>
  (world: World, e: GameEvents['butter:meets']): boolean =>
    e.step === step && at(TO)(world);
const opens =
  (dish: Dish) =>
  (_: World, e: GameEvents['butter:opened']): boolean =>
    e.dish === dish;
const turns =
  (stuff: Stuff) =>
  (world: World, e: GameEvents['butter:turned']): boolean =>
    e.stuff === stuff && aboard(world);
const wakes =
  (by: GameEvents['butter:awake']['by']) =>
  (_: World, e: GameEvents['butter:awake']): boolean =>
    e.by === by;

/** What she talks about on the way there, and on the way back. Each of it once. */
const OUT = ['beside', 'asked', 'tall', 'hands', 'idiot', 'pencil'] as const;
const HOMEWARD = ['four', 'nail', 'mirror', 'loud'] as const;
/** Seconds from one of these to the next. */
const PAUSE = { out: 14, home: 10 } as const;
const quiet =
  (ids: readonly string[], pause: number): When =>
  (world) =>
    ids.every((id) => unsaid(`butter.${id}`)(world) || said(`butter.${id}`, pause)(world));
const chat = (
  id: (typeof OUT)[number] | (typeof HOMEWARD)[number],
  ...when: readonly When[]
): ReturnType<typeof remark> => {
  const out = OUT.some((o) => o === id);
  const how: Remark<'watch'> = {
    on: 'watch',
    who: TALKS,
    when: out
      ? [cruises(22), there, quiet(OUT, PAUSE.out), ...when]
      : [cruises(5), back, quiet(HOMEWARD, PAUSE.home), ...when],
    once: true,
    urgency: 'chat',
  };
  return remark(`butter.${id}`, how);
};
/** The next day, or the one after. */
const since =
  (hours: number): When =>
  (world) =>
    finished(BUTTER)(world) && hoursSince(world, BUTTER) > hours;
/** Once she had butter out, and nothing to put it on. */
const knife: When = (world) => {
  const told = world.state(Talk).told['loaf.cold.again'];
  return told !== undefined && (told.way === 2 || told.past?.includes(2) === true);
};
/** So far off nobody sees who walks home over the hill, metres. */
const UNSEEN = 400;

/**
 * There is more milk than a town can drink, and no churn. There is a helicopter that rattles between hovering and flying,
 * which everybody has learnt to avoid. And there is a girl who has talked for weeks to somebody with a mirror.
 */
export default defineSim({
  id: 'butter',
  requires: [
    ...['cargo', 'clock', 'cows', 'factions', 'flight', 'fog', 'ground', 'jobs', 'net'],
    ...['outfit', 'people', 'places', 'showers', 'talk', 'teasel'],
  ],
  states: [Butter],
  systems: [
    { id: 'butter.churn', phase: 'react', every: 0.1, run: churn },
    { id: 'butter.nap', phase: 'react', every: 0.1, run: nap },
    { id: 'butter.meeting', phase: 'decide', run: meeting },
    {
      // She has got out somewhere, and nobody is going to fetch her any more.
      id: 'butter.strays',
      phase: 'story',
      every: 2,
      run(world) {
        const p = findPerson(world, TALKS);
        if (p?.busy !== BY || world.state(Jobs).active?.type === BUTTER) return;
        if (p.aboard) leave(p);
        else if (ashore(world)) letGo(world, TALKS, BY);
        else {
          const you = playerAt(world);
          if (!you || Math.hypot(p.x - you.x, p.z - you.z) > UNSEEN) sendHome(world, p);
        }
      },
    },
    {
      // Whoever has come down once comes down again.
      id: 'butter.down',
      phase: 'story',
      every: 2,
      run(world) {
        const p = met(world) ? findPerson(world, ANSWERS) : undefined;
        if (p && 'place' in p.lives && p.lives.meet === undefined) p.lives = { ...p.lives, meet: 'step' };
      },
    },
  ],
  on: {
    'flight:touchdown'(e, world) {
      bumped(world, e);
    },
  },
  content: [
    JOB_TYPES.entry('butter', butterJob),
    ERRANDS.entry('nela', (world, p) => {
      if (p.who !== ANSWERS || !met(world)) return undefined;
      const spot = between(8.7, 10.3)(world) ? 'pegs' : between(15.4, 17)(world) ? 'step' : undefined;
      const place = world.define(PLACES, TO);
      const to = spot && place.spots?.[spot];
      return to && standAt(place, to);
    }),
    SIGHTS.entry('butter', (world) => {
      const { meet } = world.state(Butter);
      const p = meet && !meet.alone && findPerson(world, ANSWERS);
      return p ? { x: p.x, z: p.z, rare: true } : undefined;
    }),
    // She has a town to speak for, and for once she is not there.
    SILENCES.entry('butter-tilda', {
      who: TALKS,
      when: (world) => findPerson(world, TALKS)?.busy === BY,
      but: 'butter.',
    }),
    SILENCES.entry('butter-green', { when: (world) => world.state(Butter).meet !== null, but: 'butter.' }),

    remark('butter.call', {
      on: 'jobs:offered',
      who: [TALKS, 'dagny', TALKS, TALKS],
      when: [first],
      once: true,
    }),
    remark('butter.call.still', {
      on: 'jobs:offered',
      who: TALKS,
      ways: 2,
      when: [first, said('butter.call', 120)],
    }),
    remark('butter.take', { on: 'jobs:accepted', who: TALKS, when: [first], once: true }),
    remark('butter.take.again', { on: 'jobs:accepted', who: TALKS, when: [first] }),
    remark('butter.again.call', { on: 'jobs:offered', who: TALKS, ways: 4, when: [again] }),
    remark('butter.again.take', { on: 'jobs:accepted', who: TALKS, ways: 3, when: [again] }),

    remark('butter.nails', {
      on: 'watch',
      who: TALKS,
      when: [aboard, churning()],
      once: true,
    }),
    remark('butter.stay', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [mine, there, aboard, () => true],
      once: true,
      after: 3,
    }),
    remark('butter.again.stay', {
      on: 'flight:liftoff',
      who: 'dagny',
      ways: 3,
      when: [mine, there, () => true],
      once: perJob,
      after: 3,
    }),
    remark('butter.minds', {
      on: 'watch',
      who: 'emil',
      when: [cruises(15), there],
      once: true,
    }),
    chat('beside', () => true, unsaid('butter.tall')),
    chat('asked'),
    chat('tall', said('butter.beside')),
    chat('hands', said('butter.beside')),
    chat('idiot', said('teasel.name.tilda')),
    chat('pencil', said('butter.beside')),

    remark('butter.smooth', {
      on: 'watch',
      who: TALKS,
      ways: 6,
      when: [idle(9), aboard],
      every: 24,
    }),
    remark('butter.smooth.again', {
      on: 'watch',
      who: 'dagny',
      ways: 4,
      when: [idle(14), (world) => !aboard(world)],
      every: 55,
    }),
    remark('butter.spilt', {
      on: 'butter:spilt',
      who: TALKS,
      ways: 3,
      when: [aboard],
      every: 40,
      after: 0.8,
    }),
    remark('butter.stiff', { on: 'butter:turned', who: [TALKS, 'dagny'], when: [turns('whipped')] }),
    remark('butter.lumps', { on: 'butter:turned', who: TALKS, when: [turns('lumps')] }),
    remark('butter.done', { on: 'butter:turned', who: TALKS, when: [turns('butter')], urgency: 'now' }),

    remark('butter.there', {
      on: 'flight:touchdown',
      who: TALKS,
      when: [mine, aboard, there, (world) => playerAt(world)?.place === TO],
      once: perJob,
      after: 1.2,
    }),
    ...(['cream', 'whipped'] as const).map((dish) =>
      remark(`butter.there.${dish}`, {
        on: 'flight:touchdown',
        who: TALKS,
        when: [
          ...[mine, aboard, there],
          (world) => playerAt(world)?.place === TO,
          (world) => dishOf(world.state(Butter).churned) === dish,
        ],
        once: perJob,
        after: 1.2,
      }),
    ),

    remark('butter.stairs', { on: 'butter:meets', who: OPENS, when: [does('comes')], after: 0.8 }),
    remark('butter.smaller', {
      on: 'butter:meets',
      who: [TALKS, ANSWERS, TALKS],
      when: [does('words'), spells('over')],
      after: 0.9,
    }),
    remark('butter.oser', {
      on: 'butter:meets',
      who: [TALKS, ANSWERS, TALKS],
      when: [does('words'), spells('oser')],
      after: 0.9,
    }),
    remark('butter.shakes', { on: 'butter:meets', who: OPENS, when: [does('hands')], after: 4 }),
    ...(['butter', 'whipped', 'cream'] as const).flatMap((dish) => [
      remark(`butter.opened.${dish}`, {
        on: 'butter:opened',
        who: [OPENS, TALKS],
        when: [opens(dish), at(TO), (world) => world.state(Butter).meet?.alone !== true],
        after: 0.6,
      }),
      remark(`butter.lid.${dish}`, {
        on: 'butter:opened',
        who: OPENS,
        ways: dish === 'butter' ? 3 : 2,
        when: [opens(dish), at(TO)],
        after: 0.6,
      }),
    ]),
    remark('butter.parts', {
      on: 'butter:meets',
      who: [ANSWERS, TALKS],
      when: [does('parts')],
      after: 0.5,
    }),
    remark('butter.left', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [
        mine,
        (world) => churning('meet')(world) || churning('back')(world),
        (world) => findPerson(world, TALKS)?.busy === BY && !aboard(world),
      ],
      once: perJob,
      after: 3,
    }),

    chat('four', () => true),
    chat('nail', said('butter.four')),
    chat('mirror', said('butter.four')),
    chat('loud', said('butter.four')),
    remark('butter.drops', { on: 'butter:asleep', who: TALKS, once: perJob }),
    remark('butter.gone', {
      on: 'watch',
      who: 'emil',
      when: [dozes, said('butter.drops', 10)],
      once: true,
      ask: { answers: ['asleep', 'fine'], seconds: 15 },
    }),
    remark('butter.gone.round', {
      on: 'radio:answered',
      who: 'emil',
      when: [answered('butter.gone', 'asleep')],
    }),
    remark('butter.gone.guess', {
      on: 'radio:answered',
      who: 'emil',
      when: [answered('butter.gone', 'fine')],
    }),
    remark('butter.gone.silence', { on: 'radio:answered', who: 'emil', when: [answered('butter.gone')] }),
    remark('butter.mumbles', {
      on: 'watch',
      who: TALKS,
      when: [dozes, said('butter.gone', 24)],
      once: true,
      urgency: 'chat',
    }),
    remark('butter.whispers', {
      on: 'watch',
      who: 'dagny',
      when: [dozes, said('butter.mumbles', 7)],
      once: true,
      urgency: 'chat',
    }),
    remark('butter.shaken', { on: 'butter:awake', who: TALKS, ways: 3, when: [wakes('shaken')], after: 0.5 }),
    remark('butter.bump', { on: 'butter:awake', who: TALKS, when: [wakes('bump')], after: 0.7 }),
    remark('butter.quiet', { on: 'butter:awake', who: [TALKS, 'emil'], when: [wakes('quiet')], after: 0.6 }),

    ...(['butter', 'whipped', 'cream'] as const).map((dish) =>
      remark(`butter.paid.${dish}`, {
        on: 'jobs:paid',
        who: 'dagny',
        when: [paid(dish), () => true],
        once: true,
        after: 7,
      }),
    ),
    remark('butter.knife', {
      on: 'watch',
      who: 'dagny',
      when: [at(HOME), (world) => world.state(Butter).made > 0, since(9), between(6.5, 12), knife],
      once: true,
    }),
    remark('butter.half', {
      on: 'watch',
      who: 'dagny',
      when: [at(HOME), (world) => world.state(Butter).made > 0, since(9), unsaid('butter.knife')],
      once: true,
    }),
    remark('butter.named', {
      on: 'watch',
      who: [TALKS, 'dagny'],
      when: [since(14), onNet(FROM), between(8, 18), (world) => playerAt(world)?.craft.read.landed === false],
      once: true,
    }),
    remark('butter.mornings', {
      on: 'watch',
      who: OPENS,
      when: [near(OPENS), since(14)],
      once: true,
    }),
    remark('butter.nela', {
      on: 'watch',
      who: ANSWERS,
      ways: 6,
      when: [near(ANSWERS), met, since(1), (world) => world.state(Butter).meet === null],
      once: (world) => world.state(Teasel).visits,
      urgency: 'chat',
    }),
  ],
});
