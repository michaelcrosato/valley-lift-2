import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { Bakery } from '#features/bakery/api.ts';
import { between, isDark } from '#features/clock/api.ts';
import { mine } from '#features/flight/api.ts';
import { blind } from '#features/fog/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { finished, hoursSince, Jobs, workingOn } from '#features/jobs/api.ts';
import '#features/landmarks/api.ts';
import { onNet } from '#features/net/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { removeCrates, depot } from '#features/cargo/api.ts';
import { ERRANDS, findPerson, livesAt, PEOPLE, rouse, type Errand } from '#features/people/api.ts';
import { CLOTHS, onSite, playerAt, PLACES, standAt, WINDOWS, type Colours } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { rainAt, rainy } from '#features/showers/api.ts';
import { answered, remark, said, unsaid } from '#features/talk/api.ts';
import { found, hears, NELA, Teasel, TEASEL } from './api.ts';
import { beds, DYES, freight, roofs, solids, spots } from './layout.ts';
import { look, reads, signOf } from './lessons.ts';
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
/** There is no second jersey like Tilda's in the valley. Hers is out of the vat with the woad, and her hair is dark. */
const HERS = {
  '#a67f45': '#5a7390',
  '#4e5256': '#85796a',
  '#8a362a': '#5d4a39',
  '#a4532c': '#4b3629',
  '#b5402c': '#b58f3c',
} as const;
/** The orange of the windsock, the red of the awning over the market table, and the scarf of whoever stands under it. */
const BLUE = {
  sock: { '#dd6a1c': DYES.woad },
  awning: { '#9c4a38': DYES.woad },
  scarf: { '#7d4336': DYES.woad },
} as const satisfies Readonly<Record<string, Colours>>;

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

/** Half a radio, and what they weave, from there to where people wear it. */
const RADIO = 'teasel.radio';
const CLOTH = 'teasel.cloth';
/** Hours that eleven people need for as much cloth as fits into a helicopter. */
const WEAVES = 30;
/** Seconds until an aerial hangs among the washing. It is quicker when nobody watches. */
const STRUNG = { away: 20, near: 130 } as const;
/** So far from a place nobody notices what somebody there is putting on, metres. */
const CHANGES = 600;

const offers =
  (about: string) =>
  (_: World, e: GameEvents['jobs:offered']): boolean =>
    e.job.about === about;
const paidFor =
  (about: string) =>
  (_: World, e: GameEvents['jobs:paid']): boolean =>
    e.slip.job.about === about;

/** An hour at which one may teach somebody who answers with the sun. */
const school = between(7.4, 16.6);
/** Seconds from one lesson to the next. A letter has to settle. */
const SETTLED = 100;
/** Seconds in which one has seen a letter twice, and a word. */
const TWICE = 14;
const WORD = 28;
/** Seconds before she asks the same again. */
const AGAIN = 50;
/** She has the word right, or what she makes of it. */
const spelt = said('teasel.word.over', 40);

/** They hang the aerial in with the washing, and from then on they hear the whole valley. */
const string = (world: World): void => {
  const s = world.state(Teasel);
  const done = world.state(Jobs).done.find((d) => d.about === RADIO);
  if (s.hears !== null || s.found === null || !done) return;
  if (world.time - done.time < (away(world) ? STRUNG.away : STRUNG.near)) return;
  s.hears = world.time;
  removeCrates(
    world,
    depot(world, TEASEL)
      .filter((c) => c.to === TEASEL)
      .map((c) => c.id),
  );
};

/** Cloth does not stay on the bolt. Somebody makes something of it while you are elsewhere. */
const wear = (world: World): void => {
  const { worn, found } = world.state(Teasel);
  if (found === null) return;
  const you = playerAt(world);
  const elsewhere = (place: string): boolean => {
    const { x, z } = world.define(PLACES, place);
    return !you || Math.hypot(you.x - x, you.z - z) > CHANGES;
  };
  if (!worn.camp && finished(RADIO)(world) && elsewhere(HOME)) worn.camp = true;
  if (!worn.sorrel && finished(CLOTH)(world) && elsewhere(SORREL)) worn.sorrel = true;
};

/**
 * Eleven people who weave and dye above the old ferry. No road goes there, no radio stands there, and in Sorrel everybody
 * knows of them and nobody says a word. You find it by its smoke, by its cloth, or because a girl at a window has a mirror.
 */
