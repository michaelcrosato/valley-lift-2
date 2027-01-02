import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { between, hoursAt } from '#features/clock/api.ts';
import '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import { footprint } from '#features/hook/api.ts';
import { finished, GIVEN, hoursSince, idle, JOB_TYPES, perJob, workingOn } from '#features/jobs/api.ts';
import '#features/net/api.ts';
import '#features/outfit/api.ts';
import { ROUND } from '#features/people/api.ts';
import '#features/physics/api.ts';
import { LANDINGS, playerAt } from '#features/places/api.ts';
import { HOVERS, STRETCH } from '#features/rig/api.ts';
import '#features/showers/api.ts';
import { remark, said, SILENCES, unsaid } from '#features/talk/api.ts';
import '#features/teasel/api.ts';
import { STRANDS } from '#features/telegraph/api.ts';
import { BOAT, Ferry, goes, isRope } from './api.ts';
import { boatOf, hold, put, watchHer } from './boat.ts';
import { LUKA, OLEG } from './crew.ts';
import { load } from './hull.ts';
import { due, ferryJob, TOWN } from './job.ts';
import { hands, ringAt } from './oleg.ts';
import { mend, rope } from './rope.ts';
import { over, visiting } from './visit.ts';
import { BANKS, far, postAt, shore, STONES, TALL } from './water.ts';
import { tidy, work } from './work.ts';

const TICKS = 0.1;

const on = workingOn(BOAT);
const going = (world: World): boolean => on(world) && !workingOn(BOAT, GIVEN)(world);
const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === BOAT;
const hers = (world: World, e: { readonly load: number }): boolean => e.load === world.state(Ferry).hull;
const his = (_: World, e: { readonly who: string }): boolean => e.who === OLEG;
const towing = workingOn(BOAT, 'tow');
/** You are so near to a spot, and so low. */
const near =
  (at: { readonly x: number; readonly z: number }, metres: number, high = 90) =>
  (world: World): boolean => {
    const you = playerAt(world);
    return you !== undefined && far(you, at) < metres && you.y - world.use(Ground).height(at.x, at.z) < high;
  };
const metres = (_: World, e: { readonly by: number }): { m: number } => ({
  m: Math.max(5, Math.round(e.by / 5) * 5),
});
const evening = between(17.9, 20.4);
const first = (_: World, e: GameEvents['ferry:meets']): boolean => e.first;

/** What he calls out for from the boat, while the helicopter is over the bow. */
const WISHES = [
  ['lower', 2],
  ['higher', 2],
  ['still', 2],
  ['ahead', 1],
  ['back', 1],
  ['left', 1],
  ['right', 1],
] as const;

/**
 * A ferry for a river with a village on either side. She has lain on the stones since Oleg cut her loose. He climbs in, a
 * helicopter pulls her up the river on a line, one brother throws a rope and the other one catches it. After that somebody
 * goes over every evening, and nobody needs you for it.
 */
