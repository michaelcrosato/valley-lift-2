import { defineSim, headingToQuat, type GameEvents, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/casper/api.ts';
import '#features/clock/api.ts';
import '#features/flight/api.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import { Slung } from '#features/hook/api.ts';
import { finished, GIVEN, JOB_TYPES, perJob, workingOn } from '#features/jobs/api.ts';
import { toBridge } from '#features/narrows/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { ERRANDS, ROUND } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { LANDINGS, PLACES, playerAt } from '#features/places/api.ts';
import '#features/player/api.ts';
import '#features/rig/api.ts';
import { answered, remark, said, SILENCES, unsaid } from '#features/talk/api.ts';
import { spareTop } from '#features/wire/api.ts';
import { TABLE, Table, type Post } from './api.ts';
import { CRATE, crateAt, cratesOf, eats, hers, inCamp, pushes, SHE, spotIn, supper } from './camp.ts';
import { buys, down, LESS, price, sells, tableJob } from './job.ts';
import { broken, CREAKS, hangs, load, loosens, tosses } from './load.ts';
import { HIGH, RIM } from './pose.ts';
import { far, lies, turns } from './porter.ts';
import { hasWork, HE, his, inSight, inTown, lets, loses, stocks, TOWN } from './stall.ts';

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === TABLE;
const on = workingOn(TABLE);
/** It has not come down in the camp yet. */
const under = (world: World): boolean => on(world) && !workingOn(TABLE, GIVEN)(world);

/** It is in the air on your line. */
const flown = (world: World): boolean => {
  const s = world.state(Table);
  const slung = s.load === null ? undefined : world.get(s.load, Slung);
  return slung !== undefined && hangs(slung);
};
/** So near to a place. */
const near =
  (place: string, metres: number) =>
  (world: World): boolean => {
    const at = lies(world);
    return at !== undefined && far(at, world.define(PLACES, place)) < metres;
  };
/** Ylva can see it from her bridge. */
const bridge = (world: World): boolean => {
  const at = lies(world);
  if (!at) return false;
  const { x, z } = toBridge(at.x, at.z);
  return Math.hypot(x, z) < 900;
};
/** It has been tossing about on its line, and does so now. */
const dances = (world: World): boolean => {
  const s = world.state(Table);
  const body = s.load === null ? undefined : world.get(s.load, Body);
  return body !== undefined && s.loose > 0.12 && tosses(body) > 3.4;
};
const legs =
  (n: 3 | 4) =>
  (_: World, e: { readonly legs: 3 | 4 }): boolean =>
    e.legs === n;
const lost =
  (n: number) =>
  (world: World): boolean =>
    world.state(Table).lost >= n;

/** You are there to see it. */
const watched = (world: World): boolean => playerAt(world)?.place === HOME;

/** What Hedda wants to know, and what one can answer. */
const ASKS = ['table.offer', 'table.offer.again', 'table.offer.next', 'table.bolt'];
const REFUSED = 1200;

/** Seconds that it lies there before anybody gives it up, or that it has been falling. */
const GONE = { lies: 2, falls: 12 } as const;
/** It has come off your hook, or to pieces. In the town and in the camp somebody sees to it. */
const fate = (world: World): void => {
  const s = world.state(Table);
  if (s.load === null) return;
  const slung = world.get(s.load, Slung);
  const at = lies(world);
  if (!slung || !at || broken(slung)) {
    loses(world, { broken: true });
    return;
  }
  if (slung.craft !== null || (slung.stood < GONE.lies && slung.aloft < GONE.falls)) return;
  if (!inTown(world, at) && !inCamp(world, at)) loses(world, { broken: false });
};
/** What is left of one is gone when nobody looks. */
const tidy = (world: World): void => {
  const s = world.state(Table);
  const you = playerAt(world);
  s.litter = s.litter.filter(({ load: entity }) => {
    const body = world.get(entity, Body);
    if (!body) return false;
    if (world.get(entity, Slung)?.craft !== null || (you && far(you, body.p) < 420)) return true;
    world.despawn(entity);
    return false;
  });
};

/** Something that stands there, as a box or as a drum, `y` above the ground. */
const box =
  (world: World, at: Post, [x, y, z]: readonly [number, number, number]): Standing['shapes'] =>
  ({ ColliderDesc }) => [
    ColliderDesc.cuboid(x, y, z)
      .setTranslation(at.x, world.use(Ground).height(at.x, at.z) + y, at.z)
      .setRotation(headingToQuat(at.heading)),
  ];
const here = (at: Post): string => `${at.x.toFixed(2)} ${at.z.toFixed(2)}`;

/**
 * A round table of oak that Hedda has been trying to sell since the spring. You buy it for Dagny, who has eaten off two
 * crates since you flew her last table away. Casper rolls it to your helicopter on its rim. On a line it is a wing that nobody
 * asked for: fly it slowly, or it dances, and one of its legs was only ever a guest. Then Dagny gets rid of her crates.
 */
export default defineSim({
  id: 'table',
  requires: [
    ...['casper', 'flight', 'jobs', 'people', 'net', 'talk', 'clock', 'places', 'ground', 'outfit'],
    ...['physics', 'hook', 'rig', 'sorrel', 'larkspur', 'dagny', 'player', 'haul', 'wire', 'narrows'],
  ],
  states: [Table],
  systems: [
    {
      id: 'table.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        if (hasWork(world, under(world))) his(world);
        else lets(world);
        hers(world);
        loosens(world, 0.1);
      },
    },
    {
      id: 'table.hands',
      phase: 'react',
      after: ['people.walk'],
      run(world) {
        turns(world);
        pushes(world);
      },
    },
    { id: 'table.fate', phase: 'story', every: 0.5, run: fate },
    {
      id: 'table.tidy',
      phase: 'story',
      every: 2,
      run(world) {
        stocks(world);
        tidy(world);
        eats(world);
        // Somebody may have saved while she had it in her arms.
        if (world.state(Table).crates !== 'laid') spareTop(world);
      },
    },
  ],
  on: {
    'radio:answered'({ id, answer }, world) {
      if (!ASKS.includes(id)) return;
      const s = world.state(Table);
      if (id === 'table.offer' && answer === 'much') s.told = true;
      if (answer === 'take') buys(world, price(world));
    },
  },
  content: [
    ...load,
    JOB_TYPES.entry('table', tableJob),
    ROUND.entry('round-table', (world) => {
      const s = world.state(Table);
      const crates = cratesOf(world);
      return [
        ...(s.at === 'stands' && s.stood ? [{ ...s.stood, wide: 1.1, long: 1.1 }] : []),
        ...(crates === 'laid' || s.moved % 1 !== 0
          ? []
          : ([0, 1] as const).map((which) => {
              const { x, z, turn } = crateAt(which, s.moved);
              const long = turn > 0.5 ? CRATE.high : CRATE.deep;
              return {
                ...fromSite(spotIn(world), x, z),
                heading: spotIn(world).heading,
                wide: CRATE.wide,
                long,
              };
            })),
      ];
    }),
    STANDING.entry('round-table', (world, x, z) => {
      const s = world.state(Table);
      const all: Standing[] = [];
      if (s.at === 'stands' && s.stood && far(s.stood, { x, z }) < 40) {
        const { stood } = s;
        const shapes: Standing['shapes'] = ({ ColliderDesc }) => [
          ColliderDesc.cylinder(HIGH / 2, RIM - 0.04).setTranslation(stood.x, stood.y + HIGH / 2, stood.z),
        ];
        all.push({ key: `round-table ${here(stood)}`, kind: 'prop', shapes });
      }
      const spot = spotIn(world);
      if (cratesOf(world) !== 'laid' && s.moved % 1 === 0 && far(spot, { x, z }) < 40)
        for (const which of [0, 1] as const) {
          const at = crateAt(which, s.moved);
          const post = { ...fromSite(spot, at.x, at.z), heading: spot.heading };
          const [high, long] = at.turn > 0.5 ? [CRATE.deep, CRATE.high] : [CRATE.high, CRATE.deep];
          const shapes = box(world, post, [CRATE.wide / 2, high / 2, long / 2]);
          all.push({ key: `seat ${here(post)}`, kind: 'prop', shapes });
        }
      return all;
    }),
    ERRANDS.entry('table', (world, p) => (p.who === SHE ? supper(world) : undefined)),
    LANDINGS.entry('table', {
      name: 'places.larkspur',
      radius: 1.6,
      load: true,
      ring: true,
      where: down,
      when: (world) => under(world) && flown(world),
    }),
    // What he is at with it, and what she is.
    SIGHTS.entry('table', (world) => {
      const s = world.state(Table);
      const does = { his: s.his.does, hers: s.hers.does };
      const he = does.his !== 'waits' && does.his !== 'returns';
      const she = does.hers !== 'waits' && does.hers !== 'done';
      const you = playerAt(world);
      if (!you?.craft.read.landed || (!he && !she)) return undefined;
      return he ? (lies(world) ?? undefined) : spotIn(world);
    }),
    // It was not her idea, and nobody has told her.
    SILENCES.entry('table-secret', {
      who: SHE,
      when: (world) => under(world) && inSight(world),
      but: 'table.',
    }),

    remark('table.offer', {
      on: 'watch',
      who: 'tilda',
      when: [sells, onNet(TOWN), (world) => !lost(1)(world)],
      once: true,
      ask: { answers: ['take', 'much', 'no'], seconds: 24 },
    }),
    remark('table.offer.next', {
      on: 'watch',
      who: 'tilda',
      when: [sells, onNet(TOWN), lost(1)],
      once: (world) => world.state(Table).lost,
      ask: { answers: ['take', 'no'], seconds: 24 },
    }),
    remark('table.offer.again', {
      on: 'watch',
      who: 'tilda',
      when: [
        sells,
        onNet(TOWN),
        (world) =>
          ['table.offer', 'table.offer.next'].every((id) => unsaid(id)(world) || said(id, REFUSED)(world)),
        said('table.offer'),
      ],
      every: REFUSED,
      params: (world) => ({ less: price(world) === LESS ? 'yes' : 'no' }),
      ask: { answers: ['take', 'no'], seconds: 24 },
    }),
    remark('table.bolt', {
      on: 'radio:answered',
      who: 'tilda',
      when: [answered('table.offer', 'much')],
      ask: { answers: ['take', 'no'], seconds: 24 },
    }),
    remark('table.no', {
      on: 'radio:answered',
      who: 'tilda',
      when: [(_, { id, answer }) => ASKS.includes(id) && answer === 'no'],
    }),
    remark('table.think', {
      on: 'radio:answered',
      who: 'tilda',
      when: [(_, { id, answer }) => ASKS.includes(id) && answer === null],
      every: REFUSED,
    }),
    remark('table.sold', { on: 'jobs:accepted', who: 'tilda', when: [about, inSight] }),
    remark('table.stands', {
      on: 'jobs:offered',
      who: SHE,
      when: [about, () => true],
    }),
    remark('table.short', {
      on: 'rig:short',
      who: HE,
      when: [(world, e) => e.load === world.state(Table).load],
      params: (_, e) => ({ m: Math.max(1, Math.ceil(e.by)) }),
      every: 12,
      urgency: 'now',
    }),
    remark('table.up', {
      on: 'hook:lifted',
      who: HE,
      when: [(world, e) => e.load === world.state(Table).load, near(TOWN, 80)],
      once: perJob,
      after: 1.5,
    }),
    remark('table.dances', {
      on: 'watch',
      who: 'tilda',
      when: [flown, dances, near(TOWN, 1300)],
      once: perJob,
      urgency: 'now',
    }),
    remark('table.creaks', {
      on: 'watch',
      who: HE,
      when: [flown, (world) => world.state(Table).leg && world.state(Table).loose > CREAKS],
      once: perJob,
      urgency: 'now',
    }),
    remark('table.fell', {
      on: 'table:leg',
      who: 'tilda',
      when: [near(TOWN, 1300), flown],
      after: 1.2,
    }),
    remark('table.fell.told', {
      on: 'table:leg',
      who: 'tilda',
      when: [near(TOWN, 1300), flown, (world) => world.state(Table).told],
      after: 1.2,
    }),
    remark('table.fell.bridge', {
      on: 'table:leg',
      who: 'ylva',
      when: [bridge, flown],
      after: 2.2,
    }),
    remark('table.near', {
      on: 'watch',
      who: SHE,
      when: [under, flown, near(HOME, 700)],
      once: perJob,
      ask: { answers: ['nothing', 'table'], seconds: 16 },
    }),
    remark('table.near.so', {
      on: 'radio:answered',
      who: SHE,
      when: [answered('table.near', 'nothing')],
      params: (world) => ({ legs: world.state(Table).leg ? 'four' : 'three' }),
    }),
    remark('table.near.got', { on: 'radio:answered', who: SHE, when: [answered('table.near', 'table')] }),
    remark('table.near.right', { on: 'radio:answered', who: SHE, when: [answered('table.near')] }),
    remark('table.given', { on: 'table:given', who: SHE, when: [legs(4)], hush: true }),
    remark('table.given.three', { on: 'table:given', who: SHE, when: [legs(3)], hush: true }),
    remark('table.laid', { on: 'table:laid', who: SHE, when: [legs(4), watched], after: 1 }),
    remark('table.laid.three', { on: 'table:laid', who: SHE, when: [legs(3), watched], after: 1 }),
    remark('table.paid', {
      on: 'jobs:paid',
      who: SHE,
      when: [(_, e: GameEvents['jobs:paid']) => e.slip.job.about === TABLE, () => true, () => true],
    }),
    remark('table.heard', {
      on: 'watch',
      who: ['tilda', SHE, 'tilda'],
      when: [finished(TABLE), said('table.paid', 240), onNet(TOWN), (world) => world.state(Table).leg],
      once: true,
      urgency: 'chat',
    }),
    remark('table.heard.three', {
      on: 'watch',
      who: ['tilda', SHE, 'tilda'],
      when: [finished(TABLE), said('table.paid', 240), onNet(TOWN), (world) => !world.state(Table).leg],
      once: true,
      urgency: 'chat',
    }),
    remark('table.lost', {
      on: 'table:lost',
      who: 'tilda',
      when: [onNet(TOWN), (_, e) => !e.broken],
      after: 3,
    }),
    remark('table.broken', { on: 'table:lost', who: HE, when: [(_, e) => e.broken], after: 4 }),
    remark('table.dropped', {
      on: 'jobs:failed',
      who: HE,
      when: [about, (_, e) => e.why === 'dropped', (world) => world.state(Table).owner === 'you', inSight],
    }),
  ],
});
