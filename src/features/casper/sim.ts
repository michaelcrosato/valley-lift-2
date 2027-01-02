import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { SIGHTS } from '#features/camera/api.ts';
import { between, hoursAt, isDark, strikes } from '#features/clock/api.ts';
import { remember } from '#features/factions/api.ts';
import { mine, playerCraft } from '#features/flight/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { comingUp, finished, GIVEN, idle, Jobs, perJob, waited, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { unlit } from '#features/lights/api.ts';
import '#features/narrows/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { beside, findPerson, livesAt, locals, PEOPLE, rouse } from '#features/people/api.ts';
import { playerAt, PLACES, WINDOWS } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { answered, remark, said, SILENCES, unsaid } from '#features/talk/api.ts';
import { Casper, LIVES, reached } from './api.ts';
import { reunite, TOWN } from './reunion.ts';
import { beyond } from './way.ts';

const LIFT = 'casper.home';
const HAIL = 'casper.hail';

const about = (_: World, e: { readonly job: { readonly about: string } }): boolean => e.job.about === LIFT;
const isHe = (_: World, e: { readonly who: string }): boolean => e.who === 'casper';
const flying = workingOn(LIFT, 'fly');
const along = beside('casper');
const waits = (world: World): boolean => world.state(Casper).stage === 'apart';
const at = (place: string) => (world: World) => playerAt(world)?.place === place;
const away = (place: string, from: number, to = Infinity) => {
  return (world: World): boolean => {
    const you = playerAt(world);
    const p = world.define(PLACES, place);
    const far = you ? Math.hypot(p.x - you.x, p.z - you.z) : -1;
    return far >= from && far < to;
  };
};
/** On your way, and not just off the ground. */
const aloft = (world: World): boolean => {
  const c = playerCraft(world)?.craft;
  return c?.wrecked === false && !c.read.landed && c.read.airborneFor > 6;
};
/** It flies without a light. */
const hidden = (world: World): boolean => {
  const you = playerCraft(world);
  return you !== undefined && unlit(world, you.entity);
};
/** One of her own lines, about what has just gone past in the dark. */
const goose = (_: World, e: GameEvents['radio:say']): boolean =>
  e.line.startsWith('narrows.goose') && e.line !== 'narrows.goose.lit';
const line =
  (...ids: readonly string[]) =>
  (_: World, e: GameEvents['radio:say']): boolean =>
    ids.includes(e.line);
/** He has his hands free, and is not up there with you. */
const stands = (world: World): boolean => livesAt('casper', TOWN)(world) && !along(world);
/** The small line under his name. */
const whereHeIs = (world: World): string => {
  if (!reached('in')(world)) return 'casper.role';
  if (findPerson(world, 'casper')?.aboard?.watch) return 'casper.role.door';
  return livesAt('casper', HOME)(world) ? 'casper.role.camp' : 'casper.role.home';
};
const wasAnswered = (how: 'truth' | 'half' | 'silence') => said(`casper.answer.${how}`);
const light = between(6.2, 17.9);
/** Seconds you watch them walk off. */
const WALKS_OFF = 4;
/** Where the two of them are. */
const both = (world: World): { x: number; z: number } | undefined => {
  const him = findPerson(world, 'casper');
  const her = findPerson(world, 'hedda');
  return him && her ? { x: (him.x + her.x) / 2, z: (him.z + her.z) / 2 } : undefined;
};

/**
 * Casper Teske is nineteen, the son of Hedda in Sorrel and the brother of the guard on the bridge. The government put him
 * into a coat and forgot him. He would like to go home, past his sister, with a cat.
 */
