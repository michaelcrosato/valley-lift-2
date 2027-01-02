import { defineSim, headingToQuat, vec3, type GameEvents, type World } from '#kernel/index.ts';
import { between, isDark, strikes } from '#features/clock/api.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { foggy } from '#features/fog/api.ts';
import { FLOORS } from '#features/ground/api.ts';
import { Jobs, workedBefore } from '#features/jobs/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { onNet } from '#features/net/api.ts';
import { findPerson, PEOPLE, ROUND, wave } from '#features/people/api.ts';
import { Body, Physics } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { rainAt, rainy } from '#features/showers/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { windAt } from '#features/weather/api.ts';
import { Guard } from './api.ts';
import { BRIDGE, EDGES, FLOOR, inBridge, PIECES, POST, THINGS, type Piece } from './bridge.ts';
import { watch } from './guard.ts';

const at =
  (id: string) =>
  (_: World, e: GameEvents['landmark:in' | 'landmark:out']): boolean =>
    e.id === id;
const air = vec3();
/** Going back toward the camp, into the wind. */
const homeward = (world: World): boolean => {
  const you = playerCraft(world);
  if (!you) return false;
  const { p, v } = world.need(you.entity, Body);
  const speed = Math.hypot(v.x, v.z);
  if (p.x > BRIDGE.x || v.x > 0 || speed < 8) return false;
  windAt(air, world, p);
  return (air.x * v.x + air.z * v.z) / speed < -4;
};
/** It rains on the bridge. */
const wet = (world: World): boolean => rainAt(world, BRIDGE.x, BRIDGE.z) > 0.3;
/** On the way to Sorrel. */
const bound = (world: World): boolean => world.state(Jobs).active?.to === 'sorrel';
/** Anybody can see who that is. Between day and night it takes both of these. */
const light = (world: World): boolean => between(6.2, 17.9)(world);
/** You have been this way before, and they have a radio in Sorrel to gossip with. */
const known = (world: World): boolean => said('narrows.sign')(world) && onNet('sorrel')(world);
/** Something big and dark has gone past her before. */
const goose = (world: World): boolean => said('narrows.goose')(world) || said('narrows.goose.under')(world);
/** Seconds for which she has said enough to whoever comes by. There and back is mostly within that. */
const GREETS = 420;
/** Seconds from when her mother says it to when the hat is on. */
const HAT = 75;

/** She does as she is told, once you are not looking. */
const dress = (world: World): void => {
  const ylva = findPerson(world, 'ylva');
  if (ylva?.figure !== 'ylva' || !said('narrows.mother', HAT)(world)) return;
  const you = playerAt(world);
  if (!you || Math.hypot(you.x - ylva.x, you.z - ylva.z) > 150) ylva.figure = 'ylva-hat';
};

