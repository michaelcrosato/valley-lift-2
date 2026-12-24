import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { depot, removeCrates } from '#features/cargo/api.ts';
import { CALLERS } from '#features/earshot/api.ts';
import { remember } from '#features/factions/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { finished, idle, Jobs, perJob, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { joinNet, onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { beside, findPerson, PEOPLE } from '#features/people/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import '#features/player/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { answered, remark, said, unsaid } from '#features/talk/api.ts';

/** The first job of the game. */
const RADIO = 'emil.radio';
const HAIL = 'emil.hail';

const isRadio = (_: World, e: GameEvents['jobs:offered']): boolean => e.job.about === RADIO;
const at =
  (id: string) =>
  (_: World, e: GameEvents['landmark:in']): boolean =>
    e.id === id;
const isEmil = (_: World, e: { readonly who: string }): boolean => e.who === 'emil';
const whole = (world: World): boolean => (findPerson(world, 'emil')?.holds?.condition ?? 1) >= 0.8;

/** Emil and the town put the mast up on the tower. It takes longer if there is something to mend first. */
const raise = (world: World): void => {
  if (onNet('sorrel')(world)) return;
  const done = world.state(Jobs).done.find((d) => d.about === RADIO);
  const you = playerAt(world);
  if (!done || !you) return;
  const since = world.time - done.time;
  const town = world.define(PLACES, 'sorrel');
  // Best heard when you are on your way home and have nothing else to do.
  const away = Math.hypot(town.x - you.x, town.z - you.z) > 420;
  if (since < (away ? 14 : 120) + (whole(world) ? 0 : 40)) return;
  // The radio stands on his bench now, and the mast on the tower.
  const emil = findPerson(world, 'emil');
  if (emil) emil.holds = null;
  const parts = depot(world, 'sorrel').filter((c) => c.kind === 'mast' || c.kind === 'batteries');
  removeCrates(
    world,
    parts.map((c) => c.id),
  );
  joinNet(world, 'sorrel');
};

