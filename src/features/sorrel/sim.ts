import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { between, isDark, strikes } from '#features/clock/api.ts';
import '#features/countryside/api.ts';
import { calledFrom, CALLERS } from '#features/earshot/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { hoursSince, Jobs, perJob, working } from '#features/jobs/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { unlit } from '#features/lights/api.ts';
import { onNet } from '#features/net/api.ts';
import { findPerson, livesAt, PEOPLE } from '#features/people/api.ts';
import { onSite, playerAt, PLACES } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { rainy } from '#features/showers/api.ts';
import { inStock } from '#features/stock/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { mended } from './clock.ts';
import { beds, freight, roofs, solids, spots } from './layout.ts';
import site from './site.json' with { type: 'json' };

const calls = onNet('sorrel');
const about =
  (id: string) =>
  (_: World, e: Pick<GameEvents['jobs:offered'], 'job'>): boolean =>
    e.job.about === id;
const paidFor =
  (id: string) =>
  (_: World, e: GameEvents['jobs:paid']): boolean =>
    e.slip.job.about === id;
const bound = (world: World): boolean => world.state(Jobs).active?.to === 'sorrel';
const via = ['gorge', 'six-arch'];
const here = (_: World, e: GameEvents['landmark:in']): boolean => e.id === 'sorrel';
/** It comes without a light. */
const hidden = (world: World): boolean => {
  const you = playerCraft(world);
  return you !== undefined && unlit(world, you.entity);
};
/** The town lies in fog. */
const white = (world: World): boolean => blind(world, 'sorrel');
const clear = (world: World): boolean => !white(world);
const wet = rainy('sorrel');
const light = (world: World): boolean => !isDark(world);
/** The tower stands behind the pad, and its bell hangs over the roofs. */
const BELL = { place: 'sorrel', spot: 'tower-in', strikes: 'bell', from: { x: 4.5, y: 15, z: 47 } } as const;
type Call = GameEvents['earshot:begin'];
const struck =
  (strikes: Call['strikes']) =>
  (_: World, e: Call): boolean =>
    e.place === 'sorrel' && e.strikes === strikes;

const by =
  (who: string) =>
  (_: World, e: Call): boolean =>
    e.who === who;

/** What they live on comes in the morning and after dinner, when somebody is up to carry it, and not twice at once. */
const STORES = 'sorrel.stores';
/** And when there is flour enough, everything else. */
const SHELVES = 'sorrel.shelves';
const LISTS = [STORES, SHELVES];
const [early, afternoon] = [between(6.2, 10.4), between(12.7, 16.3)];
const hungry = (world: World): boolean =>
  calls(world) && (early(world) || afternoon(world)) && LISTS.every((list) => hoursSince(world, list) > 4);
/** The baker needs that much in a day and a half, kg. With less than that he begins to look at the sky. */
const ENOUGH = 900;
const flourless = (world: World): boolean => inStock(world, 'sorrel', 'flour') < ENOUGH;
const floury = (world: World): boolean => !flourless(world);

/** So far from the middle of town somebody still has one of the town's small radios with them, metres. */
const REACH = 420;
/** Past the bedtime of an eleven-year-old, and of nearly everybody else. */
const late = between(21.4, 4.8);

