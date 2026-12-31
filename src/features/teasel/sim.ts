import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { Bakery } from '#features/bakery/api.ts';
import { between, isDark } from '#features/clock/api.ts';
import { mine } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { onNet } from '#features/net/api.ts';
import { ERRANDS, findPerson, livesAt, PEOPLE, rouse, type Errand } from '#features/people/api.ts';
import { onSite, playerAt, PLACES, standAt, WINDOWS } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { rainAt, rainy } from '#features/showers/api.ts';
import { answered, remark, said, unsaid } from '#features/talk/api.ts';
import { found, Teasel, TEASEL } from './api.ts';
import { beds, roofs, solids, spots } from './layout.ts';
import { sunny } from './mirror.ts';
import site from './site.json' with { type: 'json' };

const SORREL = 'sorrel';
const LUKA = 'luka';

/** In Luka's own clothes everything has been in one vat or another, and so have his hands. */
const DYED = {
  '#5b5b58': '#a89a78',
  '#504c40': '#4a4038',
  '#c9bda4': '#39506f',
  '#7d6443': '#3c5a80',
  '#3b3e37': '#3d4a57',
} as const;

/** From so far off nobody sees who takes the cloth in, and that it takes no time at all. */
const UNSEEN = 520;
/** So near somebody comes to you before he says something, metres. */
const NEAR = 24;

const at =
  (place: string) =>
  (world: World): boolean =>
    playerAt(world)?.place === place;
/** You stand on their green, and he has come over. */
const met = (world: World): boolean => {
  const you = playerAt(world);
  const him = findPerson(world, LUKA);
  return (
    you?.place === TEASEL &&
    you.craft.read.landed &&
    !you.craft.wrecked &&
    him !== undefined &&
    Math.hypot(him.x - you.x, him.z - you.z) < NEAR
  );
};
/** He has said who he is, so many seconds ago. */
const greeted =
  (ago: number) =>
  (world: World): boolean =>
    ['teasel.hello', 'teasel.hello.dark', 'teasel.hello.dull'].some((id) => said(id, ago)(world));
/** Or not yet. */
const strange = (world: World): boolean => !greeted(0)(world);
/** He has said whose brother he is. */
const told = (world: World): boolean =>
  ['face', 'flour', 'silence'].some((how) => said(`teasel.brother.${how}`, 1)(world));
/** You are in the air, and not over their heads. */
const away = (world: World): boolean => {
  const you = playerAt(world);
  return you !== undefined && !you.craft.read.landed && you.place !== TEASEL;
};
const own = (world: World, e: GameEvents['flight:liftoff']): boolean => playerAt(world)?.entity === e.craft;
const visits = (world: World): number => world.state(Teasel).visits;
/** There was sun in her mirror. */
const shone = (world: World): boolean => sunny(world) && !rainy(TEASEL, 0.05)(world) && !blind(world, TEASEL);
const reaches = onNet(SORREL);
/** There has been smoke over the bakery again. */
const bakes = (world: World): boolean => world.state(Bakery).batch !== null;
/** An hour at which one may call a town in which everybody listens. */
const awake = between(6.4, 21.2);

/** Drying cloth is out from breakfast until the dew falls. */
const drying = between(6.8, 18.4);
/** The hour at which two brothers look at each other's smoke. */
const evening = between(17.3, 18.7);
const MORNING = [between(8.6, 10.4), 'frames'] as const;
const NOON = [between(11, 12.6), 'kettle'] as const;
const LATER = [between(14, 15.7), 'grass'] as const;
const EVENING = [evening, 'gap'] as const;

const errand = (world: World, place: string, spot: string): Errand | undefined => {
  const p = world.define(PLACES, place);
  const to = p.spots?.[spot];
  return to && standAt(p, to);
};

/** Seconds in which two people say what they have not said for four years. */
const SETTLES = 55;

/**
 * Eleven people who weave and dye above the old ferry. No road goes there, no radio stands there, and in Sorrel everybody
 * knows of them and nobody says a word. You find it by its smoke, by its cloth, or because a girl at a window has a mirror.
 */