/** Emil Wick mends clocks. He walked four days to ask for a radio, and he has never flown before. */
export default defineSim({
  id: 'emil',
  requires: ['haul', 'net', 'talk', 'dagny', 'larkspur', 'sorrel', 'narrows'],
  systems: [{ id: 'emil.raise', phase: 'story', every: 1, run: raise }],
  on: {
    // What you tell the people on the bridge is remembered. Half of the truth only once the whole of it comes out.
    'radio:answered'({ id, answer }, world) {
      if (id !== HAIL) return;
      if (answer === 'truth') remember(world, 'front', 'emil.deed.truth', 0.04);
      if (answer === null) remember(world, 'front', 'emil.deed.silence', -0.03);
    },
    'net:joined'({ place }, world) {
      if (place === 'sorrel' && said('emil.answer.half')(world))
        remember(world, 'front', 'emil.deed.half', -0.02);
    },
  },
  content: [
    SPEAKERS.entry('emil', { name: 'emil.name', role: 'emil.role', pitch: 0.92, pace: 1.1 }),
    PEOPLE.entry('emil', {
      name: 'emil.name',
      figure: 'emil',
      size: 0.97,
      mass: 71,
      lives: { place: HOME, home: 'guest', dry: 'awning' },
      holds: { kind: 'radio', mass: 19, fragile: 0.8 },
      rain: { umbrella: true },
    }),
    // Whoever mends a tower clock may ring the bell. The tower stands behind the pad, and its bell hangs over the roofs.
    CALLERS.entry('emil', {
      place: 'sorrel',
      who: 'emil',
      spot: 'tower-in',
      strikes: 'bell',
      from: { x: 4.5, y: 15, z: 47 },
      when: finished('sorrel.pump'),
    }),
    HAULS.entry(RADIO, {
      client: 'sorrel',
      asks: 'emil.name',
      to: 'sorrel',
      crates: [
        { kind: 'batteries', mass: 420, fragile: 0.15 },
        { kind: 'mast', mass: 130, fragile: 0 },
      ],
      riders: [
        {
          who: 'emil',
          lives: { place: 'sorrel', home: 'shop', meet: 'pad-left' },
          note: 'emil.radio.rider',
        },
      ],
      via: ['gorge', 'six-arch'],
      pay: 380,
      bonus: 60,
      risk: 'emil.radio.risk',
      fee: 'emil.radio.fee',
      extras: [{ text: 'emil.radio.buttons', amount: -14 }],
      early: true,
      once: true,
    }),

    remark('emil.intro', {
      on: 'player:ready',
      who: ['dagny', 'dagny'],
      when: [(_, e) => !e.again],
      after: 2,
    }),
    remark('emil.offer', { on: 'jobs:offered', who: 'dagny', when: [isRadio], once: true }),
    remark('emil.offer.again', { on: 'jobs:offered', who: 'dagny', when: [isRadio] }),
    remark('emil.take', { on: 'jobs:accepted', who: 'dagny', when: [isRadio], once: true }),
    remark('emil.loaded', {
      on: 'jobs:stage',
      who: 'dagny',
      when: [(_, e) => e.job.about === RADIO, (_, e) => e.before === 'load', (_, e) => e.stage === 'fly'],
      params: (world) => ({ kg: playerCraft(world)?.craft.load ?? 0 }),
    }),
    remark('emil.up', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [workingOn(RADIO, 'fly'), beside('emil')],
      once: perJob,
      after: 1.6,
    }),
    // This cannot wait.
    remark('emil.fear', {
      on: 'flight:liftoff',
      who: 'emil',
      when: [workingOn(RADIO, 'fly'), beside('emil')],
      once: true,
      after: 0.6,
    }),

    remark('emil.crash', {
      on: 'flight:crash',
      who: ['dagny', 'emil'],
      when: [mine, beside('emil')],
      once: true,
      hush: true,
      after: 0.9,
      urgency: 'now',
    }),

    remark(HAIL, {
      on: 'landmark:in',
      who: 'ylva',
      when: [at('gorge'), workingOn(RADIO, 'fly'), beside('emil')],
      once: true,
      ask: { answers: ['truth', 'half'], seconds: 15 },
    }),
    remark('emil.answer.truth', {
      on: 'radio:answered',
      who: ['ylva', 'emil'],
      when: [answered(HAIL, 'truth')],
    }),
    remark('emil.answer.half', {
      on: 'radio:answered',
      who: ['ylva', 'emil'],
      when: [answered(HAIL, 'half')],
    }),
    remark('emil.answer.silence', {
      on: 'radio:answered',
      who: ['ylva', 'emil'],
      when: [answered(HAIL)],
    }),
    remark('emil.bridge', {
      on: 'landmark:out',
      who: 'emil',
      when: [(_, e) => e.id === 'six-arch', beside('emil')],
      once: true,
      urgency: 'chat',
    }),
    remark('emil.near', {
      on: 'landmark:in',
      who: ['emil', 'dagny'],
      when: [at('sorrel'), workingOn(RADIO, 'fly'), beside('emil')],
      once: true,
    }),
    remark('emil.down', {
      on: 'flight:touchdown',
      who: 'emil',
      when: [mine, workingOn(RADIO), beside('emil'), (world) => playerAt(world)?.place === 'sorrel'],
      once: true,
    }),
    remark('emil.out', {
      on: 'people:left',
      who: 'emil',
      when: [isEmil, (_, e) => e.place === 'sorrel'],
      once: true,
    }),
    remark('emil.out.broken', {
      on: 'people:left',
      who: 'emil',
      when: [isEmil, (_, e) => e.place === 'sorrel', (world) => !whole(world)],
      once: true,
    }),
    remark('emil.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.job.about === RADIO, unsaid('emil.net')],
      once: true,
      after: 1,
      params: (_, e) => ({ total: e.slip.total }),
    }),

    remark('emil.net', {
      on: 'net:joined',
      who: ['tilda', 'dagny', 'tilda', 'emil', 'dagny'],
      when: [(_, e) => e.place === 'sorrel'],
      once: true,
    }),
    remark('emil.torches', {
      on: 'landmark:in',
      who: 'ylva',
      when: [at('gorge'), onNet('sorrel'), said('narrows.mother'), said('emil.answer.half')],
      once: true,
    }),
    remark('emil.home', {
      on: 'flight:touchdown',
      who: 'dagny',
      when: [
        mine,
        onNet('sorrel'),
        said('emil.net'),
        finished(RADIO),
        idle,
        (world) => playerAt(world)?.place === HOME,
      ],
      once: true,
      after: 1.2,
    }),
  ],
});
