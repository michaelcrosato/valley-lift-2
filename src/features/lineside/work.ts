import { clamp, smoothstep, wrapAngle, type Vec3, type World } from '#kernel/index.ts';
import { hourOf } from '#features/clock/api.ts';
import { Craft, washOn } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { finished } from '#features/jobs/api.ts';
import { ARMS, ROAD } from '#features/narrows/api.ts';
import {
  engage,
  findPerson,
  halt,
  RUNG,
  WALK,
  walkTo,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { fallen, join, raise, seeTo, Telegraph, tiltOf } from '#features/telegraph/api.ts';
import { WIRE } from '#features/wire/api.ts';
import { Lineside, type Camp, type Does, type LinesideData } from './api.ts';
import { LAST_ARM } from './bridge.ts';
import { BED, BEFORE, campNear, hearthOf, inCamp, LIGHTS, PITCHES, TURNED } from './camp.ts';
import { BAR, beCart, besideCart, blocked, cartAt, there } from './cart.ts';
import { alongRoad, roadAt } from './road.ts';
import { isDone, shareOf } from './steps.ts';
import { FIRST, stopAt, toPin, wayOut, type Stop } from './stops.ts';

export const HE = 'emil';
const BY = 'lineside';

/** He begins no pole before and after these hours, and sits by his fire until it is this late. */
export const WORKS = [6.9, 16.6] as const;
const STAYS_UP = 21;
/** Rain that is harder than this he waits for to be over, if he stands on the ground anyway. */
const HEAVY = 0.35;
/** Wind from a rotor in which nobody can work, m/s. */
const BLOWN = 6;
/** The strip of cloth goes on so many rungs below where he joins the wire. */
export const BELOW = 3;
/** The hub of a rotor is that far above the middle of its helicopter. */
const HUB = 1.75;

const far = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.z - b.z);
const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.2;
const send = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace: number,
): boolean => {
  if (arrived(p, to)) {
    halt(p, to.heading ?? null);
    return true;
  }
  if (far(p.way.at(-1) ?? p, to) > 0.12) walkTo(world, p, to, pace);
  return false;
};

/** The same, for something that takes its time once he is there. */
const ready = (
  world: World,
  s: LinesideData,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace = WALK,
): boolean => {
  if (send(world, p, to, pace)) return true;
  s.since = world.time;
  return false;
};

/** Both halves of the ladder. */
const LADDER: NonNullable<PersonData['holds']> = {
  ...{ kind: 'ladder', mass: 17, fragile: 0, condition: 1, shouldered: true },
};
/** The tarpaulin, its sticks and his stool. */
const BUNDLE: NonNullable<PersonData['holds']> = { kind: 'bundle', mass: 13, fragile: 0, condition: 1 };
/** He has turned round far enough. */
const faces = ({ heading }: PersonData, to: number): boolean => Math.abs(wrapAngle(to - heading)) < 0.06;

/** He is on the far bank with nothing to do but this. */
export const going = (world: World): boolean => {
  const p = findPerson(world, HE);
  return p !== undefined && finished(WIRE)(world) && !('place' in p.lives) && p.aboard === null;
};
export const inHours = (hour: number): boolean => hour >= WORKS[0] && hour < WORKS[1];

/** What there is to do: a wire that has come down again, or the next that is not joined to the last. */
export type Task =
  { readonly arm: number; readonly pole: null } | { readonly arm: null; readonly pole: number };
export const todo = (world: World): Task | undefined => {
  const way = wayOut(world);
  const { seen } = world.use(Telegraph);
  const down = fallen(world);
  const back = way.find((l) => down.some((w) => w.span === l.span && w.wire === l.wire));
  if (back) return { arm: null, pole: back.pole };
  const arm = world.state(Lineside).strung.indexOf(false);
  if (arm >= 0 && arm < LAST_ARM) return { arm: arm + 1, pole: null };
  if (arm === LAST_ARM || !seen[FIRST]) return { arm: null, pole: FIRST };
  const next = way.find((l) => !seen[l.pole]);
  return next && { arm: null, pole: next.pole };
};
/** How many poles he still has before him. */
export const left = (world: World): number => {
  const { seen } = world.use(Telegraph);
  return [FIRST, ...wayOut(world).map((l) => l.pole)].filter((i) => !seen[i]).length;
};

