import { clamp01, type World } from '#kernel/index.ts';
import { between } from '#features/clock/api.ts';
import { Slung } from '#features/hook/api.ts';
import {
  GIVEN,
  idle,
  Jobs,
  jobOf,
  takeOn,
  type Job,
  type JobType,
  type NewJob,
  type Objective,
} from '#features/jobs/api.ts';
import { book, HOME, Outfit } from '#features/outfit/api.ts';
import { findPerson, spared } from '#features/people/api.ts';
import { PLACES, playerAt, standAt } from '#features/places/api.ts';
import { TABLE, Table, type Post } from './api.ts';
import { inCamp } from './camp.ts';
import { lies } from './porter.ts';
import { HE, inTown, lets, TIES, TOWN } from './stall.ts';

/** What Hedda asks for it, and what she asks when somebody says that this is a lot. */
export const PRICE = 170;
export const LESS = 150;
/** Dagny does not take presents. What she pays for a delivery, and for each leg that is still on it. */
const FEE = 40;
const LEG = 5;
/** When a stall is open. */
const HOURS = between(7.6, 17);
/** Metres across which somebody at a stall calls out to a helicopter, or from its door to the stall. */
const CALLS = 80;
/** Seconds you have to have been standing there before anybody sells you anything. */
const LOOKS = 6;

/** She can see that you have the money, and Casper has his hands free, or only his feet outside your door. */
export const sells = (world: World): boolean => {
  const s = world.state(Table);
  if (s.owner !== 'hedda' || s.at !== 'stands' || !HOURS(world)) return false;
  const { active, offer, slip } = world.state(Jobs);
  if (active || offer || slip || world.state(Outfit).money < PRICE) return false;
  const you = playerAt(world);
  if (you?.place !== TOWN || !you.craft.read.landed || you.craft.read.landedFor < LOOKS) return false;
  const he = findPerson(world, HE);
  return he !== undefined && spared(he) && Math.hypot(he.x - you.x, he.z - you.z) < CALLS;
};
/** What it is now, whatever you have heard about its legs. */
export const price = (world: World): number => (world.state(Table).told ? LESS : PRICE);

/** You said yes, and she has already put the money away. */
export const buys = (world: World, money: number): void => {
  const s = world.state(Table);
  if (s.owner !== 'hedda' || s.at !== 'stands' || !idle(world) || world.state(Outfit).money < money) return;
  book(world, -money, 'table.ledger');
  s.owner = 'you';
  const made = tableJob.make(world);
  if (made) takeOn(world, jobOf(world, TABLE, made));
};

/** Where it goes, in the axes of the camp: beside the pad, where the next helicopter does not mind it. */
const DOWN = { x: -8.6, z: 5.6, turn: 0 } as const;
export const down = (world: World): Post => standAt(world.define(PLACES, HOME), DOWN);

const landing = (world: World, text: string, id: string): Objective => {
  const { name, x, z } = world.define(PLACES, id);
  return { text, params: { place: name }, target: { x, z, land: true } };
};
/** It hangs on your hook, or it stands somewhere where Casper has nothing more to do with it. */
const underway = (world: World): boolean => {
  const s = world.state(Table);
  const slung = s.load === null ? undefined : world.get(s.load, Slung);
  const at = lies(world);
  return slung !== undefined && at !== undefined && (slung.craft !== null || !inTown(world, at));
};

export const tableJob: JobType = {
  make(world): NewJob | undefined {
    const s = world.state(Table);
    const at = lies(world);
    // It is yours already, but it is still in the town.
    if (s.owner !== 'you' || !at || !inTown(world, at) || s.hers.does !== 'waits') return undefined;
    return {
      about: TABLE,
      client: TOWN,
      asks: 'casper.name',
      title: 'table.title',
      brief: 'table.brief',
      params: { place: world.define(PLACES, HOME).name, pay: FEE },
      to: HOME,
      pay: FEE,
      bonus: 4 * LEG,
      facts: [
        { label: 'haul.fact.load', lines: [{ text: 'table.fact.load' }] },
        { label: 'haul.fact.to', lines: [{ text: world.define(PLACES, HOME).name }] },
        { label: 'haul.fact.risk', lines: [{ text: 'table.fact.risk' }] },
      ],
      stage: 'fetch',
      data: {},
    };
  },

  step(world, job: Job) {
    const s = world.state(Table);
    if (s.hers.does !== 'waits') {
      job.stage = GIVEN;
      const you = playerAt(world);
      return you?.craft.read.landed && you.place === HOME ? 'done' : undefined;
    }
    if (s.at === 'none') return 'failed';
    job.stage = underway(world) ? 'fly' : 'fetch';
    return undefined;
  },

  objective(world, job) {
    const s = world.state(Table);
    const you = playerAt(world);
    if (job.stage === GIVEN) return landing(world, 'table.goal.home', HOME);
    if (job.stage === 'fly') {
      const slung = s.load === null ? undefined : world.get(s.load, Slung);
      const at = lies(world);
      if (slung && !slung.up && at && !inTown(world, at)) {
        if (slung.craft !== null) return { text: 'table.goal.let' };
        // She does not go near it while a helicopter hangs over it.
        if (inCamp(world, at)) return landing(world, 'table.goal.home', HOME);
      }
      const { x, z } = down(world);
      return { text: 'table.goal.fly', target: { x, z, set: true } };
    }
    if (you?.place !== TOWN || !you.craft.read.landed) return landing(world, 'table.goal.fetch', TOWN);
    const { does, since } = s.his;
    if (does === 'ties') return { text: 'table.goal.ties', progress: clamp01((world.time - since) / TIES) };
    return { text: does === 'hooks' ? 'table.goal.hooks' : 'table.goal.rolls' };
  },

  slip(world, job) {
    const { leg } = world.state(Table);
    return [
      { text: 'table.slip.fee', amount: job.pay },
      { text: 'table.slip.legs', params: { n: leg ? 4 : 3 }, amount: (leg ? 4 : 3) * LEG },
    ];
  },
  end: lets,
};
