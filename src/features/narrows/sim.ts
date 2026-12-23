import { defineSim, vec3, type GameEvents, type World } from '#kernel/index.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { workedBefore } from '#features/jobs/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { onNet } from '#features/net/api.ts';
import { findPerson, PEOPLE, wave } from '#features/people/api.ts';
import { Body, Physics } from '#features/physics/api.ts';
import { playerAt } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { windAt } from '#features/weather/api.ts';
import { BRIDGE, inBridge, PIECES, POST } from './bridge.ts';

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
  requires: ['physics', 'flight', 'weather', 'landmarks', 'talk', 'jobs', 'net', 'people', 'factions'],
  systems: [{ id: 'narrows.dress', phase: 'story', every: 2, run: dress }],
  on: {
    // She waves to people she likes.
    'landmark:in'({ id }, world) {
      if (id === 'six-arch' && standing(world, 'front') > 0) wave(world, 'ylva', 9);
    },
  },
  content: [
    PEOPLE.entry('ylva', {
      name: 'narrows.ylva.name',
      figure: 'ylva',
      size: 0.96,
      mass: 58,
      manner: 'folded',
      lives: POST,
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
      when: [at('gorge'), workedBefore],
      once: true,
      urgency: 'chat',
    }),
    // Her mother lives in Sorrel. Now that it has a radio, the whole valley can listen in.
    remark('narrows.mother', {
      on: 'landmark:in',
      who: ['ylva', 'tilda'],
      when: [at('six-arch'), onNet('sorrel')],
      once: true,
    }),
    remark('narrows.hat', {
      on: 'landmark:in',
      who: 'ylva',
      when: [at('gorge'), said('narrows.mother', HAT + 30)],
      once: true,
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
      ways: 3,
      when: [at('gorge'), said('narrows.sign'), onNet('sorrel')],
      every: 100,
      urgency: 'chat',
    }),
  ],
  setup(world) {
    const physics = world.use(Physics);
    physics.addSolid(
      'building',
      PIECES.map(({ y, z, size: [w, h, d] }) => {
        const spot = inBridge(0, z);
        const a = -BRIDGE.heading / 2;
        return physics.rapier.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
          .setTranslation(spot.x, y, spot.z)
          .setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) });
      }),
    );
  },
});
