import { defineSim, headingToQuat, vec3, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { dayOf } from '#features/clock/api.ts';
import { remember } from '#features/factions/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import '#features/hook/api.ts';
import { finished, GIVEN, idle, JOB_TYPES, perJob, waited, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { bankAt, ROAD } from '#features/narrows/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { beside, findPerson, ROUND } from '#features/people/api.ts';
import { LANDINGS, playerAt, PLACES } from '#features/places/api.ts';
import '#features/player/api.ts';
import { rigging } from '#features/rig/api.ts';
import { answered, remark, said, SILENCES, unsaid } from '#features/talk/api.ts';
import { STRANDS } from '#features/telegraph/api.ts';
import { Wire, WIRE } from './api.ts';
import {
  bankOf,
  besideDrum,
  drumOf,
  far,
  inCamp,
  inStock,
  loose,
  restock,
  seenFrom,
  tidy,
  UNSEEN,
} from './drum.ts';
import { GAP, mend, overGap, tear } from './gap.ts';
import { DOWN, PUMP, wireJob } from './job.ts';
import { payOut } from './paying.ts';
import { reel } from './reel.ts';
import { HE, SHE } from './people.ts';
import { topAt } from './table.ts';
import { hands, work } from './work.ts';

const CLIP = 'wire.clip';

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === WIRE;
const on = workingOn(WIRE);
const flying = workingOn(WIRE, 'fly');
const crossing = workingOn(WIRE, 'cross');
/** It hangs where it should, and the drum does not come back. */
const across = (world: World): boolean => finished(WIRE)(world) || workingOn(WIRE, GIVEN)(world);
const along = beside(HE);
const his = (_: World, e: { readonly who: string }): boolean => e.who === HE;
const hangs = (world: World): boolean => {
  const you = playerCraft(world);
  return you !== undefined && drumOf(world)?.slung.craft === you.entity;
};
/** So far from a spot on the bridge, and so high above the road at most. */
const over =
  (at: { readonly x: number; readonly z: number }, away: number, high: number) =>
  (world: World): boolean => {
    const you = playerAt(world);
    return you !== undefined && far(you, at) < away && you.y - ROAD < high;
  };
const gap = (_: World, e: { readonly id: string }): boolean => e.id === GAP;
/** After somebody has flown into it. */
const mended = (world: World): boolean => world.state(Wire).strung?.fast === true;
const metres = (_: World, e: { readonly by: number }): { m: number } => ({
  m: Math.max(1, Math.round(e.by)),
});
/** The drum, and it has just been set down on this side. */
const setOn = (bank: 'far' | 'hers') => (world: World, e: { readonly load: number }) =>
  e.load === world.state(Wire).drum && bankAt(drumOf(world)?.body.p ?? vec3()) === bank;

/**
 * A telegraph wire across the gap in Six Arch. The drum it is on hangs on a line under the helicopter. Emil makes one end
 * fast on the far side, the wire runs off behind you, and Ylva ties the other.
 */
export default defineSim({
  id: 'wire',
  requires: [
    ...['hook', 'physics', 'rig', 'jobs', 'haul', 'people', 'narrows', 'net', 'talk', 'clock', 'hay'],
    ...['larkspur', 'sorrel', 'emil', 'dagny', 'landmarks', 'flight', 'ground', 'places', 'factions'],
    'telegraph',
  ],
  states: [Wire],
  systems: [
    {
      id: 'wire.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        work(world, on(world) && !workingOn(WIRE, GIVEN)(world));
      },
    },
    { id: 'wire.pay', phase: 'push', run: payOut },
    { id: 'wire.hands', phase: 'react', after: ['people.walk'], run: hands },
    {
      id: 'wire.tidy',
      phase: 'story',
      every: 2,
      run(world) {
        tidy(world);
        if (across(world)) {
          // By the time you are home, two crates are a table too.
          const { top } = world.state(Wire);
          if (!top.spare && seenFrom(world, world.define(PLACES, HOME)) > UNSEEN) top.on = 'crates';
          mend(world);
        } else if (!on(world) && inStock(world))
          // And if it was lost, Dagny has rolled the next one there.
          restock(world);
      },
    },
  ],
  start(world) {
    restock(world);
  },
  // A game from before there was a drum in the camp.
  resume(world) {
    const s = world.state(Wire);
    if (finished(WIRE)(world)) return;
    if (!drumOf(world)) restock(world);
    if (finished(PUMP)(world)) s.pumped ??= dayOf(world) - 1;
  },
  on: {
    'jobs:paid'({ slip }, world) {
      if (slip.job.about === PUMP) world.state(Wire).pumped = dayOf(world);
    },
    'jobs:failed'({ job, why }, world) {
      if (job.about === WIRE && why !== 'dropped') world.state(Wire).lost++;
    },
    'telegraph:cut'({ id }, world) {
      if (id !== GAP) return;
      tear(world);
      remember(world, 'sorrel', 'wire.deed.cut', -0.05);
    },
    // Whatever was broken there has been cleared away by the time you open your eyes.
    'player:ready'({ again }, world) {
      if (again && !finished(WIRE)(world)) restock(world);
    },
    'clock:passed'(_, world) {
      if (!finished(WIRE)(world) && !on(world)) restock(world);
    },
    'radio:answered'({ id, answer }, world) {
      if (id !== CLIP) return;
      const s = world.state(Wire);
      s.clip = answer === 'on' ? 'on' : answer === 'off' ? 'off' : 'river';
      if (answer === 'on') {
        remember(world, 'front', 'wire.deed.on', 0.06);
        remember(world, 'sorrel', 'wire.deed.on', -0.04);
      }
      if (answer === 'off') {
        remember(world, 'front', 'wire.deed.off', -0.03);
        remember(world, 'sorrel', 'wire.deed.off', 0.03);
      }
    },
  },
  content: [
    ...reel,
    JOB_TYPES.entry('wire', wireJob),
    STRANDS.entry('gap', overGap),
    ROUND.entry('table', (world) => {
      const at = topAt(world);
      return at ? [{ ...at, wide: 0.8, long: 1 }] : [];
    }),
    STANDING.entry('table', (world, x, z) => {
      const at = world.state(Wire).top.on === 'crates' ? topAt(world) : undefined;
      if (!at || far(at, { x, z }) > 40) return [];
      const y = world.use(Ground).height(at.x, at.z);
      const shapes: Standing['shapes'] = ({ ColliderDesc }) => [
        ColliderDesc.cuboid(0.37, 0.35, 0.47)
          .setTranslation(at.x, y + 0.35, at.z)
          .setRotation(headingToQuat(at.heading)),
      ];
      return [{ key: 'dagny-table', kind: 'prop', shapes }];
    }),
    LANDINGS.entry('wire-far', {
      name: 'narrows.bridge',
      radius: 2.4,
      load: true,
      ring: true,
      where: () => DOWN.far,
      when: flying,
    }),
    LANDINGS.entry('wire-hers', {
      name: 'narrows.bridge',
      radius: 2,
      load: true,
      ring: true,
      where: () => DOWN.hers,
      when: crossing,
    }),
    LANDINGS.entry('wire-drum', {
      name: 'wire.drum',
      radius: 1.3,
      ring: true,
      where: (world) => ({ heading: world.define(PLACES, HOME).heading, x: 0, z: 0, ...besideDrum(world) }),
      when(world) {
        const d = drumOf(world);
        return on(world) && !workingOn(WIRE, GIVEN)(world) && d !== undefined && loose(d);
      },
    }),
    SIGHTS.entry('wire', (world) => {
      const { does } = world.state(Wire).his;
      const p = findPerson(world, HE);
      const works = does === 'goes' || does === 'takes' || does === 'brings' || does === 'ties';
      return on(world) && works && p ? { x: p.x, z: p.z } : undefined;
    }),
    // He has a small radio with him, and says on it what there is to say about the wire. Nothing about clocks.
    SILENCES.entry('wire-emil', {
      who: HE,
      when(world) {
        const lives = findPerson(world, HE)?.lives;
        return (
          finished(PUMP)(world) && lives !== undefined && !('place' in lives && lives.place === 'sorrel')
        );
      },
      // Somebody may have left him in charge of the town.
      but: ['wire.', 'lineside.', 'butter.'],
    }),
    // She has a wire to tie, and no time to be pleased to see you.
    SILENCES.entry('wire-ylva', { who: SHE, when: on, but: 'wire.' }),

    remark('wire.offer', { on: 'jobs:offered', who: ['dagny', HE, 'dagny'], when: [about], once: true }),
    remark('wire.offer.again', { on: 'jobs:offered', who: 'dagny', when: [about, said('wire.offer', 60)] }),
    remark('wire.withdrawn', { on: 'jobs:withdrawn', who: 'dagny', when: [about, said('wire.offer')] }),
    remark('wire.take', { on: 'jobs:accepted', who: 'dagny', when: [about], once: true, hush: true }),
    remark('wire.take.again', { on: 'jobs:accepted', who: 'dagny', when: [about, () => true], hush: true }),
    remark('wire.hop', {
      on: 'watch',
      who: 'dagny',
      when: [
        workingOn(WIRE, 'load'),
        waited('load', 24),
        (world) => playerAt(world)?.craft.read.landed === true && !hangs(world),
        (world) => {
          const d = drumOf(world);
          return d !== undefined && inCamp(world, d.body.p) && rigging(world, d.entity)?.craft === null;
        },
      ],
      once: perJob,
    }),
    remark('wire.short.camp', {
      on: 'rig:short',
      who: 'dagny',
      when: [on, (_, e) => e.who === 'dagny', waited('load', 9), () => true],
      params: metres,
      every: 12,
    }),
    remark('wire.board', {
      on: 'people:boarded',
      who: HE,
      when: [his, workingOn(WIRE, 'load')],
      once: true,
      after: 1,
    }),
    remark('wire.on', {
      on: 'jobs:stage',
      who: 'dagny',
      when: [about, (_, e) => e.before === 'load' && e.stage === 'fly', () => true],
      after: 0.4,
    }),
    remark('wire.up', {
      on: 'hook:lifted',
      who: 'dagny',
      when: [on, (world, e) => e.load === world.state(Wire).drum, () => true],
      once: true,
      after: 1.2,
    }),
    remark('wire.why', {
      on: 'watch',
      who: HE,
      when: [
        flying,
        along,
        hangs,
        (world) => far(playerAt(world) ?? DOWN.far, world.define(PLACES, HOME)) > 330,
      ],
      once: true,
      urgency: 'chat',
    }),
    remark('wire.rags', {
      on: 'watch',
      who: HE,
      when: [flying, along, hangs, said('wire.why', 14)],
      once: true,
      urgency: 'chat',
    }),
    remark('wire.quick', {
      on: 'watch',
      who: HE,
      when: [flying, along, hangs, (world) => (playerCraft(world)?.craft.read.speed ?? 0) > 30],
      once: true,
      urgency: 'chat',
    }),
    remark('wire.near', {
      on: 'landmark:in',
      who: ['ylva', HE],
      when: [(_, e) => e.id === 'gorge', flying, along, hangs, () => true],
      once: true,
    }),
    remark('wire.far', {
      on: 'landmark:in',
      who: HE,
      when: [(_, e) => e.id === 'six-arch', flying, along, hangs, () => true],
      once: perJob,
    }),
    remark('wire.wrong', {
      on: 'watch',
      who: 'ylva',
      when: [flying, along, hangs, over(DOWN.hers, 14, 26)],
      once: perJob,
    }),
    remark('wire.set', {
      on: 'hook:set',
      who: HE,
      when: [flying, along, setOn('far')],
      every: 20,
    }),
    remark('wire.short', { on: 'wire:short', who: HE, when: [on, along], params: metres }),
    remark('wire.out', {
      on: 'people:left',
      who: HE,
      when: [his, on, (world) => bankOf(drumOf(world)!) === 'far'],
      once: true,
      after: 0.8,
    }),
    remark('wire.tying', {
      on: 'wire:taken',
      who: HE,
      when: [(_, e) => e.bank === 'far'],
      once: true,
      after: 4,
    }),
    remark('wire.tied', { on: 'wire:tied', who: HE, when: [(_, e) => e.bank === 'far'], once: perJob }),
    remark('wire.go', {
      on: 'rig:on',
      who: HE,
      when: [on, (_, e) => e.who === HE, (world) => world.state(Wire).strung !== null],
      every: 30,
    }),
    remark('wire.sings', {
      on: 'watch',
      who: HE,
      when: [crossing, hangs, (world) => (playerCraft(world)?.craft.read.speed ?? 0) > 7],
      once: true,
    }),
    remark('wire.long', {
      on: 'wire:long',
      who: HE,
      params: (_, e) => ({ m: Math.round(e.out / 5) * 5 }),
      urgency: 'now',
    }),
    remark('wire.off', { on: 'wire:off', who: HE, when: [(_, e) => e.tied], urgency: 'now', hush: true }),
    remark('wire.torn', { on: 'wire:off', who: HE, when: [on, (_, e) => !e.tied] }),
    remark('wire.here', {
      on: 'watch',
      who: 'ylva',
      when: [crossing, hangs, over(DOWN.hers, 30, 60)],
      once: true,
    }),
    remark('wire.down', {
      on: 'hook:set',
      who: 'ylva',
      when: [crossing, setOn('hers')],
      once: perJob,
    }),
    remark('wire.crossed', {
      on: 'wire:taken',
      who: HE,
      when: [(_, e) => e.bank === 'hers'],
      after: 3,
    }),
    remark(CLIP, {
      on: 'wire:tied',
      who: SHE,
      when: [(_, e) => e.bank === 'hers'],
      ask: { answers: ['off', 'on'], seconds: 15 },
      after: 1.5,
    }),
    remark('wire.answer.off', { on: 'radio:answered', who: ['ylva', HE], when: [answered(CLIP, 'off')] }),
    remark('wire.answer.on', { on: 'radio:answered', who: ['ylva', 'tilda'], when: [answered(CLIP, 'on')] }),
    remark('wire.answer.none', { on: 'radio:answered', who: 'ylva', when: [answered(CLIP)] }),
    remark('wire.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.job.about === WIRE, () => true, () => true],
      params: (_, e) => ({ total: e.slip.total }),
    }),
    remark('wire.table', {
      on: 'watch',
      who: 'dagny',
      when: [
        idle,
        said('wire.paid', 12),
        (world) => world.state(Wire).top.on === 'crates',
        (world) => playerAt(world)?.place === HOME,
      ],
      once: true,
      urgency: 'chat',
    }),
    remark('wire.lost.hers', {
      on: 'jobs:failed',
      who: 'ylva',
      when: [
        about,
        (_, e) => e.why === 'lost',
        (world) => {
          const d = drumOf(world);
          return d !== undefined && d.slung.condition > 0 && bankOf(d) === 'hers';
        },
      ],
    }),
    remark('wire.cut', {
      on: 'telegraph:cut',
      who: ['ylva', HE],
      when: [mine, gap],
      once: true,
      after: 0.7,
      urgency: 'now',
    }),
    remark('wire.cut.again', {
      on: 'telegraph:cut',
      who: 'ylva',
      when: [mine, gap],
      after: 0.7,
      urgency: 'now',
    }),
    remark('wire.mended', {
      on: 'landmark:in',
      who: 'ylva',
      when: [(_, e) => e.id === 'six-arch', said('wire.cut', 60), mended],
      once: true,
    }),
    ...([1, 2, 3] as const).map((n) =>
      remark(`wire.lost.${n}`, {
        on: 'jobs:failed',
        who: 'dagny',
        when: [about, (_, e) => e.why === 'lost', (world) => Math.min(3, world.state(Wire).lost) === n],
        after: 5,
      }),
    ),
    remark('wire.dropped', {
      on: 'jobs:failed',
      who: 'dagny',
      when: [
        about,
        (_, e) => e.why === 'dropped',
        (world) => findPerson(world, HE)?.aboard === null && !inCamp(world, findPerson(world, HE)!),
      ],
    }),
    remark('wire.crash', {
      on: 'flight:crash',
      who: ['dagny', HE],
      when: [mine, on, along, unsaid('wire.crash')],
      once: true,
      hush: true,
      after: 0.9,
      urgency: 'now',
    }),
  ],
});
