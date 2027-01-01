import { defineSim, type GameEvents, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { depot, removeCrates } from '#features/cargo/api.ts';
import { between, dayOf } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { HAULS } from '#features/haul/api.ts';
import { finished, hoursSince, workingOn } from '#features/jobs/api.ts';
import { LANDMARKS } from '#features/landmarks/api.ts';
import { onNet } from '#features/net/api.ts';
import { engage, ERRANDS, findPerson, letGo, PEOPLE, type Errand } from '#features/people/api.ts';
import { onSite, playerAt, PLACES, standAt } from '#features/places/api.ts';
import { SPEAKERS } from '#features/radio/api.ts';
import { remark, said } from '#features/talk/api.ts';
import { WIRE } from '#features/wire/api.ts';
import { Arnica, ARNICA, BASKET, CALL, open, RUNA } from './api.ts';
import { beds, freight, solids, spots } from './layout.ts';
import site from './site.json' with { type: 'json' };

/** In the axes of her horn: where it is blown, and its mouth. */
const MOUTH = { x: 0, z: -3.75, up: 0.34 } as const;
const BY = 'arnica';
/** Her own clothes: a jacket of brown sheep, and a red muffler that one finds again in the snow. */
const DYED = {
  '#61604a': '#6d543b',
  '#4c5f5c': '#8a3b2c',
  '#4b4843': '#3f4a57',
  '#4d5355': '#5f5a3c',
} as const;

/** When she blows. Good night is for the town, and good morning is for the cows. */
const MORNING = between(7.05, 7.5);
const EVENING = between(18.45, 18.95);
/** So long after the wire hangs the first frost comes, hours. */
const FROST = 9;
/** So near to a helicopter somebody speaks up, metres. */
const NEAR = 24;
/** From so far off nobody sees who carries what into the hut. */
const UNSEEN = 300;
const [EARLY, LATE] = [6.4, 15.4];
const START = between(EARLY, LATE);

/** She needs somebody, and has nobody to tell it to but the mountain. */
const needs = (world: World): boolean =>
  onNet('sorrel')(world) &&
  finished(WIRE)(world) &&
  hoursSince(world, WIRE) > FROST &&
  !finished(BASKET)(world);

/** You stand before her hut, and she has come over. */
export const met = (world: World): boolean => {
  const you = playerAt(world);
  const her = findPerson(world, RUNA);
  return (
    you?.place === ARNICA &&
    you.craft.read.landed &&
    !you.craft.wrecked &&
    her !== undefined &&
    Math.hypot(her.x - you.x, her.z - you.z) < NEAR
  );
};
const offers =
  (about: string) =>
  (_: World, e: { readonly job: { readonly about: string } }): boolean =>
    e.job.about === about;
const own = (_: World, e: GameEvents['jobs:paid']): boolean => e.slip.job.about === BASKET;
const calls =
  (n: number) =>
  (_: World, e: GameEvents['arnica:horn']): boolean =>
    e.calls === n;

const errand = (world: World, spot: string, stays = false): Errand | undefined => {
  const p = world.define(PLACES, ARNICA);
  const at = p.spots?.[spot];
  return at && { ...standAt(p, at), ...(stays && { stays: true }) };
};
const DAY = [
  [between(8, 9.2), 'trough'],
  [between(11.6, 13.2), 'bench'],
  [between(14.4, 15.5), 'rim'],
  [between(16.6, 17.4), 'trough'],
] as const;

const horn = (world: World): void => {
  const s = world.state(Arnica);
  const p = findPerson(world, RUNA);
  if (!p) return;
  if (s.blows) {
    if (world.time - s.blows.since > s.blows.calls * CALL.every) {
      s.blows = null;
      letGo(world, RUNA, BY);
    }
    return;
  }
  const half = 2 * dayOf(world) + (EVENING(world) ? 1 : 0);
  if (s.closed || s.last === half || !(MORNING(world) || EVENING(world)) || p.busy !== null) return;
  const spot = errand(world, 'horn')!;
  if (p.way.length > 0 || Math.hypot(p.x - spot.x, p.z - spot.z) > 0.5) return;
  if (!engage(world, RUNA, BY)) return;
  const n = needs(world) ? 3 : 1;
  Object.assign(s, { last: half, blows: { since: world.time, calls: n } });
  p.face = spot.heading;
  p.hand = { x: 0.07, y: 1.36, z: -0.42 };
  const at = fromSite(spot, MOUTH.x, MOUTH.z);
  const y = world.use(Ground).height(at.x, at.z) + MOUTH.up;
  world.emit('arnica:horn', { calls: n, x: at.x, y, z: at.z });
};

/** What you have brought is carried in while nobody is there to see one woman do it. */
const stow = (world: World): void => {
  const you = playerCraft(world) && playerAt(world);
  if (!finished(BASKET)(world) || (you && Math.hypot(you.x - site.x, you.z - site.z) < UNSEEN)) return;
  const all = depot(world, ARNICA).filter((c) => c.to === ARNICA);
  if (all.length > 0)
    removeCrates(
      world,
      all.map((c) => c.id),
    );
};

/** The one hut above the forest. Its track has slid down the mountain, and Runa blows a horn for whoever can count. */
export default defineSim({
  id: 'arnica',
  requires: [
    ...['people', 'places', 'net', 'talk', 'clock', 'flight', 'sorrel', 'dagny', 'larkspur'],
    ...['haul', 'jobs', 'cargo', 'landmarks', 'ground', 'wire'],
  ],
  states: [Arnica],
  systems: [
    { id: 'arnica.horn', phase: 'story', every: 0.5, run: horn },
    { id: 'arnica.stow', phase: 'story', every: 3, run: stow },
  ],
  content: [
    PLACES.entry(ARNICA, { name: 'places.arnica', ...onSite(site), freight, solids, spots, beds }),
    LANDMARKS.entry(ARNICA, { name: 'places.arnica', x: site.x, z: site.z, radius: 420 }),
    SPEAKERS.entry(RUNA, { name: 'arnica.runa.name', role: 'places.arnica', pitch: 1.1, pace: 0.9 }),
    PEOPLE.entry(RUNA, {
      name: 'arnica.runa.name',
      figure: 'yara',
      dyed: DYED,
      size: 0.99,
      mass: 64,
      manner: 'hips',
      lives: { place: ARNICA, home: 'yard', meet: 'yard' },
      rain: { coat: 'yara-coat', stays: true },
      voice: 196,
      handset: finished(BASKET),
    }),
    ERRANDS.entry('arnica-horn', (world, p) =>
      p.who === RUNA && open(world) && (between(6.95, 7.5)(world) || between(18.35, 18.95)(world))
        ? errand(world, 'horn', true)
        : undefined,
    ),
    ERRANDS.entry('arnica', (world, p) => {
      const now = p.who === RUNA && open(world) ? DAY.find(([when]) => when(world)) : undefined;
      return now && errand(world, now[1]);
    }),

    remark('arnica.horn', {
      on: 'arnica:horn',
      who: ['tilda', 'dagny', 'dagny'],
      when: [calls(3), needs],
      once: true,
      after: 3 * CALL.every,
    }),
    HAULS.entry(BASKET, {
      client: 'sorrel',
      asks: 'arnica.runa.name',
      to: ARNICA,
      crates: [
        { kind: 'flour', mass: 330, fragile: 0.15 },
        { kind: 'blankets', mass: 150, fragile: 0 },
        { kind: 'batteries', mass: 140, fragile: 0.2 },
      ],
      pay: 320,
      bonus: 60,
      risk: 'arnica.basket.risk',
      fee: 'arnica.basket.fee',
      urgent: LATE,
      once: true,
      when: (world) => said('arnica.horn')(world) && START(world),
    }),
    remark('arnica.basket.offer', { on: 'jobs:offered', who: 'dagny', when: [offers(BASKET)] }),
    remark('arnica.basket.take', { on: 'jobs:accepted', who: 'dagny', when: [offers(BASKET)], once: true }),
    remark('arnica.near', {
      on: 'landmark:in',
      who: 'tilda',
      when: [(_, e) => e.id === ARNICA, workingOn(BASKET, 'fly'), () => true],
      once: true,
      urgency: 'chat',
    }),

    remark('arnica.hello', { on: 'watch', who: [RUNA, RUNA], when: [met], once: true }),
    remark('arnica.brought', {
      on: 'watch',
      who: [RUNA, RUNA],
      when: [met, said('arnica.hello', 12), workingOn(BASKET)],
      once: true,
    }),
    remark('arnica.empty', {
      on: 'watch',
      who: RUNA,
      when: [met, said('arnica.hello', 12), needs, (world) => !workingOn(BASKET)(world)],
      once: true,
    }),
    remark('arnica.early', {
      on: 'watch',
      who: RUNA,
      when: [met, said('arnica.hello', 12), (world) => !needs(world) && !finished(BASKET)(world)],
      once: true,
    }),
    remark('arnica.radio', {
      on: 'jobs:paid',
      who: [RUNA, 'dagny', RUNA, 'dagny', RUNA],
      when: [own],
      once: true,
      after: 9,
    }),
    remark('arnica.again', {
      on: 'flight:touchdown',
      who: RUNA,
      ways: 5,
      when: [met, finished(BASKET), said('arnica.radio', 120)],
      after: 6,
      urgency: 'chat',
    }),
  ],
});