/** Everything lies ready by the time he comes for it: a young spruce with its bark off beside every broken pole. */
const READY = 1e-4;
export const layPoles = (world: World): void => {
  const { line, raised } = world.use(Telegraph);
  for (const i of [FIRST, ...wayOut(world).map((l) => l.pole)])
    if (line.poles[i]!.broken && raised[i] === 0) raise(world, i, READY);
};
/**
 * How he raises one. He stands beside it near its top end, picks that up out of the grass, gets under it, and walks towards
 * the stump with his hands above his head until it stands upright.
 */
const LIFTS = { from: 6.3, to: 0.45, beside: 0.38, picks: 3, walks: 10.2, high: 1.8 } as const;
export interface Raising extends Point {
  readonly heading: number;
  /** How high his hands are above the ground, and how far up the pole is. */
  readonly high: number;
  readonly share: number;
}
export const raising = (world: World, pole: number, time: number): Raising => {
  const t = world.use(Telegraph);
  const p = t.line.poles[pole]!;
  const ground = world.use(Ground);
  const height = (x: number, z: number): number => ground.height(x, z);
  const { from, to, beside, picks, walks, high } = LIFTS;
  const away = from + (to - from) * clamp((time - picks) / walks, 0, 1);
  // He comes from the road, and stands on that side of it at first.
  const [c, s] = [Math.cos(p.turn), Math.sin(p.turn)];
  const road = stopAt(world, pole);
  const cart = roadAt(road.s, road.off);
  const side = (cart.x - p.x) * c - (cart.z - p.z) * s < 0 ? -1 : 1;
  const under = smoothstep(0.45 * picks, 0.95 * picks, time);
  const aside = side * beside * (1 - under);
  const at = { x: p.x + s * away + c * aside, z: p.z + c * away - s * aside };
  const below = ground.height(at.x, at.z) - p.y;
  const lies = tiltOf(p, 0, height);
  const low = Math.tan(Math.PI / 2 - lies) * away - below;
  const hands = low + (high - low) * smoothstep(0, picks, time);
  const tilt = Math.min(lies, Math.PI / 2 - Math.atan2(below + hands, away));
  const last = smoothstep(picks + walks, picks + walks + 1.8, time);
  return {
    ...at,
    heading: wrapAngle(-p.turn - (side * (1 - under) * Math.PI) / 2),
    high: hands - 0.35 * last,
    share: 1 - (tilt * (1 - last)) / lies,
  };
};

/** How hard rotors blow on him, m/s. */
const gust = (world: World, { x, y, z }: Vec3): number => {
  let most = 0;
  for (const [, c, b] of world.query(Craft, Body))
    most = Math.max(most, washOn(c.read.blow, (b.p.x - x) ** 2 + (b.p.z - z) ** 2, b.p.y + HUB - y));
  return most;
};

/** What he does once he has put everything down and looks about. */
const next = (world: World, s: LinesideData): Does => {
  const task = inHours(hourOf(world)) ? todo(world) : undefined;
  if (!task) {
    if (s.pitched) return 'settles';
    const { off } = alongRoad(stopAt(world, s.pole ?? FIRST).ladder.foot);
    s.camp ??= campNear(world, s.cart!.s, off < 0 ? 1 : -1);
    s.arm = s.pole = null;
    return 'comes';
  }
  if (s.pitched) return s.stool ? 'folds' : 'packs';
  s.camp = null;
  s.told = false;
  s.arm = task.arm;
  s.pole = task.pole;
  if (task.pole === null) return 'walks';
  const metres = Math.abs(stopAt(world, task.pole).s - s.cart!.s);
  if (world.use(Telegraph).seen[task.pole])
    world.emit('lineside:back', { pole: task.pole, metres: Math.round(metres) });
  return 'comes';
};

const pitchesAt = (camp: Camp): Point & { readonly heading: number } => ({
  ...inCamp(camp, PITCHES),
  heading: camp.heading + Math.PI / 2,
});

/** Where his cart has to go now. */
export const goal = (world: World, { camp, pole }: LinesideData): Pick<Stop, 's' | 'off'> | undefined =>
  camp ? camp.cart : pole !== null ? stopAt(world, pole) : undefined;

