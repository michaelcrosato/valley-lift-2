import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { between, dayOf, isDark } from '#features/clock/api.ts';
import { HE, type Way } from '#features/crew/api.ts';
import '#features/earshot/api.ts';
import '#features/factions/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { JOB_TYPES, perJob } from '#features/jobs/api.ts';
import { beside, PEOPLE, ROUND } from '#features/people/api.ts';
import { LANDINGS, playerAt } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import '#features/showers/api.ts';
import { answered, remark, said, unsaid } from '#features/talk/api.ts';
import '#features/weather/api.ts';
import { Mushrooms, SEARCH, SHE, strings, type Hint } from './api.ts';
import { searchJob } from './job.ts';
import { gap, listens, passed, searching, wander } from './outing.ts';
import { welcome } from './welcome.ts';

type Offer = GameEvents['jobs:offered' | 'jobs:accepted' | 'jobs:withdrawn' | 'jobs:failed'];
const about = (_: World, e: Offer): boolean => e.job.about === SEARCH;
const paid = (_: World, e: GameEvents['jobs:paid']): boolean => e.slip.job.about === SEARCH;
const hinted =
  (what: Hint['about']) =>
  (_: World, e: GameEvents['mushrooms:hint']): boolean =>
    e.hint.about === what;
const aboard = beside(SHE);
const aloft = (world: World): boolean => playerCraft(world)?.craft.read.landed === false;
/** Long enough in the air to look out of the window. */
const cruises = (world: World): boolean =>
  aboard(world) && (playerCraft(world)?.craft.read.airborneFor ?? 0) > 9;
/** Somebody has looked for so many seconds, and has not once switched off. */
const loud =
  (seconds: number) =>
  (world: World): boolean => {
    const { out } = world.state(Mushrooms);
    return searching(world) && out !== null && !out.found && out.looked > seconds && !listens(world);
  };
const spied =
  (way: Way) =>
  (_: World, e: GameEvents['mushrooms:found']): boolean =>
    e.lookout && e.way === way;

/** What she talks about on the way home. Each of it once. */
const CHATS = ['above', 'returns', 'knock', 'soldiers', 'age', 'small', 'umbrella', 'boots'] as const;
/** Seconds from one of these to the next. */
const PAUSE = 17;
const quiet = (world: World): boolean =>
  [...CHATS, 'dark'].every(
    (id) => unsaid(`mushrooms.chat.${id}`)(world) || said(`mushrooms.chat.${id}`, PAUSE)(world),
  );
const chat = (id: (typeof CHATS)[number] | 'dark', ...when: readonly ((world: World) => boolean)[]) =>
  remark(`mushrooms.chat.${id}`, {
    on: 'watch',
    who: SHE,
    when: [cruises, said('mushrooms.secret', PAUSE), quiet, ...when],
    once: true,
    urgency: 'chat',
  });
/** The day after you told everybody, half the town has been up there. */
const morning = (world: World): boolean => {
  const day = world.state(Mushrooms).told.at(-1);
  return day !== undefined && day < dayOf(world) && between(9.5, 18)(world);
};
/** There is one more string at the camp than yesterday. */
const given = (world: World): boolean => strings(world) > 0 && playerAt(world)?.place === 'larkspur';
const ASKS = ['mushrooms.ask', 'mushrooms.ask.again'];
/** They have said thank you, and now they want to know. */
const asks = (world: World): boolean =>
  said('mushrooms.thanks', 30)(world) && !said('mushrooms.thanks', 110)(world);
const question = {
  on: 'watch',
  who: 'tilda',
  ask: { answers: ['tell', 'keep'], seconds: 20 },
} as const;

/**
 * Hedda's mother goes for mushrooms, and now and then it gets late. Somebody has to look for her: in a circle that the town
 * draws smaller with everything it remembers, for a white umbrella, for a lantern, or by ear. She is not lost. She is late.
 */
