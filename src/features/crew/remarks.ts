import type { GameEvents, World } from '#kernel/index.ts';
import { between, dayOf, isDark } from '#features/clock/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { finished, Jobs } from '#features/jobs/api.ts';
import { toBridge } from '#features/narrows/api.ts';
import { onNet } from '#features/net/api.ts';
import { hers, lighted } from '#features/lamps/api.ts';
import { LIGHT } from '#features/oil/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { findPerson, livesAt } from '#features/people/api.ts';
import { aimOf, playerAt } from '#features/places/api.ts';
import { Radio } from '#features/radio/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { remark, said, Talk, unsaid } from '#features/talk/api.ts';
import { alongIn, Crew, HE, restless } from './api.ts';
import { near } from './keep.ts';

const TOWN = 'sorrel';
/** The two ways he asks for the job. */
export const OFFERS = ['crew.offer', 'crew.offer.again'] as const;
/** Days before he asks again. */
const AGAIN = 2;
/** Seconds of a quiet flight before he begins to talk, and between two things he tells you then. */
const CRUISES = 25;
const PAUSE = 260;
/** As far as his sister can see who somebody is, metres. */
const KNOWS = 190;

const you = playerCraft;
/** He sits in the door of the helicopter you fly. */
const along = (world: World): boolean => alongIn(world, you(world)?.entity) !== undefined;
/** With his boots outside, where everybody can see them. */
const out = (world: World): boolean => (alongIn(world, you(world)?.entity)?.aboard?.watch?.at ?? 0) > 0.9;
const at =
  (place: string) =>
  (world: World): boolean =>
    playerAt(world)?.place === place;
const light = between(6.2, 17.9);
/** He is not at home, from where he would call on the radio: he sits in your door, or by Dagny's fire. */
const away = (world: World): boolean =>
  world.state(Crew).hired && (!livesAt(HE, TOWN)(world) || findPerson(world, HE)?.aboard !== null);
const forLight = (_: World, e: { readonly job: { readonly about: string } }): boolean =>
  e.job.about === LIGHT;

/** You stand in Sorrel by day with nothing to do, and he has his hands in his pockets. */
const asks = (world: World): boolean => {
  const c = you(world)?.craft;
  const { active, offer, slip } = world.state(Jobs);
  return (
    !world.state(Crew).hired &&
    c?.wrecked === false &&
    c.read.landedFor > 7 &&
    at(TOWN)(world) &&
    !active &&
    !offer &&
    !slip &&
    world.state(Radio).question === null &&
    restless(world) &&
    near(world, 45)
  );
};
/** You have said no, or nothing, and since then he has thought about it. */
const thoughtItOver = (world: World): boolean => {
  const { asked } = world.state(Crew);
  return asked !== null && dayOf(world) - asked >= AGAIN;
};

type Answer = GameEvents['radio:answered'];
const told =
  (answer: string | null) =>
  (_: World, e: Answer): boolean =>
    OFFERS.some((id) => id === e.id) && e.answer === answer;

const hired = (world: World): boolean => world.state(Crew).hired;
const isHe = (world: World, e: GameEvents['people:boarded']): boolean => hired(world) && e.who === HE;

type Down = GameEvents['flight:touchdown'];
/** A landing, and no hop. */
const lands = (_: World, e: Down): boolean => e.aloft > 15;
/** Right on the mark, and as soft as it gets. */
const middle = (world: World, e: Down): boolean => {
  const { goal, far } = aimOf(world, e.craft);
  return goal !== undefined && far < 0.9 && e.grade === 'soft';
};
const hard = (_: World, e: Down): boolean => e.grade === 'hard';

/** His sister has him in front of her field glasses. */
const seenByHer = (world: World): boolean => {
  const c = playerAt(world);
  if (!c || c.craft.read.landed) return false;
  const { x, z } = toBridge(c.x, c.z);
  return Math.hypot(x, z) < KNOWS;
};

/** What he talks about on the way, when nothing is about to happen. */
const CHATS = ['cat', 'reports', 'shadow', 'boot', 'dark', 'pigeons'] as const;
type Chat = (typeof CHATS)[number];
const cruises = (world: World): boolean => {
  const read = you(world)?.craft.read;
  return read !== undefined && read.airborneFor > CRUISES && read.height > 18 && along(world);
};
const quiet = (world: World): boolean => {
  const { told: ago } = world.state(Talk);
  return CHATS.every((id) => world.time - (ago[`crew.chat.${id}`]?.at ?? -PAUSE) >= PAUSE);
};
const wet = (world: World): boolean => {
  const c = playerAt(world);
  return c !== undefined && rainAt(world, c.x, c.z) > 0.25;
};
const low = (world: World): boolean => (you(world)?.craft.read.height ?? Infinity) < 60;
const chat = (id: Chat, ...when: readonly ((world: World) => boolean)[]): ReturnType<typeof remark> =>
  remark(`crew.chat.${id}`, {
    on: 'watch',
    who: HE,
    when: [cruises, quiet, ...when],
    once: true,
    urgency: 'chat',
  });

