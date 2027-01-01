import {
  approach,
  headingToQuat,
  mulQ,
  quat,
  smoothstep,
  type Quat,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { engage, findPerson, ROLLS, type PersonData } from '#features/people/api.ts';
import { inStock, putBy } from '#features/stock/api.ts';
import { DRUM, DRUMS, Oil, OIL, TOWN, type Rolling } from './api.ts';
import { HALF, onRails, raised, ROUND } from './town.ts';
import { headingOn, longOf, off, spotOn, toward } from './way.ts';

/** Who has asked them. */
export const BY = 'oil';

/** Seconds to tip a drum over and to let it down on its side. */
const TIPS = 2.1;
/** m/s behind a drum on the flat, up the ramp, and what it still has when it reaches the others. */
const PACE = { flat: 1.05, ramp: 0.6, end: 0.42 } as const;
/** How soon it gets going, and how soon it slows down on its own, m/s2. */
const GAINS = 0.7;
const LOSES = 0.16;
/** So far up on the rails it gets its last push, metres. */
const PUSHED = 0.45;
/** From their feet to the middle of a drum that stands before them, metres, and how high its rim is. */
export const REACH = 0.62;
const RIM = 0.9;
/** How far they go to the side with it while it comes down. */
const STEPS = 0.42;

const upright = (lies: number): number => Math.PI / 2 - (Math.PI / 2) * smoothstep(0, 1, lies);

const turnAbout = (axis: 'x' | 'z', angle: number): Quat => {
  const s = Math.sin(angle / 2);
  return quat(axis === 'x' ? s : 0, 0, axis === 'z' ? s : 0, Math.cos(angle / 2));
};
/** Where the middle of a drum is, and how it lies: like `drum-0` in assets/places/oil.py, whose lid is on the +x side. */
export const drumAt = (world: World, r: Rolling): { p: Vec3; q: Quat } => {
  const ground = world.use(Ground);
  const heading = headingOn(r.way, r.at);
  const up = upright(r.lies);
  const at = spotOn(r.way, r.at);
  let { x, z } = at;
  let high = ROUND + raised(world, at);
  if (r.lies < 1) {
    // Over its lower rim, to the left of where it will go.
    const out = ROUND - ROUND * Math.sin(up) + HALF * Math.cos(up);
    ({ x, z } = off(r.stood, heading, 0, -out));
    high = ROUND * Math.cos(up) + HALF * Math.sin(up);
  }
  return {
    p: { x, y: ground.height(x, z) + high, z },
    q: lying(heading, r.turned + r.at / ROUND, up),
  };
};
/** One that rolls that way, or did. `up` is how far its lid is from level, radians. */
export const lying = (heading: number, turned: number, up = 0): Quat => {
  const q = mulQ(headingToQuat(heading + Math.PI), turnAbout('z', up));
  return mulQ(q, turnAbout('x', turned));
};

/** Whoever is at a drum, and what they do with it. */
const handAt = (world: World, drum: number): { who: string; does: string } | undefined => {
  for (const [who, h] of Object.entries(world.state(Oil).crew))
    if (h.drum === drum) return { who, does: h.does };
  return undefined;
};

/** With both hands on its rim, and a step to the side when it goes over. */
const tip = (p: PersonData, r: Rolling, dt: number): void => {
  const size = p.size ?? 1;
  const heading = headingOn(r.way, 0);
  r.lies = Math.min(1, r.lies + dt / TIPS);
  const gone = smoothstep(0.1, 1, r.lies);
  Object.assign(p, off(r.stood, heading, -REACH * size, -STEPS * gone));
  p.heading = heading;
  p.works = { does: 'lift', high: RIM - 0.4 * gone, until: Infinity };
};
/** Bent over it, and always right behind it. */
const push = (p: PersonData, r: Rolling, dt: number): void => {
  const left = longOf(r.way) - r.at - onRails(r.place);
  const steep = left < 0.75 && left > -PUSHED;
  r.pace = approach(r.pace, steep ? PACE.ramp : PACE.flat, GAINS * dt);
  r.at += r.pace * dt;
  const behind = spotOn(r.way, r.at - ROLLS * (p.size ?? 1));
  const middle = spotOn(r.way, r.at);
  Object.assign(p, behind);
  p.heading = toward(behind, middle);
  p.works = { does: 'roll', high: 2 * ROUND, turned: r.at / ROUND, until: Infinity };
  if (left < -PUSHED) r.free = true;
};

/** Everything that rolls, every tick. */
export const roll = (world: World, dt: number): void => {
  const s = world.state(Oil);
  for (const r of s.rolls) {
    const by = handAt(world, r.drum);
    const p = by && findPerson(world, by.who);
    if (p?.busy === BY && by?.does === 'tips') tip(p, r, dt);
    if (p?.busy === BY && by?.does === 'rolls' && !r.free) push(p, r, dt);
    if (!r.free) continue;
    r.pace = Math.max(PACE.end, r.pace - LOSES * dt);
    r.at += r.pace * dt;
    // It stops at the end of the rack, or at the one before it.
    if (r.at < longOf(r.way) || r.place > s.rack.length) continue;
    s.rolls = s.rolls.filter((q) => q !== r);
    lay(world, r.drum, r.turned + longOf(r.way) / ROUND);
  }
};
/** It is in its place, and what is in it belongs to the town. */
export const lay = (world: World, drum: number, turned: number): void => {
  const { rack } = world.state(Oil);
  rack.push({ drum, turned });
  putBy(world, TOWN, OIL, DRUM);
  world.emit('oil:racked', { count: rack.length });
};

/** There are as many in the rack as the town has oil for. An empty one goes only while nobody looks. */
export const shelve = (world: World, hidden: boolean): void => {
  const s = world.state(Oil);
  if (s.rolls.length > 0 || (s.unload && !s.unload.over)) return;
  const there = Math.min(DRUMS, Math.ceil(inStock(world, TOWN, OIL) / DRUM - 1e-6));
  if (there > 0) s.built = true;
  // The one with the tap is the last that was rolled there, and is used up first.
  if (hidden) s.rack.splice(there);
  for (let drum = 0; s.rack.length < there; drum++)
    if (!s.rack.some((d) => d.drum === drum)) s.rack.push({ drum, turned: 0 });
};

export const hired = (world: World, who: string): PersonData | undefined => engage(world, who, BY);