export default defineSim({
  id: 'mushrooms',
  requires: [
    ...[
      'casper',
      'clock',
      'countryside',
      'crew',
      'earshot',
      'factions',
      'flight',
      'ground',
      'jobs',
      'people',
    ],
    ...['physics', 'places', 'player', 'radio', 'showers', 'sorrel', 'talk', 'weather'],
  ],
  states: [Mushrooms],
  systems: [
    { id: 'mushrooms.wander', phase: 'story', every: 0.1, run: wander },
    { id: 'mushrooms.welcome', phase: 'story', every: 0.1, run: welcome },
  ],
  on: {
    'clock:passed'(_, world) {
      passed(world);
    },
    'jobs:failed'({ job, why }, world) {
      const { out } = world.state(Mushrooms);
      // Whoever comes down hard on the way there can try again. She has time.
      if (job.about === SEARCH && out && (why !== 'crash' || aboard(world))) out.walks = true;
    },
    'jobs:withdrawn'({ job }, world) {
      const { out } = world.state(Mushrooms);
      if (job.about === SEARCH && out) out.walks = true;
    },
    'radio:answered'({ id, answer }, world) {
      if (!ASKS.includes(id)) return;
      const s = world.state(Mushrooms);
      (answer === 'tell' ? s.told : s.kept).push(dayOf(world));
    },
  },
  content: [
    JOB_TYPES.entry('mushrooms', searchJob),
    SPEAKERS.entry(SHE, {
      name: 'mushrooms.her.name',
      role: 'mushrooms.her.role',
      faction: 'sorrel',
      pitch: 1.02,
      pace: 0.86,
    }),
    PEOPLE.entry(SHE, {
      name: 'mushrooms.her.name',
      figure: 'hedda',
      size: 0.87,
      dyed: { '#6b4a43': '#39454f', '#514d48': '#3b3f3a', '#b0a68f': '#8f9a86', '#7d4336': '#c9c2b0' },
      mass: 54,
      lives: { place: 'sorrel', home: 'hedda-step' },
      rain: { umbrella: true },
      shade: 'parasol',
      handset: aboard,
      voice: 158,
    }),
    LANDINGS.entry('mushrooms-field', {
      name: 'mushrooms.field',
      radius: 30,
      ring: 14,
      where: (world) => {
        const { field, stands } = world.state(Mushrooms).out!.nook;
        return { ...field, heading: Math.atan2(stands.x - field.x, field.z - stands.z) };
      },
      when: (world) => searching(world) && world.state(Mushrooms).out?.found === true && !aboard(world),
    }),
    // Between the trees, and not through them.
    ROUND.entry('mushrooms-trees', (world, from, to) => {
      const { out } = world.state(Mushrooms);
      if (!out || gap(from, out.nook.field) > 130) return [];
      return world
        .use(Ground)
        .trees((from.x + to.x) / 2, (from.z + to.z) / 2, gap(from, to) / 2 + 8)
        .map(({ x, z, trunk }) => ({ x, z, heading: 0, wide: 2 * trunk, long: 2 * trunk }));
    }),

    remark('mushrooms.gone', {
      on: 'watch',
      who: 'tilda',
      ways: 3,
      when: [(world) => world.state(Mushrooms).out !== null, between(15.1, 16.2)],
      once: dayOf,
      urgency: 'chat',
    }),
    remark('mushrooms.call', {
      on: 'jobs:offered',
      who: ['tilda', 'dagny', 'tilda', 'tilda'],
      when: [about, () => true],
      once: true,
    }),
    remark('mushrooms.call.again', { on: 'jobs:offered', who: 'tilda', ways: 4, when: [about] }),
    remark('mushrooms.take', { on: 'jobs:accepted', who: 'tilda', ways: 4, when: [about] }),
    remark('mushrooms.listen', { on: 'watch', who: 'tilda', when: [loud(45)], once: true }),
    remark('mushrooms.listen.again', {
      on: 'watch',
      who: 'tilda',
      ways: 2,
      when: [loud(75), said('mushrooms.listen', 900)],
      once: perJob,
    }),
    remark('mushrooms.hint.side', {
      on: 'mushrooms:hint',
      who: 'tilda',
      ways: 3,
      when: [hinted('side')],
      params: (_, { hint }) => ({ way: hint.about === 'side' ? `mushrooms.side.${hint.side}` : '' }),
    }),
    ...(['up', 'down', 'level'] as const).map((hill) =>
      remark(`mushrooms.hint.${hill}`, {
        on: 'mushrooms:hint',
        who: 'tilda',
        ways: 3,
        when: [(_, { hint }) => hint.about === 'hill' && hint.hill === hill],
      }),
    ),
    remark('mushrooms.hint.spot', { on: 'mushrooms:hint', who: 'tilda', ways: 2, when: [hinted('spot')] }),

    remark('mushrooms.found', { on: 'mushrooms:found', who: 'tilda', ways: 4, after: 1 }),
    ...(['left', 'right', 'front', 'behind'] as const).map((way) =>
      remark(`mushrooms.spied.${way}`, {
        on: 'mushrooms:found',
        who: HE,
        ways: 2,
        when: [spied(way)],
        urgency: 'now',
      }),
    ),

    remark('mushrooms.aboard', {
      on: 'people:boarded',
      who: SHE,
      when: [(_, e) => e.who === SHE, aboard],
      once: true,
      after: 2.5,
    }),
    remark('mushrooms.aboard.again', {
      on: 'people:boarded',
      who: SHE,
      ways: 4,
      when: [(_, e) => e.who === SHE],
      after: 2.5,
    }),
    remark('mushrooms.secret', {
      on: 'watch',
      who: SHE,
      when: [aboard, aloft, cruises],
      once: true,
    }),
    ...CHATS.map((id) => chat(id)),
    chat('dark', isDark),

    remark('mushrooms.thanks', { on: 'jobs:paid', who: 'tilda', ways: 4, when: [paid], after: 2 }),
    remark('mushrooms.ask', { ...question, when: [asks], once: true }),
    remark('mushrooms.ask.again', {
      ...question,
      when: [asks, said('mushrooms.ask', 600)],
      once: (world) => world.state(Mushrooms).trips,
    }),
    ...ASKS.flatMap((id) => [
      remark(`${id}.told`, { on: 'radio:answered', who: 'tilda', when: [answered(id, 'tell')] }),
      remark(`${id}.kept`, { on: 'radio:answered', who: 'tilda', when: [answered(id, 'keep')] }),
      remark(`${id}.silent`, { on: 'radio:answered', who: 'tilda', when: [answered(id)] }),
    ]),
    remark('mushrooms.boot', {
      on: 'watch',
      who: 'tilda',
      ways: 3,
      when: [morning],
      once: (world) => world.state(Mushrooms).told.at(-1) ?? 0,
    }),
    remark('mushrooms.string', {
      on: 'watch',
      who: 'dagny',
      when: [given, between(6.5, 19)],
      once: true,
    }),
    remark('mushrooms.string.again', {
      on: 'watch',
      who: 'dagny',
      ways: 3,
      when: [given, between(6.5, 11), said('mushrooms.string', 300)],
      once: strings,
      urgency: 'chat',
    }),

    remark('mushrooms.walks', {
      on: 'jobs:withdrawn',
      who: 'tilda',
      ways: 3,
      when: [about, (_, e) => e.offered],
    }),
    remark('mushrooms.dropped', {
      on: 'jobs:failed',
      who: 'tilda',
      ways: 2,
      when: [about, (_, e) => e.why === 'dropped'],
    }),
    remark('mushrooms.midnight', {
      on: 'jobs:failed',
      who: 'tilda',
      ways: 2,
      when: [about, (_, e) => e.why === 'lost'],
    }),
    remark('mushrooms.down', {
      on: 'flight:touchdown',
      who: SHE,
      ways: 3,
      when: [mine, aboard, (world) => playerAt(world)?.place === 'sorrel'],
      once: perJob,
      after: 1,
    }),
  ],
});