/** A town that was silent for four years. Once it has a radio, a girl called Tilda does the talking. */
export default defineSim({
  id: 'sorrel',
  requires: ['clock', 'people', 'haul', 'net', 'talk', 'landmarks', 'lights', 'stock'],
  content: [
    PLACES.entry('sorrel', { name: 'places.sorrel', ...onSite(site), freight, solids, roofs, spots, beds }),
    LANDMARKS.entry('sorrel', { name: 'places.sorrel', x: site.x, z: site.z, radius: 1150 }),

    SPEAKERS.entry('tilda', {
      name: 'sorrel.tilda.name',
      role: 'sorrel.tilda.role',
      pitch: 1.42,
      pace: 1.2,
    }),
    PEOPLE.entry('tilda', {
      name: 'sorrel.tilda.name',
      figure: 'tilda',
      size: 0.8,
      mass: 34,
      lives: { place: 'sorrel', home: 'shop-side', meet: 'pad-back' },
      rain: { coat: 'tilda-coat', stays: true },
      // The town's radio reaches her wherever she runs about in it, and in a helicopter there is a headset.
      handset: (world) => {
        const she = findPerson(world, 'tilda');
        return !she || she.aboard !== null || Math.hypot(she.x - site.x, she.z - site.z) < REACH;
      },
      voice: 272,
    }),
    PEOPLE.entry('hedda', {
      name: 'sorrel.hedda.name',
      figure: 'hedda',
      size: 0.92,
      mass: 68,
      manner: 'folded',
      lives: { place: 'sorrel', home: 'stall', meet: 'stall-front', dry: 'stall-in' },
      voice: 192,
    }),
    PEOPLE.entry('oleg', {
      name: 'sorrel.oleg.name',
      figure: 'oleg',
      size: 1.03,
      mass: 88,
      manner: 'hips',
      lives: { place: 'sorrel', home: 'well', meet: 'pad-near' },
      rain: { coat: 'oleg-coat' },
      voice: 101,
    }),
    PEOPLE.entry('yara', {
      name: 'sorrel.yara.name',
      figure: 'yara',
      size: 0.97,
      mass: 61,
      manner: 'folded',
      lives: { place: 'sorrel', home: 'well-side', meet: 'pad-far' },
      rain: { coat: 'yara-coat' },
      voice: 211,
    }),

    // Until somebody can ring the bell again.
    CALLERS.entry('hedda', {
      place: 'sorrel',
      who: 'hedda',
      spot: 'stall-front',
      strikes: 'pan',
      when: (world) => !mended(world),
    }),
    // Whoever mends a tower clock may ring the bell. When he is away, whoever has the longest arms may.
    CALLERS.entry('emil', {
      ...BELL,
      who: 'emil',
      when: (world) => mended(world) && livesAt('emil', 'sorrel')(world),
    }),
    CALLERS.entry('oleg', {
      ...BELL,
      who: 'oleg',
      when: (world) => mended(world) && !livesAt('emil', 'sorrel')(world),
    }),

    HAULS.entry('sorrel.flour', {
      client: 'hands',
      to: 'sorrel',
      crates: [
        { kind: 'flour', mass: 330, fragile: 0.15 },
        { kind: 'flour', mass: 330, fragile: 0.15 },
        { kind: 'blankets', mass: 150, fragile: 0 },
      ],
      via,
      pay: 360,
      bonus: 60,
      once: true,
      when: calls,
    }),
    HAULS.entry('sorrel.pump', {
      client: 'sorrel',
      to: 'sorrel',
      crates: [
        { kind: 'pump', mass: 410, fragile: 0.55 },
        { kind: 'tools', mass: 260, fragile: 0.3 },
      ],
      via,
      pay: 400,
      bonus: 100,
      once: true,
      when: calls,
    }),
    HAULS.entry(STORES, {
      client: 'hands',
      to: 'sorrel',
      crates: [
        { kind: 'flour', mass: 330, fragile: 0.15 },
        { kind: 'medicine', mass: 240, fragile: 0.7 },
        { kind: 'blankets', mass: 150, fragile: 0 },
      ],
      via,
      pay: 380,
      bonus: 90,
      when: (world) => hungry(world) && flourless(world),
    }),
    HAULS.entry(SHELVES, {
      client: 'hands',
      to: 'sorrel',
      crates: [
        { kind: 'batteries', mass: 140, fragile: 0.2 },
        { kind: 'medicine', mass: 240, fragile: 0.7 },
        { kind: 'tools', mass: 190, fragile: 0.3 },
      ],
      via,
      pay: 360,
      bonus: 90,
      when: (world) => hungry(world) && floury(world),
    }),

    remark('sorrel.flour.call', {
      on: 'jobs:offered',
      who: ['tilda', 'dagny'],
      when: [about('sorrel.flour')],
    }),
    remark('sorrel.pump.call', {
      on: 'jobs:offered',
      who: ['tilda', 'dagny'],
      when: [about('sorrel.pump')],
    }),
    remark('sorrel.clock', {
      on: 'landmark:out',
      who: 'tilda',
      when: [(_, e) => e.id === 'sorrel', calls, mended],
      once: true,
    }),
    remark('sorrel.stores.call', {
      on: 'jobs:offered',
      who: 'tilda',
      ways: 5,
      when: [about(STORES)],
    }),
    remark('sorrel.shelves.call', {
      on: 'jobs:offered',
      who: 'tilda',
      ways: 6,
      when: [about(SHELVES)],
    }),
    remark('sorrel.stores.gone', {
      on: 'jobs:withdrawn',
      who: 'dagny',
      when: [(_, e) => LISTS.includes(e.job.about), (_, e) => e.offered],
    }),
    remark('sorrel.near', {
      on: 'landmark:in',
      who: 'tilda',
      ways: 7,
      when: [here, working('fly'), bound, calls],
      once: perJob,
    }),
    remark('sorrel.near.dark', {
      on: 'landmark:in',
      who: 'tilda',
      when: [here, working('fly'), bound, calls, (world) => isDark(world) && !hidden(world), clear],
      once: true,
    }),
    remark('sorrel.near.fog', {
      on: 'landmark:in',
      who: 'tilda',
      when: [here, working('fly'), bound, calls, white, unsaid('sorrel.near.fog')],
      once: true,
    }),
    remark('sorrel.near.fog.again', {
      on: 'landmark:in',
      who: 'tilda',
      ways: 2,
      when: [here, working('fly'), bound, calls, white],
      once: perJob,
    }),
    remark('sorrel.near.rain', {
      on: 'landmark:in',
      who: 'tilda',
      when: [here, working('fly'), bound, calls, wet, light, unsaid('sorrel.near.rain')],
      once: true,
    }),
    remark('sorrel.near.rain.again', {
      on: 'landmark:in',
      who: 'tilda',
      ways: 2,
      when: [here, working('fly'), bound, calls, wet, light],
      once: perJob,
    }),
    remark('sorrel.near.hidden', {
      on: 'landmark:in',
      who: 'tilda',
      when: [here, working('fly'), calls, isDark, hidden],
      once: true,
    }),
    remark('sorrel.late', {
      on: 'flight:touchdown',
      who: 'tilda',
      ways: 3,
      when: [mine, calls, late, (world) => playerAt(world)?.place === 'sorrel'],
      every: 1500,
      after: 4,
      urgency: 'chat',
    }),
    remark('sorrel.goodnight', {
      on: 'clock:struck',
      who: 'tilda',
      ways: 6,
      when: [strikes(20), calls, said('narrows.goodnight')],
      urgency: 'chat',
    }),
    // Whoever takes a job wants to know where it goes, and whoever sits there has only to look out of the window.
    remark('sorrel.fog.call', {
      on: 'jobs:accepted',
      who: ['dagny', 'tilda'],
      when: [(_, e) => e.job.to === 'sorrel', calls, white],
      once: true,
    }),
    remark('sorrel.rain.call', {
      on: 'jobs:accepted',
      who: ['dagny', 'tilda'],
      when: [(_, e) => e.job.to === 'sorrel', calls, wet],
      once: true,
    }),
    remark('sorrel.rain.down', {
      on: 'flight:touchdown',
      who: 'tilda',
      when: [mine, calls, wet, light, (world) => playerAt(world)?.place === 'sorrel'],
      once: true,
      after: 2,
    }),
    remark('sorrel.pan', {
      on: 'earshot:begin',
      who: 'tilda',
      when: [struck('pan'), calls],
      once: true,
    }),
    remark('sorrel.bell', {
      on: 'earshot:begin',
      who: 'tilda',
      when: [struck('bell'), calls, by('emil'), unsaid('sorrel.bell')],
      once: true,
    }),
    remark('sorrel.bell.again', {
      on: 'earshot:begin',
      who: 'tilda',
      ways: 2,
      when: [struck('bell'), calls, by('emil')],
      every: 300,
      urgency: 'chat',
    }),
    remark('sorrel.bell.oleg', {
      on: 'earshot:begin',
      who: 'tilda',
      when: [struck('bell'), calls, by('oleg')],
      every: 300,
      urgency: 'chat',
    }),
    remark('sorrel.fog.seen', {
      on: 'earshot:end',
      who: 'tilda',
      when: [(_, e) => e.place === 'sorrel' && e.why === 'seen', calls],
      once: true,
      after: 0.8,
    }),
    remark('sorrel.fog.down', {
      on: 'flight:touchdown',
      who: 'tilda',
      when: [
        mine,
        calls,
        (world) => playerAt(world)?.place === 'sorrel',
        (world) => calledFrom(world, 'sorrel'),
      ],
      once: true,
      after: 2,
    }),
    remark('sorrel.hay', {
      on: 'countryside:ruined',
      who: 'tilda',
      when: [mine, calls, (_, e) => e.what !== 'scarecrow' && Math.hypot(e.x - site.x, e.z - site.z) < 400],
      once: true,
      after: 5,
    }),
    remark('sorrel.scarecrow', {
      on: 'countryside:ruined',
      who: 'tilda',
      when: [mine, calls, (_, e) => e.what === 'scarecrow' && Math.hypot(e.x - site.x, e.z - site.z) < 400],
      once: true,
      after: 5,
    }),
    remark('sorrel.flour.thanks', {
      on: 'jobs:paid',
      who: 'tilda',
      when: [paidFor('sorrel.flour'), calls],
    }),
    remark('sorrel.pump.thanks', { on: 'jobs:paid', who: 'tilda', when: [paidFor('sorrel.pump'), calls] }),
    remark('sorrel.stores.thanks', {
      on: 'jobs:paid',
      who: 'tilda',
      ways: 4,
      when: [paidFor(STORES), calls],
    }),
    remark('sorrel.shelves.thanks', {
      on: 'jobs:paid',
      who: 'tilda',
      ways: 5,
      when: [paidFor(SHELVES), calls],
    }),
  ],
});
