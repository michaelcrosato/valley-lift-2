import { defineSim, type World } from '#kernel/index.ts';
import { hourOf } from '#features/clock/api.ts';
import '#features/flight/api.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { idle, Jobs, nothingOn } from '#features/jobs/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import '#features/physics/api.ts';
import { findPerson } from '#features/people/api.ts';
import { playerAt } from '#features/places/api.ts';
import '#features/radio/api.ts';
import '#features/showers/api.ts';
import { remark, said, unsaid } from '#features/talk/api.ts';
import { Dog, STEP } from './api.ts';
import { answer, appear, later, live } from './mind.ts';

/** You are at the camp, and have worked for a while. A dog takes its time over strangers. */
const time = (world: World): boolean => {
  const you = playerAt(world);
  const h = hourOf(world);
  return (
    you?.place === HOME &&
    you.craft.read.landed &&
    you.craft.read.landedFor > 6 &&
    you.craft.read.rotor < 0.06 &&
    h > 7 &&
    h < 17 &&
    idle(world) &&
    onNet('sorrel')(world) &&
    world.state(Jobs).done.length >= 2
  );
};
const lives = (world: World): boolean => world.state(Dog).stage === 'home';
const home = (world: World): boolean => playerAt(world)?.place === HOME;
/** Next to Dagny, or near enough for her to be hit by what flies. */
const besideHer = (world: World): boolean => {
  const d = world.state(Dog);
  const p = findPerson(world, 'dagny');
  return p !== undefined && Math.hypot(p.x - d.x, p.z - d.z) < 4.5;
};

/** A dog that nobody has asked for. It comes nearer the quieter you are, and one day it stays. */
export default defineSim({
  id: 'dog',
  requires: ['flight', 'places', 'people', 'talk', 'clock', 'jobs', 'net', 'showers', 'larkspur'],
  states: [Dog],
  content: [
    SIGHTS.entry('dog', (world) => {
      const d = world.state(Dog);
      // Until it lives here every step it takes is worth seeing. Later on it is part of the furniture.
      if (d.stage === 'hidden' || d.goal === 'lair') return undefined;
      if (d.stage === 'shy') return { x: d.x, z: d.z, ...(d.goal === 'door' && { rare: true as const }) };
      return d.goal === 'greets' ? { x: d.x, z: d.z } : { x: d.x, z: d.z, idle: true };
    }),
    remark('dog.seen', { on: 'dog:seen', who: 'dagny', once: true, after: 2.5, urgency: 'next' }),
    remark('dog.nearer', { on: 'dog:nearer', who: 'dagny', once: true, after: 2, urgency: 'next' }),
    remark('dog.fled', {
      ...{ on: 'dog:fled', who: 'dagny', ways: 3 },
      ...{ when: [said('dog.seen')], after: 2.2, urgency: 'chat', every: 240 },
    }),
    remark('dog.stays', {
      ...{ on: 'dog:stays', who: ['dagny', 'tilda', 'dagny'] },
      ...{ once: true, after: 1.5, urgency: 'next' },
    }),
    remark('dog.greets', {
      ...{ on: 'dog:greets', who: 'dagny', ways: 4 },
      ...{ when: [said('dog.stays', 60)], after: 1.5, urgency: 'chat', every: 1300 },
    }),
    remark('dog.shakes', {
      ...{ on: 'dog:shakes', who: 'dagny', ways: 2 },
      ...{ when: [lives, besideHer, home], after: 1.8, urgency: 'chat', every: 2600 },
    }),
    remark('dog.asks', {
      ...{ on: 'watch', who: ['tilda', 'dagny', 'tilda'] },
      ...{
        when: [lives, said('dog.stays', 700), home, nothingOn, unsaid('dog.asks')],
        once: true,
        urgency: 'chat',
      },
    }),
  ],
  systems: [
    {
      id: 'dog.live',
      phase: 'story',
      every: STEP,
      run(world) {
        if (world.state(Dog).stage === 'hidden' && time(world)) appear(world);
        live(world);
      },
    },
  ],
  on: {
    'clock:passed': ({ hours }, world) => {
      later(world, hours);
    },
    // Tilda says "over" at the end of everything, and that is its name.
    'radio:say': ({ who, line }, world) => {
      const d = world.state(Dog);
      if (d.stage !== 'home' || who !== 'tilda') return;
      if (line === 'dog.stays.2') answer(world, 4, 3.6);
      else if (line === 'dog.asks.3') answer(world, 2, 2.4);
    },
  },
});