export default defineSim({
  id: 'teasel',
  requires: [
    ...['people', 'places', 'net', 'talk', 'clock', 'flight', 'showers', 'fog'],
    ...['sorrel', 'bakery', 'dagny', 'larkspur', 'haul', 'jobs', 'cargo', 'landmarks', 'ground'],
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
    {
      id: 'teasel.radio',
      phase: 'story',
      every: 1,
      run(world) {
        string(world);
        wear(world);
        look(world, 1);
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
      freight,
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
      voice: 107,
      // Yours is the only one there is, and he lets go of it again.
      handset: (world) => said('teasel.call')(world) && !said('teasel.call', SETTLES)(world),
    }),
    SPEAKERS.entry(NELA, { name: 'teasel.nela.name', role: 'places.teasel', pitch: 1.62, pace: 1.1 }),
    // For as long as anybody can remember she has been up there, and not down here.
    PEOPLE.entry(NELA, {
      name: 'teasel.nela.name',
      figure: 'tilda',
      dyed: HERS,
      size: 0.72,
      mass: 26,
      lives: { place: TEASEL, home: 'dyer-in' },
      voice: 305,
      handset: () => false,
    }),
    CLOTHS.entry('larkspur-sock', (world) => (world.state(Teasel).worn.camp ? BLUE.sock : undefined)),
    CLOTHS.entry('sorrel-awning', (world) => (world.state(Teasel).worn.sorrel ? BLUE.awning : undefined)),
    CLOTHS.entry('hedda', (world) => (world.state(Teasel).worn.sorrel ? BLUE.scarf : undefined)),
    // She is nine, and has to be told twice.
    WINDOWS.entry('window-nela', (world) => (between(17.2, 20.8)(world) ? 1 : 0)),
    ERRANDS.entry('teasel', (world, p) => {
      if (p.who !== LUKA) return undefined;
      const now = [MORNING, NOON, LATER, EVENING].find(([when]) => when(world));
      return now && errand(world, TEASEL, now[1]);
    }),
    // Nobody who asks him gets an answer, except that it is for the weather. Once the others stand by the well he goes there.
    ERRANDS.entry('oleg-evening', (world, p) => {
      if (p.who !== 'oleg' || !evening(world) || !livesAt('oleg', SORREL)(world)) return undefined;
      const edge = errand(world, SORREL, 'edge');
      return edge && { ...edge, idle: true };
    }),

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
    // They have talked it over, all eleven of them.
    remark('teasel.wants', {
      on: 'watch',
      who: [LUKA, LUKA],
      when: [met, said('teasel.call', SETTLES + 12)],
      once: true,
    }),
    HAULS.entry(RADIO, {
      client: TEASEL,
      asks: 'teasel.luka.name',
      to: TEASEL,
      crates: [
        { kind: 'receiver', mass: 60, fragile: 0.8 },
        { kind: 'batteries', mass: 140, fragile: 0.2 },
        { kind: 'flour', mass: 330, fragile: 0.15 },
      ],
      pay: 260,
      bonus: 60,
      risk: 'teasel.radio.risk',
      fee: 'teasel.radio.fee',
      once: true,
      when: said('teasel.wants'),
    }),
    remark('teasel.radio.offer', {
      on: 'jobs:offered',
      who: 'dagny',
      when: [offers(RADIO), unsaid('teasel.pencil.trees')],
    }),
    remark('teasel.radio.offer.trees', {
      on: 'jobs:offered',
      who: 'dagny',
      when: [offers(RADIO), said('teasel.pencil.trees')],
    }),
    remark('teasel.brought', {
      on: 'watch',
      who: [LUKA, LUKA],
      when: [met, workingOn(RADIO)],
      once: true,
    }),
    remark('teasel.radio.paid', {
      on: 'jobs:paid',
      who: 'dagny',
      when: [paidFor(RADIO)],
      once: true,
      after: 7,
    }),
    remark('teasel.sock', {
      on: 'flight:touchdown',
      who: 'dagny',
      when: [mine, at(HOME), finished(RADIO), (world) => world.state(Teasel).worn.camp],
      once: true,
      after: 3,
    }),
    remark('teasel.ear', {
      on: 'watch',
      who: [LUKA, LUKA],
      when: [met, hears(30), unsaid('teasel.word.over')],
      once: true,
    }),

    // Nobody is listening, says Dagny. Tilda takes people at their word, and there is a mirror that can answer.
    remark('teasel.lesson.o', {
      on: 'watch',
      who: ['tilda', 'tilda'],
      when: [hears(25), reaches, school, away],
      once: true,
    }),
    remark('teasel.nobody.o', {
      on: 'watch',
      who: 'tilda',
      when: [reaches, reads('O', TWICE), unsaid('teasel.o.long')],
      every: AGAIN,
      ask: { answers: ['long', 'short'], seconds: 20 },
    }),
    ...(['long', 'short', null] as const).map((what) =>
      remark(`teasel.o.${what ?? 'silence'}`, {
        on: 'radio:answered',
        who: 'tilda',
        when: [answered('teasel.nobody.o', what)],
      }),
    ),
    remark('teasel.lesson.v', {
      on: 'watch',
      who: ['tilda', 'tilda'],
      when: [said('teasel.o.long', SETTLED), reaches, school, away],
      once: true,
    }),
    remark('teasel.nobody.v', {
      on: 'watch',
      who: 'tilda',
      when: [said('teasel.lesson.v'), reaches, reads('S', TWICE), unsaid('teasel.v.long')],
      every: AGAIN,
      ask: { answers: ['none', 'long'], seconds: 20 },
    }),
    ...(['none', 'long', null] as const).map((what) =>
      remark(`teasel.v.${what ?? 'silence'}`, {
        on: 'radio:answered',
        who: 'tilda',
        when: [answered('teasel.nobody.v', what)],
      }),
    ),
    remark('teasel.lesson.er', {
      on: 'watch',
      who: ['tilda', 'tilda'],
      when: [
        (world) => said('teasel.v.none', SETTLED)(world) || said('teasel.v.long', SETTLED)(world),
        ...[reaches, school, away],
      ],
      once: true,
    }),
    remark('teasel.nobody.word', {
      on: 'watch',
      who: 'tilda',
      when: [
        reaches,
        (world) => reads('OVER', WORD)(world) || reads('OSER', WORD)(world),
        unsaid('teasel.word.over'),
      ],
      every: AGAIN,
      ask: { answers: ['over', 'oser'], seconds: 24 },
    }),
    // Whether it says so or not. If it does not, nobody will ever tell her.
    remark('teasel.word.over', {
      on: 'radio:answered',
      who: ['tilda', 'dagny'],
      when: [answered('teasel.nobody.word', 'over')],
    }),
    remark('teasel.word.oser', {
      on: 'radio:answered',
      who: 'tilda',
      when: [answered('teasel.nobody.word', 'oser'), (world) => signOf(world) === 'OSER'],
    }),
    remark('teasel.word.count', {
      on: 'radio:answered',
      who: 'tilda',
      when: [answered('teasel.nobody.word', 'oser'), (world) => signOf(world) === 'OVER'],
    }),
    remark('teasel.word.silence', {
      on: 'radio:answered',
      who: 'tilda',
      when: [answered('teasel.nobody.word')],
    }),
    remark('teasel.breakfast', {
      on: 'watch',
      who: [LUKA, LUKA],
      when: [met, spelt, (world) => signOf(world) === 'OVER'],
      once: true,
    }),
    remark('teasel.breakfast.dare', {
      on: 'watch',
      who: [LUKA, LUKA, LUKA],
      when: [met, spelt, (world) => signOf(world) === 'OSER'],
      once: true,
    }),
    remark('teasel.nobody.name', {
      on: 'watch',
      who: 'tilda',
      when: [reaches, reads('TILDA', WORD), unsaid('teasel.name.tilda')],
      every: AGAIN,
      ask: { answers: ['tilda', 'longer'], seconds: 24 },
    }),
    ...(['tilda', 'longer', null] as const).map((what) =>
      remark(`teasel.name.${what ?? 'silence'}`, {
        on: 'radio:answered',
        who: 'tilda',
        when: [answered('teasel.nobody.name', what)],
      }),
    ),

    HAULS.entry(CLOTH, {
      client: SORREL,
      asks: 'sorrel.hedda.name',
      from: TEASEL,
      to: SORREL,
      crates: [
        { kind: 'cloth', mass: 170, fragile: 0 },
        { kind: 'cloth', mass: 170, fragile: 0 },
      ],
      pay: 240,
      bonus: 40,
      when: (world) => said('teasel.ear')(world) && hoursSince(world, CLOTH) > WEAVES,
    }),
    remark('teasel.cloth.offer', {
      on: 'jobs:offered',
      who: 'dagny',
      when: [offers(CLOTH)],
      once: true,
    }),
    remark('teasel.cloth.offer.again', {
      on: 'jobs:offered',
      who: 'dagny',
      ways: 2,
      when: [offers(CLOTH)],
    }),
    remark('teasel.cloth.loading', {
      on: 'watch',
      who: LUKA,
      when: [met, workingOn(CLOTH, 'load')],
      once: true,
    }),
    remark('teasel.blue', {
      on: 'landmark:in',
      who: 'tilda',
      when: [(_, e) => e.id === SORREL, reaches, awake, (world) => world.state(Teasel).worn.sorrel],
      once: true,
      after: 3,
    }),

    remark('teasel.rain', {
      on: 'watch',
      who: LUKA,
      when: [met, greeted(60), rainy(TEASEL), (world) => world.state(Teasel).out],
      once: true,
      urgency: 'chat',
    }),
    remark('teasel.upstairs', {
      on: 'watch',
      who: LUKA,
      when: [
        ...[met, greeted(60), (world: World) => visits(world) > 1],
        // She has never come down for anybody.
        (world) => {
          const lives = findPerson(world, NELA)?.lives;
          return lives !== undefined && 'place' in lives && lives.meet === undefined;
        },
      ],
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