export default defineSim({
  id: 'ferry',
  requires: [
    ...['clock', 'factions', 'flight', 'ground', 'hook', 'jobs', 'net', 'outfit', 'people', 'physics'],
    ...['places', 'rig', 'showers', 'talk', 'teasel', 'telegraph'],
  ],
  states: [Ferry],
  systems: [
    {
      id: 'ferry.work',
      phase: 'decide',
      every: TICKS,
      run(world) {
        const b = boatOf(world);
        if (b && going(world)) work(world, b, TICKS);
        watchHer(world, TICKS);
        visiting(world);
      },
    },
    { id: 'ferry.hold', phase: 'push', run: hold },
    {
      id: 'ferry.hands',
      phase: 'react',
      after: ['people.walk'],
      run(world) {
        const b = boatOf(world);
        if (b && going(world)) hands(world, b);
      },
    },
    {
      id: 'ferry.tidy',
      phase: 'story',
      every: 2,
      run(world) {
        tidy(world, on(world));
        mend(world);
      },
    },
  ],
  start(world) {
    put(world, 'stones');
  },
  // A game from before anybody had a ferry.
  resume(world) {
    if (!boatOf(world)) put(world, goes(world) ? 'sorrel' : 'stones');
  },
  on: {
    'telegraph:cut'({ id }, world) {
      if (isRope(id)) world.state(Ferry).torn = hoursAt(world);
    },
    'clock:passed'(_, world) {
      over(world);
      tidy(world, on(world));
    },
  },
  content: [
    ...load,
    JOB_TYPES.entry('ferry', ferryJob),
    STRANDS.entry('ferry', rope),
    // While she lies on the stones one walks round her.
    ROUND.entry('ferry', (world) => {
      const { hull, at } = world.state(Ferry);
      return hull !== null && at === 'stones' ? [footprint(world, hull)] : [];
    }),
    STANDING.entry('ferry', (world, x, z) =>
      BANKS.filter((at) => far(postAt(at), { x, z }) < 40).map((at) => {
        const p = postAt(at);
        const y = world.use(Ground).height(p.x, p.z);
        const shapes: Standing['shapes'] = ({ ColliderDesc }) => [
          ColliderDesc.cylinder(TALL / 2 + 0.1, 0.13).setTranslation(p.x, y + TALL / 2 + 0.1, p.z),
        ];
        return { key: `ferry-${at}`, kind: 'prop', shapes };
      }),
    ),
    LANDINGS.entry('ferry-stones', {
      name: 'ferry.stones',
      radius: 6,
      ring: true,
      where: () => ({ ...STONES.by, heading: STONES.heading }),
      when: workingOn(BOAT, 'bar'),
    }),
    LANDINGS.entry('ferry-bow', {
      name: 'ferry.boat',
      radius: STRETCH,
      hover: HOVERS,
      ring: true,
      where(world) {
        const b = boatOf(world);
        return { heading: 0, ...(b ? ringAt(b) : STONES) };
      },
      when: workingOn(BOAT, 'hook'),
    }),
    // For whoever has landed to see what becomes of it.
    SIGHTS.entry('ferry', (world) => {
      const s = world.state(Ferry);
      const you = playerAt(world);
      const b = boatOf(world);
      if (!you || !b) return undefined;
      if (going(world) && (s.his.does === 'goes' || s.his.does === 'climbs')) return { ...b.body.p };
      const { visit } = s;
      if (!visit || far(you, postAt('sorrel')) > 130) return undefined;
      const at = visit.does === 'meets' ? shore(visit.from === 'sorrel' ? 'teasel' : 'sorrel') : b.body.p;
      return { x: at.x, z: at.z, rare: true };
    }),
    SILENCES.entry('ferry-oleg', { who: OLEG, when: on, but: 'ferry.' }),

    remark('ferry.lies', {
      on: 'watch',
      who: 'tilda',
      when: [
        near(STONES, 170, 80),
        idle,
        (world) => !finished(BOAT)(world),
        (world) => world.state(Ferry).up === null,
        // Not before she has got over having a radio.
        (world) => finished('emil.radio')(world) && hoursSince(world, 'emil.radio') > 2,
      ],
      once: true,
      urgency: 'chat',
    }),
    remark('ferry.offer', {
      on: 'jobs:offered',
      who: ['dagny', OLEG, OLEG, 'tilda'],
      when: [about],
      once: true,
    }),
    remark('ferry.offer.again', { on: 'jobs:offered', who: 'dagny', when: [about, said('ferry.offer', 60)] }),
    remark('ferry.take', { on: 'jobs:accepted', who: 'dagny', when: [about, () => true], hush: true }),
    remark('ferry.board', {
      on: 'people:boarded',
      who: OLEG,
      when: [his, workingOn(BOAT), () => true],
      once: perJob,
      after: 1,
    }),
    remark('ferry.bar', {
      on: 'watch',
      who: OLEG,
      when: [workingOn(BOAT, 'bar'), near(STONES, 210), (world) => world.state(Ferry).short === 0],
      once: perJob,
    }),
    remark('ferry.short', { on: 'ferry:short', who: OLEG, params: metres }),
    remark('ferry.climbs', { on: 'ferry:climbed', who: OLEG, when: [on], once: perJob, after: 1.5 }),
    remark('ferry.ring', {
      on: 'rig:took',
      who: OLEG,
      when: [hers, () => true],
      every: 25,
      urgency: 'now',
    }),
    ...WISHES.map(([what, ways]) =>
      remark(`ferry.${what}`, {
        on: 'rig:wants',
        who: OLEG,
        ...(ways > 1 && { ways }),
        when: [hers, (_, e) => e.what === what],
        urgency: 'chat',
      }),
    ),
    remark('ferry.hooked', { on: 'rig:on', who: OLEG, when: [hers], once: perJob, urgency: 'now' }),
    remark('ferry.hooked.again', {
      on: 'rig:on',
      who: OLEG,
      when: [hers, said('ferry.hooked', 5), () => true],
      urgency: 'now',
    }),
    remark('ferry.off', { on: 'ferry:afloat', who: OLEG, when: [on], once: perJob, after: 0.6 }),
    remark('ferry.river', {
      on: 'watch',
      who: OLEG,
      when: [towing, said('ferry.off', 9), unsaid('ferry.near')],
      once: true,
      urgency: 'chat',
    }),
    remark('ferry.asked', {
      on: 'watch',
      who: OLEG,
      when: [towing, said('ferry.river', 19), unsaid('ferry.near')],
      once: true,
      urgency: 'chat',
    }),
    remark('ferry.waited', {
      on: 'watch',
      who: OLEG,
      when: [towing, said('ferry.asked', 20), unsaid('ferry.near')],
      once: true,
      urgency: 'chat',
    }),
    remark('ferry.wet', { on: 'ferry:wet', who: OLEG, when: [(_, e) => !e.full], ways: 2, every: 22 }),
    remark('ferry.full', { on: 'ferry:wet', who: OLEG, when: [(_, e) => e.full], every: 30 }),
    remark('ferry.loose', { on: 'ferry:stone', who: OLEG, when: [going], every: 15 }),
    remark('ferry.two', {
      on: 'watch',
      who: 'tilda',
      when: [towing, near(shore('teasel'), 330), (world) => world.state(Ferry).theirs.does === 'stands'],
      once: true,
    }),
    remark('ferry.near', {
      on: 'watch',
      who: OLEG,
      when: [
        towing,
        (world) => world.state(Ferry).theirs.does === 'stands',
        (world) => {
          const b = boatOf(world);
          return b !== undefined && far(b.body.p, shore('teasel')) < 62;
        },
      ],
      once: perJob,
    }),
    remark('ferry.caught', {
      on: 'ferry:thrown',
      who: OLEG,
      when: [(_, e) => e.to === 'teasel'],
      after: 1.6,
      urgency: 'now',
    }),
    remark('ferry.cross', { on: 'ferry:tied', who: OLEG, when: [(_, e) => e.at === 'teasel'] }),
    remark('ferry.throws', {
      on: 'ferry:thrown',
      who: OLEG,
      when: [(_, e) => e.to === 'sorrel'],
      urgency: 'now',
    }),
    remark('ferry.fast', { on: 'ferry:held', who: OLEG, when: [going], urgency: 'now' }),
    remark('ferry.up', { on: 'ferry:up', who: OLEG, after: 2 }),
    remark('ferry.meets', {
      on: 'ferry:meets',
      who: [LUKA, OLEG, LUKA, OLEG, 'dagny'],
      when: [first],
      after: 1,
    }),
    remark('ferry.meets.again', {
      on: 'ferry:meets',
      who: [LUKA, OLEG],
      when: [(_, e) => !e.first, near(shore('sorrel'), 150)],
      once: true,
      after: 3,
    }),
    remark('ferry.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.job.about === BOAT, () => true, () => true],
      params: (_, e) => ({ total: e.slip.total }),
    }),
    remark('ferry.dropped', { on: 'jobs:failed', who: 'dagny', when: [about, () => true, () => true] }),
    remark('ferry.nobody', {
      on: 'watch',
      who: 'tilda',
      when: [
        goes,
        idle,
        evening,
        (world) => world.state(Ferry).crossings > 1,
        (world) => playerAt(world)?.place === TOWN,
      ],
      once: true,
      urgency: 'chat',
    }),
    remark('ferry.torn', { on: 'telegraph:cut', who: OLEG, when: [(_, e) => isRope(e.id)], after: 2 }),
    remark('ferry.due', {
      on: 'watch',
      who: 'dagny',
      when: [idle, due, between(15, 18), unsaid('ferry.offer'), (world) => playerCraft(world) !== undefined],
      once: true,
      urgency: 'chat',
    }),
  ],
});
