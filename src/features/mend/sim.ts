import { add3, defineSim, quatToHeading, rotate3, vec3, wrapAngle, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { SIGHTS } from '#features/camera/api.ts';
import '#features/clock/api.ts';
import { AIRFRAMES, Craft, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { book } from '#features/outfit/api.ts';
import { engage, findPerson, halt, HURRY, letGo, walkTo } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { placeAt, playerAt, PLACES } from '#features/places/api.ts';
import { FINE, Mend, PRICE, type Job } from './api.ts';

const BY = 'mend';
/** How much better each blow makes it. The swearing helps too. */
const BLOW = 0.028;
/** Blows at one panel before they try the next. */
const ROUND = 7;
/** Nobody reaches under blades that turn faster than this, radians a second. */
const SLOW = 9;

/** It stands, and nobody is about to pull it into the air. */
const quiet = (c: CraftData): boolean =>
  c.read.landed && !c.wrecked && (c.engine === 'off' || c.engine === 'stopping');

const stop = (world: World, whole: boolean): void => {
  const s = world.state(Mend);
  const { job } = s;
  if (!job) return;
  s.job = null;
  letGo(world, job.who, BY);
  const mended = Math.max(0, (world.get(job.craft, Craft)?.condition ?? job.was) - job.was);
  const cost = Math.round(mended * PRICE);
  book(world, -cost, 'mend.ledger');
  world.emit('mend:end', { craft: job.craft, who: job.who, whole, mended, cost });
};

/** Looks for something to mend. */
const look = (world: World): void => {
  const at = playerAt(world);
  if (!at?.place) return;
  const { craft, entity } = at;
  const who = world.define(PLACES, at.place).mends;
  const { panels } = world.define(AIRFRAMES, craft.airframe);
  if (who === undefined || !panels || craft.condition >= FINE) return;
  if (!quiet(craft) || craft.read.landedFor < 1.5) return;
  // Whoever is needed at the cart comes when the cart is done with.
  const p = engage(world, who, BY);
  if (!p) return;
  if (p.aboard) {
    letGo(world, who, BY);
    return;
  }
  p.hammer = 'carried';
  world.state(Mend).job = { craft: entity, who, was: craft.condition, panel: 0, blows: ROUND, next: 0 };
  world.emit('mend:begin', { craft: entity, who, condition: craft.condition });
};

/** Where somebody stands to get at the panel that is next. */
const standing = (world: World, job: Job): { x: number; z: number } | undefined => {
  const craft = world.get(job.craft, Craft);
  const body = world.get(job.craft, Body);
  const { panels = [] } = craft ? world.define(AIRFRAMES, craft.airframe) : {};
  const panel = panels[job.panel % panels.length];
  return body && panel
    ? fromSite({ x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) }, panel.from.x, panel.from.z)
    : undefined;
};

const work = (world: World): void => {
  const { job } = world.state(Mend);
  if (!job) {
    look(world);
    return;
  }
  const craft = world.get(job.craft, Craft);
  const body = world.get(job.craft, Body);
  const p = findPerson(world, job.who);
  if (!craft || !body || !p || !quiet(craft) || !placeAt(world, body.p.x, body.p.z)) {
    stop(world, false);
    return;
  }
  const { panels = [] } = world.define(AIRFRAMES, craft.airframe);
  const panel = panels[job.panel % panels.length]!;
  const stand = standing(world, job)!;
  if (Math.hypot(p.x - stand.x, p.z - stand.z) > 0.15) {
    p.hammer = 'carried';
    const end = p.way.at(-1);
    if (!end || Math.hypot(end.x - stand.x, end.z - stand.z) > 0.1) walkTo(world, p, stand, HURRY * 0.75);
    return;
  }
  const at = add3(vec3(), rotate3(vec3(), body.q, panel.at), body.p);
  const face = Math.atan2(at.x - p.x, p.z - at.z);
  halt(p, face);
  if (craft.rotor.speed > SLOW || Math.abs(wrapAngle(face - p.heading)) > 0.2) return;
  const { time } = world;
  const high = at.y - (p.y ?? world.use(Ground).height(p.x, p.z));
  // A look at it first. Then in short runs, as somebody hammers who has to see what it did.
  if (typeof p.hammer !== 'object' || !p.hammer) job.next = time + 0.9;
  else if (time >= job.next) {
    craft.condition = Math.min(1, craft.condition + BLOW);
    world.emit('mend:blow', { craft: job.craft, x: at.x, y: at.y, z: at.z });
    if (craft.condition >= 1) {
      stop(world, true);
      return;
    }
    job.blows--;
    if (job.blows === 0) {
      job.blows = ROUND;
      job.panel++;
      p.hammer = 'carried';
      return;
    }
    const pause = world.rng('mend').next() < 0.28 ? 0.7 + 0.6 * world.rng('mend').next() : 0;
    job.next = time + 0.4 + 0.07 * world.rng('mend').next() + pause;
  }
  p.hammer = { high, next: job.next };
};

/** A damaged helicopter is mended where somebody knows how, for as long as its engine is off. */
export default defineSim({
  id: 'mend',
  requires: ['flight', 'people', 'places', 'outfit', 'ground', 'clock'],
  states: [Mend],
  content: [
    SIGHTS.entry('mend', (world, craft) => {
      const { job } = world.state(Mend);
      return job?.craft === craft ? standing(world, job) : undefined;
    }),
  ],
  systems: [{ id: 'mend.work', phase: 'story', every: 0.05, run: work }],
  on: {
    // Nobody puts the hammer down because the pilot has fallen asleep.
    'clock:passed'(_, world) {
      if (!world.state(Mend).job) look(world);
      const { job } = world.state(Mend);
      const craft = job && world.get(job.craft, Craft);
      if (!craft) return;
      craft.condition = 1;
      stop(world, true);
    },
  },
});