export default defineSim({
  id: 'casper',
  requires: [
    ...['haul', 'jobs', 'talk', 'people', 'net', 'clock', 'lights', 'landmarks', 'factions'],
    ...['dagny', 'larkspur', 'sorrel', 'narrows'],
  ],
  states: [Casper],
  systems: [{ id: 'casper.reunite', phase: 'story', every: 0.1, run: reunite }],
  on: {
    'jobs:accepted'({ job }, world) {
      if (job.about === LIFT) world.state(Casper).tried = true;
    },
    // His sister remembers what you told her, and the half of it only once she knows the rest.
    'radio:answered'({ id, answer }, world) {
      if (id !== HAIL) return;
      if (answer === 'truth') {
        remember(world, 'front', 'casper.deed.truth', 0.06);
        // Everybody hears everybody.
        for (const p of locals(world, TOWN)) rouse(world, p.who, 420);
      }
      if (answer === null) remember(world, 'front', 'casper.deed.silence', -0.02);
    },
    'radio:say'({ line: spoken }, world) {
      if (spoken === 'casper.told.half.1') remember(world, 'front', 'casper.deed.half', -0.03);
    },
  },
  content: [
    SPEAKERS.entry('casper', {
      name: 'casper.name',
      role: whereHeIs,
      pitch: 1.04,
      pace: 1.06,
    }),
    PEOPLE.entry('casper', {
      name: 'casper.name',
      figure: 'casper',
      mass: 61,
      lives: { place: HOME, home: 'tent' },
      holds: { kind: 'basket', mass: 5, fragile: 0 },
      voice: 128,
    }),
    HAULS.entry(LIFT, {
      client: TOWN,
      asks: 'dagny.name',
      to: TOWN,
      riders: [{ who: 'casper', lives: LIVES, note: 'casper.home.rider' }],
      via: ['gorge', 'six-arch'],
      pay: 0,
      bonus: 0,
      risk: 'casper.home.risk',
      extras: [{ text: 'casper.home.jar', amount: 110 }],
      once: true,
      urgent: true,
      when: (world) =>
        waits(world) && between(18.6, 3.5)(world) && onNet(TOWN)(world) && said('narrows.mother')(world),
      // Nobody counts money before they have gone. If she cannot get to him, he is home all the same.
      ends: (world) => reached('in', WALKS_OFF)(world) || waited(GIVEN, 50)(world),
    }),
    // Dagny has wished nobody a good night, and she means it.
    SILENCES.entry('casper-nobody', {
      who: 'dagny',
      when: (world) => workingOn(LIFT)(world) && !workingOn(LIFT, 'load')(world),
      but: 'casper.',
    }),
    // And Tilda has news, which goes before everything else that she could say.
    SILENCES.entry('casper-news', {
      who: 'tilda',
      when: (world) => finished(LIFT)(world) && unsaid('casper.told')(world),
      but: 'casper.',
    }),
    SIGHTS.entry('casper', (world) => {
      const { stage, meet, since } = world.state(Casper);
      if (!meet || stage === 'apart' || stage === 'home') return undefined;
      // And a little longer, to see them go.
      if (stage === 'in' && world.time - since > WALKS_OFF) return undefined;
      const { from } = meet;
      const { x, z } = (stage === 'in' && both(world)) || meet;
      return { x, z, ...(from && { from }) };
    }),
    // It burns every night until he is home, and then for once it does not.
    WINDOWS.entry('window-hedda', (world) => {
      const s = world.state(Casper);
      if (s.stage !== 'home') return between(17.3, 6.4)(world) ? 1 : 0;
      if (world.time - s.since < 14) return isDark(world) ? 1 : 0;
      return between(17.6, 21.2)(world) && hoursAt(world) - s.hours > 9 ? 1 : 0;
    }),

    remark('casper.moths', {
      on: 'flight:touchdown',
      who: 'tilda',
      when: [mine, onNet(TOWN), isDark, at(TOWN), (world) => waits(world) && !along(world)],
      once: true,
      after: 4,
      urgency: 'chat',
    }),
    remark('casper.biscuits', {
      on: 'clock:struck',
      who: 'dagny',
      when: [strikes(17), onNet(TOWN), said('narrows.mother'), waits],
      once: true,
      urgency: 'chat',
    }),
    remark('casper.call', {
      on: 'watch',
      who: 'dagny',
      when: [comingUp(LIFT), away(HOME, 150), aloft],
      once: true,
    }),
    remark('casper.call.again', {
      on: 'watch',
      who: 'dagny',
      when: [comingUp(LIFT), away(HOME, 150), aloft, said('casper.call', 200)],
      once: (world) => world.state(Jobs).coming?.id ?? 0,
    }),

    remark('casper.offer', { on: 'jobs:offered', who: ['dagny', 'dagny'], when: [about], once: true }),
    remark('casper.offer.later', { on: 'jobs:offered', who: 'dagny', when: [about] }),
    remark('casper.offer.again', {
      on: 'jobs:offered',
      who: 'dagny',
      when: [about, (world) => world.state(Casper).tried],
    }),
    remark('casper.withdrawn', {
      on: 'jobs:withdrawn',
      who: 'dagny',
      when: [about, said('casper.offer')],
    }),
    remark('casper.take', { on: 'jobs:accepted', who: 'dagny', when: [about, () => true] }),
    remark('casper.dropped', {
      on: 'jobs:failed',
      who: 'dagny',
      when: [about, along, (_, e) => e.why === 'dropped'],
    }),
    remark('casper.cat', {
      on: 'people:boarded',
      who: 'casper',
      when: [isHe, workingOn(LIFT)],
      once: true,
      after: 1.2,
    }),
    remark('casper.nobody', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [flying, along, at(HOME)],
      once: perJob,
    }),
    // Only if there is time for it.
    remark('casper.up', {
      on: 'flight:liftoff',
      who: 'casper',
      when: [flying, along],
      once: true,
      after: 1,
      urgency: 'chat',
    }),
    remark('casper.crash', {
      on: 'flight:crash',
      who: ['dagny', 'casper'],
      when: [mine, along],
      once: true,
      hush: true,
      after: 0.9,
      urgency: 'now',
    }),

    remark('casper.gorge', {
      on: 'landmark:in',
      who: ['casper', 'casper'],
      when: [(_, e) => e.id === 'gorge', flying, along, unsaid('casper.gorge.dark')],
      once: true,
      // Now it matters, whatever he was telling you.
      hush: true,
      urgency: 'now',
    }),
    remark('casper.gorge.dark', {
      on: 'landmark:in',
      who: ['casper', 'casper'],
      when: [(_, e) => e.id === 'gorge', flying, along, unsaid('casper.gorge'), hidden],
      once: true,
      hush: true,
      urgency: 'now',
    }),
    // She does not know what is in there. She only sees the lights, and they are up late. Nobody finishes a story then.
    remark(HAIL, {
      on: 'narrows:seen',
      who: 'ylva',
      when: [flying, along, (world) => !beyond(0)(world), waits, () => true],
      once: perJob,
      hush: true,
      ask: { answers: ['truth', 'half'], seconds: 15 },
    }),
    remark('casper.answer.truth', {
      on: 'radio:answered',
      who: ['ylva', 'casper', 'ylva'],
      when: [answered(HAIL, 'truth')],
    }),
    remark('casper.answer.half', {
      on: 'radio:answered',
      who: ['ylva', 'casper'],
      when: [answered(HAIL, 'half')],
    }),
    remark('casper.answer.silence', {
      on: 'radio:answered',
      who: ['ylva', 'casper'],
      when: [answered(HAIL)],
    }),
    remark('casper.heard', {
      on: 'radio:answered',
      who: 'tilda',
      when: [answered(HAIL, 'truth')],
      after: 2,
    }),
    remark('casper.goose', {
      on: 'radio:say',
      who: 'casper',
      when: [goose, along],
      once: true,
    }),
    remark('casper.pressed', {
      on: 'radio:say',
      who: 'casper',
      when: [line('narrows.goose.lit'), along],
      once: true,
    }),
    remark('casper.secret', {
      on: 'radio:say',
      who: 'casper',
      when: [line('sorrel.near.hidden'), along],
      once: true,
    }),
    remark('casper.lights', {
      on: 'watch',
      who: 'casper',
      when: [flying, along, hidden, beyond(580)],
      once: true,
      urgency: 'chat',
    }),
    remark('casper.near', {
      on: 'watch',
      who: 'casper',
      when: [flying, along, away(TOWN, 0, 620), isDark, unsaid('casper.near.awake')],
      once: true,
    }),
    remark('casper.near.awake', {
      on: 'watch',
      who: 'casper',
      when: [flying, along, away(TOWN, 0, 620), isDark, unsaid('casper.near'), wasAnswered('truth')],
      once: true,
    }),
    remark('casper.down', {
      on: 'flight:touchdown',
      who: 'casper',
      when: [mine, workingOn(LIFT), along, at(TOWN)],
      once: true,
    }),
    remark('casper.seen', {
      on: 'people:left',
      who: 'tilda',
      when: [isHe, workingOn(LIFT), (_, e) => e.place === TOWN],
      once: true,
      urgency: 'now',
    }),
    remark('casper.seen.cat', {
      on: 'people:left',
      who: 'tilda',
      when: [isHe, workingOn(LIFT), (_, e) => e.place === TOWN, wasAnswered('truth')],
      once: true,
      urgency: 'now',
    }),
    remark('casper.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [(_, e) => e.slip.job.about === LIFT],
      once: true,
      after: 1,
    }),

    // On your way out, somebody has to tell his sister.
    remark('casper.told', {
      on: 'watch',
      who: 'tilda',
      when: [finished(LIFT), reached('hug'), away(TOWN, 300, 1600)],
      once: true,
    }),
    remark('casper.told.round', {
      on: 'radio:say',
      who: ['ylva', 'tilda', 'ylva'],
      when: [line('casper.told')],
    }),
    remark('casper.told.goose', {
      on: 'radio:say',
      who: ['ylva', 'tilda', 'ylva'],
      when: [line('casper.told'), said('casper.goose')],
    }),
    ...(['silence', 'half', 'truth'] as const).map((how) =>
      remark(`casper.told.${how}`, {
        on: 'radio:say',
        who: ['ylva', 'tilda', 'ylva'],
        when: [line('casper.told'), wasAnswered(how), () => true],
      }),
    ),
    remark('casper.back', {
      on: 'flight:touchdown',
      who: 'dagny',
      when: [mine, finished(LIFT), idle, at(HOME), said('casper.paid'), () => true, () => true],
      once: true,
      after: 1.2,
    }),
    remark('casper.morning', {
      on: 'clock:struck',
      who: 'tilda',
      when: [strikes(8), reached('home')],
      once: true,
      urgency: 'chat',
    }),
    remark('casper.sunday', {
      on: 'landmark:in',
      who: 'ylva',
      when: [
        (_, e) => e.id === 'gorge',
        light,
        reached('home'),
        said('casper.told'),
        // She had said Sunday, and then Saturday, so it cannot be over on the day after.
        (world) => hoursAt(world) - world.state(Casper).hours > 60,
      ],
      once: true,
    }),
    remark('casper.stores', {
      on: 'jobs:paid',
      who: 'tilda',
      when: [(_, e) => e.slip.job.about === 'sorrel.stores', reached('home'), onNet(TOWN), stands],
      once: true,
    }),
  ],
});