/** What he and the others say about it. What he sees from the door is in calls.ts. */
export const remarks = [
  remark('crew.offer', {
    on: 'watch',
    who: HE,
    when: [asks, between(7.5, 19)],
    once: true,
    ask: { answers: ['yes', 'no'], seconds: 22 },
  }),
  remark('crew.offer.again', {
    on: 'watch',
    who: HE,
    when: [asks, between(7.5, 19), thoughtItOver],
    once: dayOf,
    ask: { answers: ['yes', 'no'], seconds: 20 },
  }),
  remark('crew.taken', { on: 'radio:answered', who: [HE, 'tilda'], when: [told('yes')] }),
  remark('crew.turned', { on: 'radio:answered', who: HE, when: [told('no')] }),
  remark('crew.silence', { on: 'radio:answered', who: HE, when: [told(null)] }),

  remark('crew.boards', { on: 'people:boarded', who: HE, when: [isHe], once: true, after: 1.5 }),
  remark('crew.back', {
    on: 'people:boarded',
    who: HE,
    when: [isHe, said('crew.left')],
    once: (world) => Math.round(world.state(Talk).told['crew.left']?.at ?? 0),
    after: 1.2,
  }),
  remark('crew.lifts', {
    on: 'flight:liftoff',
    who: HE,
    when: [mine, along],
    once: true,
    after: 3,
    urgency: 'chat',
  }),
  remark('crew.lands', {
    on: 'flight:touchdown',
    who: HE,
    when: [mine, along, lands, said('crew.lifts')],
    once: true,
    after: 1,
    urgency: 'chat',
  }),
  remark('crew.middle', {
    on: 'flight:touchdown',
    who: HE,
    when: [mine, along, lands, middle, said('crew.lands')],
    ways: 3,
    every: 500,
    after: 0.9,
    urgency: 'chat',
  }),
  remark('crew.hard', {
    on: 'flight:touchdown',
    who: HE,
    when: [mine, along, lands, hard],
    ways: 2,
    every: 240,
    after: 1.1,
  }),
  remark('crew.crash', {
    on: 'flight:crash',
    who: HE,
    when: [mine, along, hired],
    after: 2.4,
    every: 60,
  }),

  remark('crew.bridge', {
    on: 'watch',
    who: ['ylva', HE, 'ylva'],
    when: [out, seenByHer, light, () => true],
    once: true,
  }),
  remark('crew.tilda', {
    on: 'flight:touchdown',
    who: 'tilda',
    when: [mine, out, at(TOWN), onNet(TOWN), light, () => true],
    once: true,
    after: 1.5,
    urgency: 'chat',
  }),
  remark('crew.dagny', {
    on: 'flight:touchdown',
    who: 'dagny',
    when: [mine, along, hired, at(HOME), () => true, () => true],
    once: true,
    after: 2.5,
    urgency: 'chat',
  }),
  // The lamp oil for his street, asked for by somebody who is ten steps away.
  remark('crew.oil', {
    on: 'jobs:offered',
    who: [HE, 'dagny', HE, 'dagny'],
    when: [forLight, away, (world) => !finished(LIGHT)(world), () => true],
    once: true,
  }),
  remark('crew.oil.again', {
    on: 'jobs:offered',
    who: HE,
    when: [forLight, away, finished(LIGHT), () => true],
  }),
  remark('crew.oil.leaks', {
    on: 'oil:set',
    who: HE,
    when: [(_, e) => e.drums < 4, away],
    after: 7,
  }),
  remark('crew.oil.thanks', {
    on: 'jobs:paid',
    who: HE,
    when: [(world, e) => forLight(world, e.slip), away, () => true],
    once: true,
    after: 2,
  }),
  // His mother has lit the street, and he sees it from up there.
  remark('crew.lamps', {
    on: 'landmark:in',
    who: HE,
    when: [(_, e) => e.id === TOWN, isDark, lighted, hers, along, () => true],
    once: true,
    after: 1.5,
  }),
  remark('crew.round', { on: 'crew:round', who: HE, ways: 2, every: 120 }),
  remark('crew.paid', { on: 'crew:paid', who: HE, once: true, after: 2, urgency: 'chat' }),

  remark('crew.left', { on: 'crew:left', who: HE, ways: 2, every: 180, after: 1 }),
  remark('crew.heavy', { on: 'crew:heavy', who: HE, every: 400 }),
  remark('crew.stays', { on: 'crew:told', who: HE, when: [(_, e) => !e.along], every: 30 }),
  remark('crew.comes', { on: 'crew:told', who: HE, when: [(_, e) => e.along], every: 30 }),

  chat('boot', wet, out, () => true),
  chat('dark', isDark, () => true),
  chat('shadow', low, between(7, 17), (world) => !wet(world)),
  chat('reports', said('crew.chat.shadow')),
  chat('cat', unsaid('crew.chat.cat')),
  chat('pigeons', said('crew.chat.reports')),
];