/** The gorge, the bridge across it, and the rebels who hold what is left of that. */
export default defineSim({
  id: 'narrows',
  requires: [
    ...['physics', 'flight', 'weather', 'landmarks', 'talk', 'jobs', 'net', 'people', 'factions'],
    ...['clock', 'lights', 'ground'],
  ],
  states: [Guard],
  systems: [
    { id: 'narrows.dress', phase: 'story', every: 2, run: dress },
    { id: 'narrows.guard', phase: 'react', every: 0.25, run: watch },
  ],
  on: {
    // She waves to people she likes.
    'landmark:in'({ id }, world) {
      if (id === 'six-arch' && standing(world, 'front') > 0 && !isDark(world)) wave(world, 'ylva', 9);
    },
  },
  content: [
    FLOORS.entry('six-arch', FLOOR),
    ROUND.entry('six-arch', (_, from) =>
      Math.hypot(from.x - BRIDGE.x, from.z - BRIDGE.z) < 130 ? EDGES : [],
    ),
    PEOPLE.entry('ylva', {
      name: 'narrows.ylva.name',
      figure: 'ylva',
      size: 0.96,
      mass: 58,
      manner: 'folded',
      lives: POST,
      rain: { coat: 'ylva-coat', stays: true },
      voice: 222,
    }),
    LANDMARKS.entry('six-arch', {
      name: 'narrows.bridge',
      x: BRIDGE.x,
      z: BRIDGE.z,
      radius: 230,
      below: BRIDGE.deck + 90,
    }),
    // Far enough before the bridge that you can still answer a question.
    LANDMARKS.entry('gorge', { x: -560, z: 440, radius: 260 }),
    SPEAKERS.entry('ylva', {
      name: 'narrows.ylva.name',
      role: 'narrows.ylva.role',
      faction: 'front',
      pitch: 1.14,
      pace: 1.12,
    }),
    remark('narrows.sign', {
      on: 'landmark:in',
      who: 'dagny',
      when: [at('gorge'), workedBefore, light],
      once: true,
      urgency: 'chat',
    }),
    // Her mother lives in Sorrel. Now that it has a radio, the whole valley can listen in.
    remark('narrows.mother', {
      on: 'landmark:in',
      who: ['ylva', 'tilda'],
      when: [at('six-arch'), onNet('sorrel'), light],
      once: true,
    }),
    remark('narrows.hat', {
      on: 'landmark:in',
      who: 'ylva',
      when: [at('gorge'), said('narrows.mother', HAT + 30), light],
      once: true,
    }),
    // The gorge fills up to about the road, and she stands on that.
    remark('narrows.hello.fog', {
      on: 'landmark:in',
      who: 'ylva',
      ways: 4,
      when: [at('gorge'), said('narrows.sign'), onNet('sorrel'), light, foggy],
      every: GREETS,
      urgency: 'chat',
    }),
    remark('narrows.hello.rain', {
      on: 'landmark:in',
      who: 'ylva',
      ways: 4,
      when: [at('gorge'), said('narrows.sign'), onNet('sorrel'), light, wet],
      every: GREETS,
      urgency: 'chat',
    }),
    remark('narrows.hello.hood', {
      on: 'landmark:in',
      who: 'ylva',
      when: [at('gorge'), said('narrows.hat'), onNet('sorrel'), light, wet],
      once: true,
      urgency: 'chat',
    }),
    // She sees further than you do.
    remark('narrows.hello.shower', {
      on: 'landmark:in',
      who: 'ylva',
      when: [at('gorge'), said('narrows.sign'), onNet('sorrel'), light, bound, rainy('sorrel', 0.4)],
      every: 900,
      urgency: 'chat',
    }),
    // On the way out it pushed, and nobody thanks a tailwind.
    remark('narrows.wind', {
      on: 'landmark:out',
      who: 'dagny',
      when: [at('six-arch'), homeward],
      once: true,
      urgency: 'chat',
    }),
    remark('narrows.hello', {
      on: 'landmark:in',
      who: 'ylva',
      ways: 9,
      when: [at('gorge'), said('narrows.sign'), onNet('sorrel'), light],
      every: GREETS,
      urgency: 'chat',
    }),
    // Everybody hears everybody. The first time, somebody has to ask what this is supposed to be.
    remark('narrows.goodnight', {
      on: 'clock:struck',
      who: ['tilda', 'ylva', 'tilda'],
      when: [strikes(20), onNet('sorrel'), said('narrows.mother')],
      once: true,
      urgency: 'chat',
    }),
    // In the dark she knows you by your lights, and without them she does not know you at all.
    remark('narrows.night', {
      on: 'narrows:seen',
      who: 'ylva',
      ways: 3,
      when: [(_, e) => e.dark, known],
      every: GREETS,
      urgency: 'chat',
    }),
    remark('narrows.goose', {
      on: 'narrows:slipped',
      who: 'ylva',
      when: [known],
      once: true,
      after: 1.6,
    }),
    remark('narrows.goose.under', {
      on: 'narrows:slipped',
      who: 'ylva',
      when: [known, (_, e) => e.under],
      once: true,
      after: 1.6,
    }),
    remark('narrows.goose.again', {
      on: 'narrows:slipped',
      who: 'ylva',
      ways: 6,
      when: [goose],
      every: 100,
      after: 1.6,
    }),
    // The light goes on too early.
    remark('narrows.goose.lit', {
      on: 'narrows:seen',
      who: 'ylva',
      when: [(_, e) => e.dark, known, goose, (world) => world.state(Guard).passing?.past === true],
      every: 100,
      after: 0.6,
    }),
  ],
  setup(world) {
    const physics = world.use(Physics);
    const solid = ({ x = 0, y, z, turn = 0, size: [w, h, d] }: Piece) => {
      const spot = inBridge(x, z);
      return physics.rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(spot.x, y, spot.z)
        .setRotation(headingToQuat(BRIDGE.heading + (turn * Math.PI) / 180))
        .setFriction(0.8);
    };
    physics.addSolid('building', PIECES.map(solid));
    physics.addSolid('prop', THINGS.map(solid));
  },
});
