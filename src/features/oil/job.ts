import type { World } from '#kernel/index.ts';
import { between, hoursTo } from '#features/clock/api.ts';
import { standing } from '#features/factions/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { GIVEN, type Job, type JobType, type Objective, type SlipLine } from '#features/jobs/api.ts';
import { HOME } from '#features/outfit/api.ts';
import { playerAt, PLACES } from '#features/places/api.ts';
import { hanging, HOVERS, rigging } from '#features/rig/api.ts';
import { DRUM, DRUMS, LIGHT, Oil, TOWN } from './api.ts';
import { due, hang, inCamp, inCampBy, postOf, restock } from './camp.ts';
import { unload } from './crew.ts';
import { loose, netOf, whole, type Net } from './net.ts';
import { squareAt } from './town.ts';
import { far } from './way.ts';

/** Money for each drum that has something in it when it gets there, and for the middle of the cloth. */
const [EACH, MIDDLE] = [90, 60];
/** Metres from there that are still the middle, and from where they would still roll the drums to the rack. */
export const RING = 1.3;
const REACH = 46;
/** On a roof nobody gets at it. */
const LEVEL = 1.2;
/** Late enough to light lamps soon, and early enough to see a tablecloth. */
const [EARLY, LATE] = [15.8, 17.7];
const HOURS = between(EARLY, LATE);
/** So long it has to stand somewhere before it is lost there, seconds. */
const SETTLES = 1.5;
/** Within so many metres of the town the marker leads to its pad, and home from further away. */
const ABOUT = 420;

const open = (world: World): boolean => due(world) && HOURS(world) && inCampBy(world);
const given = ({ data }: Job): { drums: number; off: number } => ({
  drums: typeof data.drums === 'number' ? data.drums : 0,
  off: typeof data.off === 'number' ? data.off : Infinity,
});

/** It stands where people could get at it. */
const within = (world: World, { body: { p } }: Net): boolean =>
  far(p, squareAt(world)) < REACH && p.y - world.use(Ground).height(p.x, p.z) < LEVEL;

const goHome = (world: World, text: string): Objective => {
  const { name, x, z } = world.define(PLACES, HOME);
  return { text, params: { place: name }, target: { x, z, land: true } };
};

export const oilJob: JobType = {
  make(world) {
    if (!open(world)) return undefined;
    const k = 1 + 0.25 * Math.max(0, standing(world, TOWN));
    const each = Math.round((EACH * k) / 5) * 5;
    return {
      about: LIGHT,
      client: TOWN,
      asks: 'casper.name',
      title: 'oil.title',
      brief: 'oil.brief',
      params: { each },
      to: 'oil-square',
      pay: each * DRUMS,
      bonus: MIDDLE,
      terms: { text: 'oil.terms', params: { each, middle: MIDDLE } },
      facts: [
        { label: 'haul.fact.load', lines: [{ text: 'oil.fact.load', params: { kg: DRUMS * DRUM + 18 } }] },
        { label: 'haul.fact.to', lines: [{ text: 'oil.square' }] },
        { label: 'haul.fact.risk', lines: [{ text: 'oil.fact.risk' }] },
      ],
      stage: 'hook',
      data: {},
    };
  },
  presses: (world) => (open(world) ? [{ about: LIGHT, hours: hoursTo(world, LATE) }] : []),
  stands: between(EARLY, LATE + 0.4),

  prepare: restock,
  begin(world) {
    const s = world.state(Oil);
    Object.assign(s, { rack: [], rolls: [], crew: {}, unload: null, built: true, cloth: true });
  },

  step(world, job) {
    if (job.stage === GIVEN) return counted(world) ? 'done' : undefined;
    const n = netOf(world);
    if (!n || whole(n.slung) === 0) return 'failed';
    if (n.slung.craft !== null && n.slung.craft === playerCraft(world)?.entity) job.stage = 'fly';
    if (!loose(n)) return undefined;
    if (inCamp(world, n.body.p)) job.stage = 'hook';
    else if (n.slung.stood > SETTLES) {
      if (!within(world, n)) return 'failed';
      const off = far(n.body.p, squareAt(world));
      const drums = whole(n.slung);
      Object.assign(job.data, { drums, off });
      job.stage = GIVEN;
      unload(world, n, drums);
      world.emit('oil:set', { drums, off });
    }
    return undefined;
  },

  objective(world, job) {
    const n = netOf(world);
    const you = playerAt(world);
    if (!you) return undefined;
    if (job.stage === GIVEN || !n) {
      const { name, x, z } = world.define(PLACES, TOWN);
      if (far(you, { x, z }) > ABOUT) return goHome(world, 'oil.goal.home');
      return { text: 'oil.goal.watch', params: { place: name }, target: { x, z, land: true } };
    }
    if (job.stage === 'hook') {
      if (!inCamp(world, n.body.p)) return goHome(world, 'oil.goal.back');
      const task = rigging(world, n.entity);
      const on = task ? hanging(task) : 0;
      const { x, z } = postOf(world, n);
      return {
        text: 'oil.goal.hover',
        params: { who: 'dagny.name' },
        target: { x, z, hover: HOVERS },
        ...(on > 0 && { progress: on }),
      };
    }
    const { x, z } = squareAt(world);
    const down = !n.slung.up && far(n.body.p, { x, z }) < REACH;
    return { text: down ? 'oil.goal.let' : 'oil.goal.fly', target: { x, z, set: true } };
  },

  slip(_, job) {
    const { drums, off } = given(job);
    const each = job.pay / DRUMS;
    const middle: SlipLine[] = off <= RING ? [{ text: 'oil.slip.middle', amount: job.bonus }] : [];
    return [{ text: 'oil.slip.drums', params: { n: drums, each }, amount: drums * each }, ...middle];
  },
  end(world) {
    hang(world, false);
  },
};

/** You are down somewhere where one can put money on a table. In the town they want to see them lie in the rack first. */
const counted = (world: World): boolean => {
  const you = playerAt(world);
  if (!you?.craft.read.landed || you.place === undefined) return false;
  const { unload: u, rolls } = world.state(Oil);
  return you.place !== TOWN || !u || (u.left.length === 0 && rolls.length === 0);
};