const step = (world: World, s: LinesideData, p: PersonData): Does | undefined => {
  const { does } = s;
  const cart = s.cart!;
  switch (does) {
    case 'thinks':
      return next(world, s);

    case 'walks':
      return send(world, p, ARMS.far[s.arm!]!.stand, WALK) ? 'pulls' : undefined;
    case 'pulls':
    case 'ties': {
      const high = ARMS.far[s.arm!]!.at.y - ROAD;
      p.works ??= { does: does === 'pulls' ? 'haul' : 'twist', high, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      if (does === 'pulls') {
        s.strung[s.arm! - 1] = true;
        return 'ties';
      }
      if (s.arm === 1) world.emit('lineside:begun', { arms: LAST_ARM });
      s.arm = null;
      return 'thinks';
    }

    case 'comes': {
      const to = goal(world, s);
      if (!to) return 'thinks';
      if (!there(cart, to)) return send(world, p, barOf(s), WALK) ? 'rolls' : undefined;
      break;
    }
    case 'rolls': {
      const to = goal(world, s);
      if (!to) return 'thinks';
      if (!there(cart, to)) {
        const stopped = blocked(world, cart, to);
        if (stopped && !s.told) {
          s.told = true;
          world.emit('lineside:waits', { pole: s.pole });
        }
        p.push = !stopped && !s.held;
        if (stopped) s.held = true;
        return undefined;
      }
      p.push = false;
      break;
    }

    case 'goes':
      return send(world, p, raising(world, s.pole!, 0), WALK) ? 'raises' : undefined;
    case 'raises':
      if (!isDone(world, s)) return undefined;
      p.works = null;
      return 'binds';
    case 'binds':
      p.works ??= { does: 'twist', high: 1.12, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      raise(world, s.pole!, 1);
      return 'fetches';

    case 'fetches':
      return send(world, p, besideCart(cart, stopAt(world, s.pole!).ladder.stand), WALK)
        ? 'takes'
        : undefined;
    case 'takes': {
      // He gets hold of it, turns, and has it on his shoulder.
      if (shareOf(world, s) > 0.4) p.face = besideCart(cart, p).along;
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.holds = LADDER;
      return 'brings';
    }
    case 'brings': {
      const { back, heading } = stopAt(world, s.pole!).ladder;
      if (!send(world, p, { ...back, heading }, WALK * 0.78) || !faces(p, heading)) return undefined;
      p.holds = null;
      return 'leans';
    }
    case 'leans':
      return isDone(world, s) ? 'slides' : undefined;
    case 'slides':
      if (!isDone(world, s)) return undefined;
      p.works = null;
      return 'climbs';

    case 'climbs': {
      const { ladder, leg } = stopAt(world, s.pole!);
      if (p.climbs === null || p.climbs < ladder.most) return undefined;
      p.face = toPin(ladder);
      const { up } = world.use(Telegraph);
      s.down = leg ? (up[leg.span]! & (1 << leg.wire)) === 0 : !s.strung[LAST_ARM];
      return s.down ? 'hauls' : 'twists';
    }
    case 'hauls':
    case 'twists': {
      const { ladder, leg } = stopAt(world, s.pole!);
      if (s.held) {
        p.works = null;
        return undefined;
      }
      if (!p.works) {
        const high = ladder.pin.y - (p.y ?? 0);
        p.works = { does: does === 'hauls' ? 'haul' : 'twist', high, until: Infinity };
        // Hand over hand, up from the grass.
        if (does === 'hauls' && leg) join(world, leg.span, leg.wire, leg.pole);
      }
      if (!isDone(world, s)) return undefined;
      p.works = null;
      if (does === 'hauls') {
        if (!leg) s.strung[LAST_ARM] = true;
        return 'twists';
      }
      if (leg && !s.down) join(world, leg.span, leg.wire, leg.pole);
      p.face = ladder.heading;
      return world.use(Telegraph).seen[s.pole!] ? 'descends' : 'steps';
    }
    case 'steps':
      return p.climbs !== null && p.climbs <= stopAt(world, s.pole!).ladder.most - BELOW * RUNG + 1e-6
        ? 'marks'
        : undefined;
    case 'marks': {
      if (!isDone(world, s)) return undefined;
      p.works = null;
      const pole = s.pole!;
      seeTo(world, pole);
      s.poles++;
      const { broken } = world.use(Telegraph).line.poles[pole]!;
      world.emit('lineside:pole', { pole, count: s.poles, left: left(world), new: broken });
      return 'descends';
    }
    case 'descends':
      return p.climbs === null ? 'lowers' : undefined;

    case 'lowers': {
      const { stand, heading } = stopAt(world, s.pole!).ladder;
      return ready(world, s, p, { ...stand, heading }, WALK * 0.7) && isDone(world, s) ? 'lifts' : undefined;
    }
    case 'lifts':
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.holds = LADDER;
      return 'returns';
    case 'returns': {
      const { x, z, along } = besideCart(cart, p);
      if (!send(world, p, { x, z, heading: along }, WALK * 0.78) || !faces(p, along)) return undefined;
      p.holds = null;
      return 'stows';
    }
    case 'stows':
      if (shareOf(world, s) > 0.3) p.face = besideCart(cart, p).heading;
      if (!isDone(world, s)) return undefined;
      p.works = null;
      return 'thinks';

    case 'unloads':
      if (!ready(world, s, p, besideCart(cart, s.camp!))) return undefined;
      p.works ??= { does: 'lift', high: 0.9, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.holds = BUNDLE;
      return 'pitches';
    case 'pitches':
      if (!ready(world, s, p, pitchesAt(s.camp!), WALK * 0.85)) return undefined;
      p.holds = null;
      p.works ??= { does: 'haul', high: 1.35, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      s.pitched = true;
      s.hearth = null;
      return 'lights';
    case 'lights':
      if (!ready(world, s, p, { ...inCamp(s.camp!, LIGHTS), heading: s.camp!.heading + 0.35 }))
        return undefined;
      s.hearth ??= hearthOf(s.camp!);
      p.works ??= { does: 'lift', high: 0.3, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      world.emit('lineside:camp', { left: left(world) });
      return 'opens';
    case 'opens':
    case 'folds': {
      const heading = wrapAngle(s.camp!.heading + TURNED + Math.PI);
      if (!ready(world, s, p, { ...inCamp(s.camp!, BEFORE), heading }) || !faces(p, heading)) {
        s.since = world.time;
        return undefined;
      }
      if (does === 'opens') s.stool = true;
      p.works ??= { does: 'lift', high: 0.5, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      if (does === 'opens') return 'settles';
      s.stool = false;
      return 'packs';
    }
    case 'settles': {
      const heading = wrapAngle(s.camp!.heading + TURNED);
      return send(world, p, { ...inCamp(s.camp!, BEFORE), heading }, WALK) && faces(p, heading)
        ? 'rests'
        : undefined;
    }
    case 'rests': {
      const h = hourOf(world);
      if (inHours(h) && todo(world)) {
        p.rests = null;
        return 'folds';
      }
      p.rests = 'sits';
      if (h < STAYS_UP && h >= WORKS[0] - 0.3) return undefined;
      p.rests = null;
      return 'beds';
    }
    case 'beds':
      return send(world, p, inCamp(s.camp!, BED), WALK * 0.7) ? 'sleeps' : undefined;
    case 'sleeps': {
      const h = hourOf(world);
      const late = h >= STAYS_UP || h < WORKS[0] - 0.3;
      p.rests = late ? 'lies' : null;
      return late ? undefined : 'settles';
    }
    case 'packs':
      if (!ready(world, s, p, pitchesAt(s.camp!))) return undefined;
      p.works ??= { does: 'drape', high: 1.2, until: Infinity };
      if (!isDone(world, s)) return undefined;
      p.works = null;
      p.holds = BUNDLE;
      s.pitched = false;
      return 'loads';
    case 'loads':
      if (!ready(world, s, p, besideCart(cart, s.camp!), WALK * 0.85) || !isDone(world, s)) return undefined;
      p.holds = null;
      s.camp = null;
      return 'thinks';
  }
  // The cart is where it should be.
  if (s.camp) return 'unloads';
  const { line, raised } = world.use(Telegraph);
  return line.poles[s.pole!]!.broken && raised[s.pole!]! < 1 ? 'goes' : 'fetches';
};

/** Where he stands to push it. */
export const barOf = ({ cart }: LinesideData): Point & { readonly heading: number } => {
  const at = cartAt(cart!);
  return { ...beCart(cart!, BAR), heading: at.heading };
};

/** On the ground with nothing in his hands, he can wait until the rain is over. */
const CAN_WAIT: readonly Does[] = ['thinks', 'walks', 'comes', 'rolls', 'goes', 'fetches'];

export const work = (world: World): void => {
  const s = world.state(Lineside);
  if (!s.cart || !going(world)) return;
  const p = engage(world, HE, BY);
  if (!p) return;
  const y = p.y ?? world.use(Ground).height(p.x, p.z);
  const blown = gust(world, { x: p.x, y: y + 1, z: p.z }) > BLOWN;
  s.held = blown;
  if (blown && !s.told && s.does !== 'rests' && s.does !== 'sleeps') {
    s.told = true;
    world.emit('lineside:blown', { up: p.climbs !== null });
  }
  if (CAN_WAIT.includes(s.does) && rainAt(world, p.x, p.z) > HEAVY) {
    p.push = false;
    halt(p, p.face);
    s.held = true;
    return;
  }
  const does = step(world, s, p);
  if (!does) return;
  s.does = does;
  s.since = world.time;
};
