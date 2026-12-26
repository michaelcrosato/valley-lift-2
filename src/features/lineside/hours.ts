import type { World } from '#kernel/index.ts';
import { HOUR, hourOf, hoursAt } from '#features/clock/api.ts';
import { workingOn } from '#features/jobs/api.ts';
import { ARMS } from '#features/narrows/api.ts';
import { engage, type PersonData } from '#features/people/api.ts';
import { join, raise, seeTo, Telegraph } from '#features/telegraph/api.ts';
import { Lineside, type LinesideData } from './api.ts';
import { LAST_ARM } from './bridge.ts';
import { BED, campNear, hearthOf, inCamp, SEAT, TURNED } from './camp.ts';
import { pushing } from './cart.ts';
import { roadAt } from './road.ts';
import { AT_ARM, AT_POLE, FROM_GROUND, NEW_POLE, vigour } from './steps.ts';
import { FIRST, stopAt } from './stops.ts';
import { BOX, fedToday, SUPPER } from './supper.ts';
import { barOf, going, HE, inBed, inHours, left, todo, WORKS, type Task } from './work.ts';

/** Seconds he needs for something, with the way to it. */
const lasts = (world: World, s: LinesideData, { pole }: Task): number => {
  if (pole === null) return AT_ARM;
  const { line, raised, up } = world.use(Telegraph);
  const { s: to, leg } = stopAt(world, pole);
  const ground = !leg || (up[leg.span]! & (1 << leg.wire)) === 0;
  const broken = line.poles[pole]!.broken && raised[pole]! < 1;
  return pushing(Math.abs(to - s.cart!.s)) + AT_POLE + (broken ? NEW_POLE : 0) + (ground ? FROM_GROUND : 0);
};
/** And there it is, done. */
const finish = (world: World, s: LinesideData, { arm, pole }: Task): void => {
  if (pole === null) {
    s.strung[arm - 1] = true;
    return;
  }
  const t = world.use(Telegraph);
  const { s: at, off, leg } = stopAt(world, pole);
  s.cart!.s = at;
  s.cart!.off = off;
  if (t.line.poles[pole]!.broken) raise(world, pole, 1);
  if (leg) join(world, leg.span, leg.wire, leg.pole);
  else s.strung[LAST_ARM] = true;
  if (!t.seen[pole]) s.poles++;
  seeTo(world, pole);
};

/** He is free, and stands or sits where he would at this hour. */
const settle = (world: World, s: LinesideData, p: PersonData): void => {
  const cart = s.cart!;
  const hour = hourOf(world);
  const works = inHours(hour) && todo(world) !== undefined;
  s.since = world.time;
  s.arm = s.pole = null;
  s.held = s.told = s.down = false;
  Object.assign(p, { way: [], works: null, hand: null, climbs: null, y: null, push: false, rests: null });
  p.holds = p.lamp = null;
  p.beacon = false;
  s.stool = !works;
  s.eats = null;
  const put = (at: { readonly x: number; readonly z: number }, heading: number): void => {
    Object.assign(p, { x: at.x, z: at.z, x0: at.x, z0: at.z, heading, face: heading });
  };
  if (works) {
    s.does = 'thinks';
    s.camp = s.hearth = null;
    s.pitched = false;
    if (s.box) s.pots++;
    s.box = null;
    if (s.poles === 0) {
      const { stand } = ARMS.far[s.strung.indexOf(false)] ?? ARMS.far[0]!;
      put(stand, stand.heading);
      p.y = stand.y;
    } else put(barOf(s), cart.heading);
    return;
  }
  if (!s.pitched) s.camp = campNear(world, cart.s, -Math.sign(cart.off));
  const camp = s.camp!;
  s.pitched = true;
  s.hearth = hearthOf(camp);
  Object.assign(cart, camp.cart);
  // Nothing is left of his supper but the pot.
  const ate = fedToday(world, s) && s.fed!.spoons > 0;
  s.box = ate ? { ...inCamp(camp, BOX), heading: camp.heading, left: 0, open: false } : null;
  const late = inBed(hour);
  s.does = late ? 'sleeps' : 'rests';
  p.rests = late ? 'lies' : 'sits';
  put(inCamp(camp, late ? BED : SEAT), camp.heading + TURNED);
};

/** When he can begin with something at the earliest: at once, or in the morning. In hours, like `hoursAt`. */
export const begins = (t: number): number => {
  const day = Math.floor(t / 24) * 24;
  const [from, to] = WORKS;
  return t - day < from ? day + from : t - day < to ? t : day + 24 + from;
};

/** So many hours went by at once. He has done what he does in them. */
export const catchUp = (world: World, hours: number): void => {
  const s = world.state(Lineside);
  const p = s.cart && going(world) ? engage(world, HE, 'lineside') : undefined;
  if (!s.cart || !p) return;
  const end = hoursAt(world);
  const were = s.poles;
  // Whoever has been promised soup stays where he is.
  for (let t = end - hours; !workingOn(SUPPER)(world);) {
    const task = todo(world);
    if (!task) break;
    t = begins(t);
    t += lasts(world, s, task) / vigour(world, s, t) / HOUR;
    if (t > end) break;
    // He has packed up for that, and does not come back to where he slept.
    s.pitched = false;
    s.camp = null;
    finish(world, s, task);
  }
  settle(world, s, p);
  if (s.poles > were) world.emit('lineside:went', { poles: s.poles - were, left: left(world) });
};
/** The cart stands where the man left it who had it before, not far from the first pole. */
export const findCart = (world: World): void => {
  const s = world.state(Lineside);
  if (s.cart) return;
  const { s: at, off } = stopAt(world, FIRST);
  s.cart = { s: at, off, heading: roadAt(at).heading, rolled: 0 };
};
