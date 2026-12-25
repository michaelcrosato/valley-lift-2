import type { Entity, World } from '#kernel/index.ts';
import { Hold, takeOut } from '#features/cargo/api.ts';
import { cover, renew } from '#features/countryside/api.ts';
import { dayOf } from '#features/clock/api.ts';
import { AIRFRAMES, type CraftData } from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Jobs } from '#features/jobs/api.ts';
import {
  engage,
  findPerson,
  gapTo,
  halt,
  homeOf,
  hullOf,
  HURRY,
  letGo,
  locals,
  nearSide,
  stepOf,
  WALK,
  walkTo,
  wave,
  type Held,
  type PersonData,
  type Point,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { goalOf, playerAt } from '#features/places/api.ts';
import { rainAt } from '#features/showers/api.ts';
import { Hay, HATS, MEADOW, type Does, type Hand, type HayData, type Stage } from './api.ts';
import {
  bare,
  far,
  gather,
  heapOf,
  heaps,
  lookout,
  middle,
  off,
  open,
  rainWay,
  safe,
  setOff,
  SHEET,
  soak,
  spotIn,
  stands,
  toward,
  TOWN,
  type Heap,
} from './meadow.ts';
import { balance, tour } from './tour.ts';

const BY = 'hay';
/** Whoever is too small to run about with hats, and whose sheet it is. */
const LOOKOUT = 'tilda';
const KEEPER = 'hedda';
/** Hats in a bale, and bales. */
export const IN_BALE = 17;
export const HOW_MANY = 50;

/** Metres a second, with hats over one shoulder and rain behind them. */
const RUNS = 3.4;
/** Seconds to get hats out of the helicopter, to pull one over a haycock, and to pick up a sheet. */
const TAKES = 0.9;
const PULLS = 1.25;
const FOLDS = 1.7;
/** So long before the end of that it is on, or off the ground. */
const LATE = 0.42;
/** Metres from the side of a haycock at which they stand to do it. */
const STANDS = 0.38;
/** Metres between people who queue at a door. */
const QUEUE = 1.1;
/** Metres round the sheet that a helicopter has to leave free, on the ground and in the air. */
const ROOM = 1.7;
const BLOWS = { away: 17, up: 14 } as const;
/** Where one waits for it to go. */
const CLEAR = 11;
/** Nobody sees from this far off how they get to the wagon, or that hay is put up again. */
const UNSEEN = 700;
/** Seconds after the last hat until they go, and until somebody eleven years old jumps off the wagon. */
const STAYS = 4;
const JUMPS = 1.8;

/** Where they wait by the wagon, in the axes of the town. */
const BY_WAGON = [
  { x: 38.4, z: -98.3, turn: 6 },
  { x: 40.7, z: -99.4, turn: -8 },
  { x: 42.6, z: -98, turn: 12 },
  { x: 47.3, z: -98.7, turn: -4 },
  { x: 49.2, z: -97.3, turn: -20 },
  { x: 36.4, z: -96.9, turn: 24 },
] as const;

const load = (kind: string, mass: number): Held => ({
  ...{ kind, mass, fragile: 0, condition: 1, shouldered: true },
});

const on = (world: World, s: HayData, stage: Stage): void => {
  s.stage = stage;
  s.since = world.time;
};
const now = (world: World, h: Hand, does: Does): void => {
  h.does = does;
  h.since = world.time;
};
const arrived = (p: PersonData, at: Point): boolean => p.way.length === 0 && far(p, at) < 0.35;
/** Sends somebody there, unless they are on their way already. */
const send = (world: World, p: PersonData, to: Point & { readonly heading?: number }, pace: number): void => {
  if (far(p.way.at(-1) ?? p, to) > 0.25) walkTo(world, p, to, pace);
};

interface Door {
  readonly entity: Entity;
  readonly craft: CraftData;
  readonly side: -1 | 1;
  readonly step: ReturnType<typeof stepOf>;
}
/** The door of the helicopter, if it stands in the meadow and nobody is about to pull it into the air. */
export const doorOf = (world: World): Door | undefined => {
  const you = playerAt(world);
  const goal = goalOf(world, MEADOW);
  if (!you || you.craft.wrecked || !you.craft.read.landed || you.craft.read.landedFor < 1) return undefined;
  if (far(you, goal) > goal.radius) return undefined;
  const { cabin } = world.define(AIRFRAMES, you.craft.airframe);
  const body = world.need(you.entity, Body);
  const side = nearSide(body, spotIn(world, BY_WAGON[0]));
  return cabin && { entity: you.entity, craft: you.craft, side, step: stepOf(body, cabin, side) };
};

/** Gets everybody who has two free hands out to the wagon, at once if nobody sees it. */
const call = (world: World, s: HayData, atOnce: boolean): void => {
  // Hedda first. She never is, otherwise.
  const all = locals(world, TOWN).sort((a, b) => Number(b.who === KEEPER) - Number(a.who === KEEPER));
  for (const { who } of all) {
    if (who === LOOKOUT || s.hands.some((h) => h.who === who)) continue;
    const p = engage(world, who, BY);
    if (!p) continue;
    s.hands.push({ who, does: 'waits', since: world.time, heaps: [], hats: 0, sheet: false });
    if (atOnce) put(p, wagonSpot(world, s, who));
  }
};
const put = (p: PersonData, at: Point & { readonly heading: number; readonly y?: number }): void => {
  const { x, z, heading } = at;
  Object.assign(p, { x, z, y: at.y ?? null, x0: x, z0: z, heading, face: heading, way: [] });
};
const wagonSpot = (world: World, s: HayData, who: string): ReturnType<typeof spotIn> =>
  spotIn(
    world,
    BY_WAGON[
      Math.max(
        0,
        s.hands.findIndex((h) => h.who === who),
      ) % BY_WAGON.length
    ]!,
  );

/** You have said yes. They are out in the meadow, everything that can be dry is dry, and the rain sets off. */
export const begin = (world: World): void => {
  const s = world.state(Hay);
  const you = playerAt(world);
  const unseen = !you || far(you, middle(world)) > UNSEEN;
  if (unseen) for (const h of heaps(world)) renew(world, h.i);
  for (const h of s.hands) letGo(world, h.who, BY);
  Object.assign(s, { day: dayOf(world), hands: [], shared: false, aboard: HOW_MANY });
  Object.assign(s, { sheet: 'grass', asks: false });
  call(world, s, unseen);
  const child = unseen ? engage(world, LOOKOUT, BY) : undefined;
  if (child) {
    put(child, lookout(world));
    s.hands.push({ who: LOOKOUT, does: 'looks', since: world.time, heaps: [], hats: 0, sheet: false });
  }
  if (s.stage !== 'asked') gather(world);
  setOff(world);
  on(world, s, 'waits');
};

/** It has gone wrong, or you have thought better of it. */
export const abandon = (world: World): void => {
  const s = world.state(Hay);
  if (s.stage === 'waits' || s.stage === 'works') disperse(world, s);
};
const disperse = (world: World, s: HayData): void => {
  s.asks = false;
  on(world, s, 'over');
};

/** Everybody gets the haycocks they are going to do, so that all of them are done at the same time. */
const share = (world: World, s: HayData, from: Point): void => {
  s.shared = true;
  const town = spotIn(world, { x: 0, z: 0, turn: 0 });
  const right = (h: Heap): number =>
    (h.x - town.x) * Math.cos(town.heading) + (h.z - town.z) * Math.sin(town.heading);
  const sheet = spotIn(world, SHEET);
  // As many as there are hats. What is left over then is the one nearest to the sheet.
  const list = heaps(world)
    .filter((h) => bare(world, h))
    .sort((a, b) => far(b, sheet) - far(a, sheet))
    .slice(0, s.aboard)
    .sort((a, b) => right(a) - right(b));
  const runs = s.hands.filter((h) => h.who !== LOOKOUT);
  // The sheet lies toward the left of the meadow, and so does what its owner has to do before.
  const [keeper] = runs.splice(
    runs.findIndex((h) => h.who === keeperOf(s)),
    1,
  );
  if (!keeper) return;
  runs.splice(1, 0, keeper);
  const strips = balance(list, runs.length, (strip, k) => {
    // From the far side of the meadow back toward the sheet, with the rain behind them.
    const way = round(strip, sheet);
    const [first, last] = [way[0], way.at(-1)];
    if (!first || !last) return 0;
    let metres = far(from, first);
    for (let i = 1; i < way.length; i++) metres += far(way[i - 1]!, way[i]!);
    const more = runs[k] === keeper ? (2 * far(last, sheet)) / RUNS + FOLDS + PULLS : 0;
    return metres / RUNS + way.length * PULLS + more;
  });
  for (const [k, h] of runs.entries()) h.heaps = round(strips[k]!, sheet).map((q) => q.name);
};
const round = (strip: readonly Heap[], sheet: Point): Heap[] =>
  tour([...strip].sort((a, b) => far(b, sheet) - far(a, sheet)));
/** Whoever sees to the sheet: its owner, or somebody else if she is not there. */
const keeperOf = (s: HayData): string | undefined =>
  (s.hands.find((h) => h.who === KEEPER) ?? s.hands.find((h) => h.who !== LOOKOUT))?.who;

/** The nearest one that nobody has on their list. */
const spare = (world: World, s: HayData, at: Point): Heap | undefined => {
  const taken = new Set(s.hands.flatMap((h) => h.heaps));
  let best: Heap | undefined;
  for (const h of heaps(world))
    if (!taken.has(h.name) && bare(world, h) && (!best || far(h, at) < far(best, at))) best = h;
  return best;
};
/** A haycock is left, and something to put over it. */
const more = (world: World, s: HayData): boolean =>
  (s.sheet === 'grass' || s.hands.some((h) => h.hats > 0)) && spare(world, s, middle(world)) !== undefined;
/** Everybody has their hats, nobody has one too many, and there is still one without. */
const lacks = (world: World, s: HayData, at: Point): Heap | undefined =>
  s.aboard > 0 || s.hands.some((h) => h.hats > h.heaps.length) ? undefined : spare(world, s, at);

/** Nobody can pick it up while a helicopter stands on it, or blows on it from close by. */
const sheetFree = (world: World): boolean => {
  const you = playerAt(world);
  if (!you) return true;
  const at = spotIn(world, SHEET);
  const { read } = you.craft;
  if (!read.landed && read.height < BLOWS.up && far(you, at) < BLOWS.away) return false;
  return hullOf(world, you.craft, world.need(you.entity, Body)).every((w) => gapTo(w, at) > ROOM);
};

/** Hats for everything on their list, and a share of what is on nobody’s. */
const take = (world: World, s: HayData, h: Hand, p: PersonData, door: Door): void => {
  const behind = s.hands.filter((q) => q !== h && ['waits', 'comes'].includes(q.does));
  const listed = behind.reduce((sum, q) => sum + q.heaps.length, h.heaps.length);
  const over = Math.max(0, s.aboard - listed);
  const n = Math.min(s.aboard, h.heaps.length + Math.ceil(over / (behind.length + 1)));
  s.aboard -= n;
  h.hats = n;
  if (n > 0) p.holds = load('armful', 0.5 * n);
  const bales = (world.get(door.entity, Hold)?.crates ?? []).filter((c) => c.to === MEADOW);
  for (const c of bales.slice(0, Math.max(0, bales.length - Math.ceil(s.aboard / IN_BALE))))
    takeOut(world, door.entity, c.id, MEADOW);
};

/** What somebody does next. */
const turn = (world: World, s: HayData, h: Hand, p: PersonData, door: Door | undefined): void => {
  const since = world.time - h.since;
  switch (h.does) {
    case 'waits':
    case 'done': {
      if (h.does === 'waits' && s.stage === 'works' && (s.aboard === 0 || door)) {
        now(world, h, s.aboard > 0 ? 'comes' : 'done');
        return;
      }
      if (h.does === 'done' && s.stage === 'works') {
        // The wind has taken one, and they have one left. Or it is the sheet’s turn.
        if (h.hats > 0 && spare(world, s, p)) {
          now(world, h, 'goes');
          return;
        }
        if (h.who === keeperOf(s) && s.sheet === 'grass' && lacks(world, s, p)) {
          fetch(world, h);
          return;
        }
      }
      const at = wagonSpot(world, s, h.who);
      if (!arrived(p, at)) send(world, p, at, h.does === 'done' && s.stage === 'works' ? HURRY : WALK);
      else watch(world, p);
      return;
    }
    case 'comes': {
      if (!door || s.aboard === 0) {
        now(world, h, 'waits');
        return;
      }
      const place = s.hands.filter((q) => q.does === 'comes' || q.does === 'takes').indexOf(h);
      const at = {
        ...off(door.step, door.step.heading + Math.PI, place * QUEUE),
        heading: door.step.heading,
      };
      if (!arrived(p, at)) {
        send(world, p, at, RUNS);
        return;
      }
      if (place > 0) return;
      now(world, h, 'takes');
      p.works = { does: 'drape', high: 0.95, until: world.time + TAKES };
      return;
    }
    case 'takes':
      if (since < TAKES) return;
      p.works = null;
      if (!door) {
        now(world, h, 'waits');
        return;
      }
      take(world, s, h, p, door);
      now(world, h, 'goes');
      return;
    case 'goes':
      go(world, s, h, p);
      return;
    case 'drapes': {
      const heap = heapOf(world, h.heaps[0]);
      if (heap && since > PULLS - LATE && bare(world, heap) && (h.hats > 0 || h.sheet)) {
        cover(world, heap.i, h.sheet ? 'sheet' : 'hat');
        if (h.sheet) s.sheet = 'heap';
        else h.hats--;
        h.sheet = false;
        if (h.hats === 0) p.holds = null;
      }
      if (since < PULLS) return;
      p.works = null;
      h.heaps.shift();
      now(world, h, 'goes');
      return;
    }
    case 'fetches': {
      if (!lacks(world, s, p)) {
        s.asks = false;
        now(world, h, 'done');
        return;
      }
      const sheet = spotIn(world, SHEET);
      const you = playerAt(world);
      const free = sheetFree(world);
      s.asks = !free;
      const at =
        free || !you
          ? { ...off(sheet, toward(sheet, p), SHEET.long / 2), heading: toward(p, sheet) }
          : { ...off(you, toward(you, middle(world)), CLEAR), heading: toward(p, you) };
      if (!free && p.way.length === 0 && far(p, at) < 1.5) {
        p.face = at.heading;
        return;
      }
      if (free && p.way.length === 0 && far(p, sheet) < SHEET.long / 2 + 0.4) {
        now(world, h, 'folds');
        p.face = toward(p, sheet);
        p.works = { does: 'drape', high: 0.2, until: world.time + FOLDS };
        return;
      }
      send(world, p, at, RUNS);
      return;
    }
    case 'folds':
      if (since > FOLDS - LATE && !h.sheet) {
        h.sheet = true;
        s.sheet = 'shoulder';
        p.holds = load('sheetful', 1.5);
      }
      if (since < FOLDS) return;
      p.works = null;
      now(world, h, 'goes');
      return;
    case 'looks':
      p.face = toward(p, playerNear(world, p) ?? off(p, rainWay(world, p), 100));
      return;
    case 'jumps':
      return;
    case 'leaves': {
      const home = homeOf(world, p, rainAt(world, p.x, p.z) > 0.1 ? 'dry' : 'home');
      if (home && !arrived(p, home)) send(world, p, home, rainAt(world, p.x, p.z) > 0.1 ? HURRY : WALK);
    }
  }
};

const fetch = (world: World, h: Hand): void => {
  world.emit('hay:last', { onSheet: !sheetFree(world) });
  now(world, h, 'fetches');
};

/** To the next one on their list, or to one that nobody has, as long as they have something to put over it. */
const go = (world: World, s: HayData, h: Hand, p: PersonData): void => {
  while (h.heaps.length > 0) {
    const first = heapOf(world, h.heaps[0]);
    if (first && bare(world, first) && (h.hats > 0 || h.sheet)) break;
    h.heaps.shift();
    halt(p);
  }
  if (h.heaps.length === 0) {
    const more = h.hats > 0 || h.sheet ? spare(world, s, p) : undefined;
    if (!more) {
      now(world, h, 'done');
      return;
    }
    h.heaps.push(more.name);
  }
  const heap = heapOf(world, h.heaps[0])!;
  const side = 0.8 * heap.scale + STANDS;
  if (p.way.length > 0) return;
  if (far(p, heap) < side + 0.3) {
    now(world, h, 'drapes');
    p.face = toward(p, heap);
    p.works = { does: 'drape', high: 2.1 * heap.scale, until: world.time + PULLS };
    return;
  }
  // Between where they come from and where they go on to, so that they never have to run round it.
  const after = heapOf(world, h.heaps[1]) ?? spotIn(world, SHEET);
  const [a, b] = [toward(heap, p), toward(heap, after)];
  const way = Math.atan2(Math.sin(a) + 0.8 * Math.sin(b), Math.cos(a) + 0.8 * Math.cos(b));
  walkTo(world, p, { ...off(heap, way, side), heading: way + Math.PI }, RUNS);
};

/** The helicopter, if it is close enough to look at. */
const playerNear = (world: World, p: Point): Point | undefined => {
  const you = playerAt(world);
  return you && far(you, p) < 900 ? you : undefined;
};
const watch = (world: World, p: PersonData): void => {
  p.face = toward(p, playerNear(world, p) ?? off(p, rainWay(world, p), 100));
};

/** Ten times a second. */
export const run = (world: World): void => {
  const s = world.state(Hay);
  const { coming, offer, aside, active } = world.state(Jobs);
  soak(world);
  const talked = [coming, offer, aside].some((j) => j?.about === HATS);
  if (s.stage === 'quiet' && talked) {
    gather(world);
    on(world, s, 'asked');
  } else if (s.stage === 'asked' && !talked && active?.about !== HATS) {
    setOff(world, false);
    on(world, s, 'quiet');
  }
  const door = doorOf(world);
  if (s.stage === 'waits' || s.stage === 'works') {
    const late = !open(world) && s.hands.every((h) => ['waits', 'done', 'looks', 'leaves'].includes(h.does));
    if (door && s.aboard > 0) {
      call(world, s, false);
      if (s.stage === 'waits') {
        on(world, s, 'works');
        world.emit('hay:begun', {});
      }
      // Those who had given up on it come back too. The hats are for next time.
      for (const h of s.hands) if (h.does === 'leaves' && h.who !== LOOKOUT) now(world, h, 'waits');
      if (!s.shared && s.hands.length > 0) share(world, s, door.step);
    } else if (late && s.aboard > 0)
      for (const h of s.hands)
        if (h.does !== 'leaves' && h.does !== 'jumps') now(world, h, h.does === 'looks' ? 'jumps' : 'leaves');
    const idle = s.hands.every((h) => h.does === 'done' || h.does === 'looks');
    if (s.stage === 'works' && s.aboard === 0 && idle && !more(world, s)) finish(world, s);
  }
  if (s.stage === 'over') part(world, s);
  for (const h of s.hands) {
    const p = findPerson(world, h.who);
    if (p) turn(world, s, h, p, door);
  }
  // Whoever is home puts away what they still have.
  s.hands = s.hands.filter((h) => {
    const p = findPerson(world, h.who);
    const home = p && homeOf(world, p, rainAt(world, p.x, p.z) > 0.1 ? 'dry' : 'home');
    if (h.does !== 'leaves' || !p || (home && !arrived(p, home))) return true;
    p.holds = null;
    letGo(world, h.who, BY);
    return false;
  });
  const queues = s.hands.some((h) => {
    const p = findPerson(world, h.who);
    return (h.does === 'comes' || h.does === 'takes') && p !== undefined && door && far(p, door.step) < 14;
  });
  const you = playerAt(world);
  if (you) you.craft.doors.hay = queues && door ? door.side : 0;
};

const finish = (world: World, s: HayData): void => {
  on(world, s, 'over');
  s.asks = false;
  for (const h of s.hands) wave(world, h.who, 3.4);
  world.emit('hay:over', { dry: safe(world), all: heaps(world).filter((h) => stands(world, h)).length });
};
/** One after the other they go home. When nobody is looking, the rest is cleared away too. */
const part = (world: World, s: HayData): void => {
  const since = world.time - s.since;
  for (const [i, h] of s.hands.entries()) {
    if (
      h.does === 'looks'
        ? since > JUMPS
        : h.does !== 'leaves' && h.does !== 'jumps' && since > STAYS + i * 0.4
    ) {
      const p = findPerson(world, h.who);
      if (p) p.works = null;
      now(world, h, h.does === 'looks' ? 'jumps' : 'leaves');
    }
  }
  const you = playerAt(world);
  if (s.hands.length > 0 || (you && far(you, middle(world)) < UNSEEN)) return;
  s.sheet = 'house';
  on(world, s, 'quiet');
};

/** Off the wagon and onto the grass, every tick, because it takes only half a second. */
const UP = 1.3;
const OUT = 2.6;
export const jump = (world: World, dt: number): void => {
  const s = world.state(Hay);
  const h = s.hands.find((q) => q.does === 'jumps');
  const p = h && findPerson(world, h.who);
  if (!h || !p) return;
  const from = lookout(world);
  const t = world.time - h.since;
  // Away from the town, where nothing lies beside it.
  const way = spotIn(world, SHEET).heading;
  p.x += Math.sin(way) * OUT * dt;
  p.z -= Math.cos(way) * OUT * dt;
  p.face = way;
  p.y = from.y + UP * t - 4.9 * t * t;
  if (p.y > world.use(Ground).height(p.x, p.z)) return;
  p.y = null;
  now(world, h, 'leaves');
};
