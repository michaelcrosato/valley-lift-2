import { defineSim, headingToQuat, type GameEvents, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/casper/api.ts';
import '#features/clock/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { Ground, STANDING, type Standing } from '#features/ground/api.ts';
import '#features/hook/api.ts';
import { finished, JOB_TYPES, perJob, waited, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { ERRANDS, ROUND } from '#features/people/api.ts';
import { LANDINGS, playerAt, PLACES, standAt } from '#features/places/api.ts';
import { HOVERS, poleOf, STRETCH } from '#features/rig/api.ts';
import '#features/stock/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { LIGHT, looksFrom, Oil, OIL, rackAt, TOWN } from './api.ts';
import { hang, postOf, tidy } from './camp.ts';
import { finish, HERS, work } from './crew.ts';
import { oilJob, RING } from './job.ts';
import { net, netOf } from './net.ts';
import { drumAt, roll, shelve } from './roll.ts';
import { CLOTH, rackWall, ROUND as RIM, SQUARE, squareAt } from './town.ts';
import { far, toward } from './way.ts';

const on = workingOn(LIGHT);
const hooking = workingOn(LIGHT, 'hook');
const flying = workingOn(LIGHT, 'fly');
const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === LIGHT;

/** Where they wait for it, well away from the rotor, in the axes of the town. */
const WATCH: Readonly<Record<string, { readonly x: number; readonly z: number }>> = {
  oleg: { x: 14.8, z: 22.6 },
  yara: { x: 14.6, z: 33.4 },
  casper: { x: -2.9, z: 36.2 },
  hedda: { x: -7.6, z: 26.7 },
};
/** Metres from there at which they come out for it, and from where somebody parked can watch. */
const HEARS = 900;
const WATCHES = 60;

/** What she calls out for, while the helicopter is over her. Said now or not at all. */
const WISHES = [
  ['lower', 3],
  ['higher', 2],
  ['still', 2],
  ['ahead', 2],
  ['back', 2],
  ['left', 2],
  ['right', 2],
] as const;
/** Seconds over her head after which there is an easier way. */
const TRIES = 100;
type SetDown = GameEvents['oil:set'];

const hers = (world: World, e: { readonly load: number }): boolean => e.load === world.state(Oil).net;
const aloft = (world: World): boolean => playerCraft(world)?.craft.read.landed === false;
const off = (world: World): boolean => playerCraft(world)?.craft.engine === 'off';
const paid = (_: World, e: GameEvents['jobs:paid']): boolean => e.slip.job.about === LIGHT;
/** Not every drum is where it belongs yet. */
const rolling = (world: World): boolean => {
  const { unload: u, rolls } = world.state(Oil);
  return rolls.length > 0 || (u !== null && !u.over && (!u.open || u.left.length > 0));
};
const spot =
  (from: number, to: number) =>
  (_: World, e: SetDown): boolean =>
    e.off > from && e.off <= to;

const nearTown = (world: World, metres: number): boolean => {
  const you = playerAt(world);
  return you !== undefined && far(you, squareAt(world)) < metres;
};

/**
 * Lamp oil for the streets of Sorrel: four drums in a net, which Dagny hangs into the hook from below, and which come down
 * between the houses, on a tablecloth. Then they are rolled away.
 */
export default defineSim({
  id: 'oil',
  requires: [
    ...['casper', 'clock', 'dagny', 'factions', 'flight', 'ground', 'haul', 'hook', 'jobs', 'landmarks'],
    ...['larkspur', 'net', 'outfit', 'people', 'physics', 'places', 'player', 'rig', 'sorrel', 'stock'],
    ...['talk', 'wire'],
  ],
  states: [Oil],
  systems: [
    {
      id: 'oil.work',
      phase: 'decide',
      every: 0.1,
      run(world) {
        hang(world, hooking(world));
        work(world);
      },
    },
    { id: 'oil.roll', phase: 'react', after: ['people.walk'], run: roll },
    {
      id: 'oil.tidy',
      phase: 'story',
      every: 2,
      run(world) {
        tidy(world, on(world));
        shelve(world, !nearTown(world, HEARS));
      },
    },
  ],
  on: {
    'clock:passed'(_, world) {
      finish(world);
      tidy(world, on(world), true);
      shelve(world, true);
    },
    'player:ready'(_, world) {
      tidy(world, on(world));
    },
  },
  content: [
    ...net,
    JOB_TYPES.entry('oil', oilJob),
    LANDINGS.entry('oil-hook', {
      name: 'oil.net',
      radius: STRETCH,
      hover: HOVERS,
      ring: true,
      where(world) {
        const n = netOf(world);
        return n ? postOf(world, n) : { x: 0, z: 0, heading: 0 };
      },
      when: (world) => hooking(world) && poleOf(world, OIL) !== undefined,
    }),
    LANDINGS.entry('oil-square', {
      name: 'oil.square',
      by: TOWN,
      at: SQUARE,
      radius: RING,
      load: true,
      ring: true,
      mark: CLOTH,
      when: flying,
    }),
    ROUND.entry('oil', (world) => (world.state(Oil).built ? [rackWall(world)] : [])),
    STANDING.entry('oil', (world, x, z) => {
      const s = world.state(Oil);
      const at = rackAt(world);
      if (!s.built || far(at, { x, z }) > 40) return [];
      const y = world.use(Ground).height(at.x, at.z);
      const shapes: Standing['shapes'] = ({ ColliderDesc }) => {
        const { x: cx, z: cz } = fromSite(at, 0, -0.1);
        return [
          ColliderDesc.cuboid(0.45, 0.15 + RIM, 1.4)
            .setTranslation(cx, y + 0.15 + RIM, cz)
            .setRotation(headingToQuat(at.heading)),
        ];
      };
      return [{ key: 'oil-rack', kind: 'prop', shapes }];
    }),
    // For whoever has landed on the pad: the camera walks over to where it can see all of that, and stays there.
    SIGHTS.entry('oil', (world) => {
      const { unload: u, rolls, crew } = world.state(Oil);
      const n = netOf(world);
      // In the end Hedda comes for her tablecloth.
      const at = crew[HERS] ? squareAt(world) : n && u && !u.over ? n.body.p : undefined;
      if (!at || !nearTown(world, WATCHES)) return undefined;
      // What rolls, from where it stood until it is in its place, and then the next.
      const r = rolls.find((q) => q.lies > 0);
      const { x, z } = r ? drumAt(world, r).p : at;
      return { x, z, from: looksFrom(world), up: -0.4, rare: true };
    }),
    // Everybody has come out for it, and nobody stands under it. Afterwards they want to see how it gets to the wall.
    ERRANDS.entry('oil', (world, p) => {
      const spot = WATCH[p.who];
      if (!spot || !(flying(world) || rolling(world)) || !nearTown(world, HEARS)) return undefined;
      const { x, z } = standAt(world.define(PLACES, TOWN), { ...spot, turn: 0 });
      return { x, z, heading: toward({ x, z }, squareAt(world)), stays: true };
    }),

    remark('oil.call', {
      on: 'jobs:offered',
      who: ['casper', 'dagny', 'casper', 'dagny'],
      when: [about, (world) => !finished(LIGHT)(world)],
      once: true,
    }),
    remark('oil.call.again', {
      on: 'jobs:offered',
      who: 'casper',
      ways: 2,
      when: [about, finished(LIGHT)],
    }),
    remark('oil.take', { on: 'jobs:accepted', who: ['dagny', 'dagny'], when: [about], once: true }),
    remark('oil.take.again', { on: 'jobs:accepted', who: 'dagny', ways: 2, when: [about, () => true] }),
    remark('oil.nag', { on: 'watch', who: 'dagny', when: [waited('hook', 40), hooking, off], once: perJob }),
    remark('oil.up', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [mine, hooking],
      once: perJob,
      urgency: 'chat',
    }),
    ...WISHES.map(([what, ways]) =>
      remark(`oil.${what}`, {
        on: 'rig:wants',
        who: 'dagny',
        ways,
        when: [hers, (_, e) => e.what === what],
        urgency: 'chat',
      }),
    ),
    remark('oil.kneel', {
      on: 'watch',
      who: 'dagny',
      when: [waited('hook', TRIES), hooking, aloft, said('oil.lower', TRIES)],
      once: perJob,
    }),
    // Whoever was that quick need not hear any more how it is done.
    remark('oil.hooked', { on: 'rig:on', who: 'dagny', ways: 3, when: [hers], urgency: 'now', hush: true }),
    remark('oil.lifted', { on: 'hook:lifted', who: 'dagny', when: [hers, flying], once: true, after: 1.5 }),
    remark('oil.near', {
      on: 'landmark:in',
      who: 'tilda',
      when: [(_, e) => e.id === TOWN, flying, () => true, () => true],
      once: true,
    }),
    remark('oil.near.again', {
      on: 'landmark:in',
      who: 'tilda',
      ways: 2,
      when: [(_, e) => e.id === TOWN, flying, said('oil.near'), () => true, () => true],
      once: perJob,
    }),
    remark('oil.set', { on: 'oil:set', who: 'tilda', when: [spot(-1, RING)], once: true, after: 1 }),
    remark('oil.set.again', {
      on: 'oil:set',
      who: 'tilda',
      when: [spot(-1, RING), said('oil.set')],
      after: 1,
    }),
    remark('oil.set.off', { on: 'oil:set', who: 'tilda', ways: 2, when: [spot(RING, 6)], after: 1 }),
    remark('oil.set.far', { on: 'oil:set', who: 'tilda', when: [spot(6, Infinity)], after: 1 }),
    remark('oil.set.leaks', { on: 'oil:set', who: 'casper', when: [(_, e) => e.drums < 4], after: 7 }),
    remark('oil.rolls', {
      on: 'oil:open',
      who: 'tilda',
      when: [(world) => nearTown(world, 60)],
      once: true,
      after: 9,
      urgency: 'chat',
    }),
    remark('oil.thanks', { on: 'jobs:paid', who: 'casper', when: [paid], once: true, after: 2 }),
    remark('oil.lost', {
      on: 'jobs:failed',
      who: 'dagny',
      when: [about, (_, e) => e.why === 'lost'],
    }),
  ],
});