export default defineSim({
  id: 'teasel',
  requires: [
    ...['people', 'places', 'net', 'talk', 'clock', 'flight', 'showers', 'fog'],
    ...['sorrel', 'bakery', 'dagny'],
  ],
  states: [Teasel],
  milestones: ['teasel:found'],
  systems: [
    {
      id: 'teasel.cloth',
      phase: 'story',
      every: 1,
      run(world) {
        const s = world.state(Teasel);
        const out = drying(world) && rainAt(world, site.x, site.z) < 0.1;
        if (out === s.out) return;
        const you = playerAt(world);
        if (you && Math.hypot(you.x - site.x, you.z - site.z) < UNSEEN) return;
        s.out = out;
      },
    },
  ],
  on: {
    'flight:touchdown'(e, world) {
      if (!mine(world, e) || !at(TEASEL)(world)) return;
      const s = world.state(Teasel);
      s.visits++;
      // Whatever the hour, nobody sleeps through that.
      rouse(world, LUKA, 400);
      if (s.found !== null) return;
      s.found = world.time;
      world.emit('teasel:found', {});
    },
  },
  content: [
    PLACES.entry(TEASEL, {
      name: 'places.teasel',
      ...onSite(site),
      known: found,
      solids,
      roofs,
      spots,
      beds,
    }),
    SPEAKERS.entry(LUKA, { name: 'teasel.luka.name', role: 'places.teasel', pitch: 0.9, pace: 1.02 }),
    // He has never yet wanted to say anything that other people could hear.
    SPEAKERS.entry('oleg', { name: 'sorrel.oleg.name', role: 'places.sorrel', pitch: 0.86, pace: 0.84 }),
    PEOPLE.entry(LUKA, {
      name: 'teasel.luka.name',
      figure: 'oleg',
      dyed: DYED,
      size: 1.03,
      mass: 86,
      manner: 'hips',
      lives: { place: TEASEL, home: 'vats', meet: 'green', dry: 'kettle' },
      rain: { coat: 'oleg-coat' },
      // Yours is the only one there is, and he lets go of it again.
      handset: (world) => said('teasel.call')(world) && !said('teasel.call', SETTLES)(world),
    }),
    // She is nine, and has to be told twice.
    WINDOWS.entry('window-nela', (world) => (between(17.2, 20.8)(world) ? 1 : 0)),
    ERRANDS.entry('teasel', (world, p) => {
      if (p.who !== LUKA) return undefined;
      const now = [MORNING, NOON, LATER, EVENING].find(([when]) => when(world));
      return now && errand(world, TEASEL, now[1]);
    }),
    // Nobody who asks him gets an answer, except that it is for the weather.
    ERRANDS.entry('oleg-evening', (world, p) =>
      p.who === 'oleg' && evening(world) && livesAt('oleg', SORREL)(world)
        ? errand(world, SORREL, 'edge')
        : undefined,
    ),

    remark('teasel.hello', {
      on: 'watch',
      who: [LUKA, LUKA],
      when: [met, strange, shone],
      once: true,
    }),
    remark('teasel.hello.dark', {
      on: 'watch',
      who: [LUKA, LUKA],
      when: [met, strange, isDark],
      once: true,
    }),
    remark('teasel.hello.dull', { on: 'watch', who: [LUKA, LUKA], when: [met, strange], once: true }),
    // There has been none since the spring, unless you have brought flour.
    remark('teasel.smoke.none', {
      on: 'watch',
      who: LUKA,
      when: [met, greeted(20), (world) => !bakes(world)],
      once: true,
    }),
    remark('teasel.smoke', {
      on: 'watch',
      who: LUKA,
      when: [met, greeted(20), bakes],
      once: true,
      ask: { answers: ['face', 'flour'], seconds: 16 },
    }),
    ...(['face', 'flour', null] as const).map((how) =>
      remark(`teasel.brother.${how ?? 'silence'}`, {
        on: 'radio:answered',
        who: [LUKA, LUKA],
        when: [answered('teasel.smoke', how)],
      }),
    ),
    // At once, or the next time: somebody was asleep over there, or you were off again before he had the courage.
    remark('teasel.call', {
      on: 'watch',
      who: [LUKA, 'oleg', LUKA, 'oleg', 'oleg', 'tilda'],
      when: [met, told, reaches, awake],
      once: true,
    }),
    remark('teasel.rain', {
      on: 'watch',
      who: LUKA,
      when: [met, greeted(60), rainy(TEASEL), (world) => world.state(Teasel).out],
      once: true,
      urgency: 'chat',
    }),
    remark('teasel.again', {
      on: 'watch',
      who: LUKA,
      ways: 5,
      when: [met, greeted(60), (world) => visits(world) > 1],
      once: visits,
      urgency: 'chat',
    }),

    // She has seen you go down in the middle of nothing.
    remark('teasel.map', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [own, at(TEASEL), unsaid('teasel.call'), () => true],
      once: true,
      after: 5,
      ask: { answers: ['dyer', 'trees'], seconds: 18 },
    }),
    ...(['dyer', 'trees', null] as const).map((how) =>
      remark(`teasel.pencil.${how ?? 'silence'}`, {
        on: 'radio:answered',
        who: 'dagny',
        when: [answered('teasel.map', how)],
      }),
    ),
    remark('teasel.map.heard', {
      on: 'flight:liftoff',
      who: 'dagny',
      when: [own, at(TEASEL), said('teasel.call', 25), unsaid('teasel.map')],
      once: true,
      after: 5,
    }),
    remark('teasel.unsaid', {
      on: 'watch',
      who: ['tilda', 'tilda'],
      when: [said('teasel.call', 300), reaches, awake, away],
      once: true,
      urgency: 'chat',
    }),
  ],
});
