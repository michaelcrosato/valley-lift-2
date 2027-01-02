import { hash2, headingToQuat, type World } from '#kernel/index.ts';
import { cartAt, depot, PALLET, removeCrates } from '#features/cargo/api.ts';
import { hourOf } from '#features/clock/api.ts';
import { playerCraft } from '#features/flight/api.ts';
import { Ground, type Standing } from '#features/ground/api.ts';
import type { Job } from '#features/jobs/api.ts';
import {
  CAREFUL,
  engage,
  findPerson,
  goTo,
  isAt,
  letGo,
  WALK,
  type Errand,
  type PersonData,
  type Wall,
} from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, standAt, type Spot } from '#features/places/api.ts';
import {
  atTable,
  BELL,
  BY,
  GOODS,
  Market,
  open,
  pilesOn,
  SHE,
  tableAt,
  TOWN,
  WARES,
  type Bringing,
  type Ware,
} from './api.ts';

/** What a job knows about its wares: by which crate one comes that you fetch, and which ones come without you. */
export interface Data {
  peaches?: number;
  carved?: number;
  cloth?: number;
  cheese?: number;
  /** Those that somebody brings on foot, or over the river. */
  there?: Ware[];
  /** Those you are asked to fetch. */
  fetch?: Ware[];
  /** Where you are on your way to. */
  next?: Ware;
}
export const dataOf = (job: Job): Data => job.data;

/** Seconds to get hold of something, and to set it out. */
const LASTS = { lifts: 1.5, sets: 2.2 } as const;
/** Seconds that a crate waits at the pile for the one who should sell it, before the next one is asked. */
const PATIENCE = 7;
/** What nobody has to fetch is brought over from so many hours on, one after the other. */
const EARLY = [8.9, 9.2] as const;
/** A rotor nearer than this, and lower, takes things off a table. Metres. */
const WIND = { near: 11.5, low: 13 } as const;
/** From as near as this one can see how tables get where they are. */
const UNSEEN = 420;

const far = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

/** Where the crate of a ware is that has come to the town: put down at the pile, and nobody's hands on it any more. */
const atPile = (
  world: World,
  job: Job,
  ware: Ware,
): { x: number; z: number; heading: number } | undefined => {
  const id = dataOf(job)[ware];
  const at = id === undefined ? undefined : depot(world, TOWN).find((c) => c.id === id)?.at;
  return at && 'x' in at && cartAt(world, TOWN).task?.crate !== id ? at : undefined;
};

const begins = (world: World, ware: Ware, who: string, does: Bringing['does']): void => {
  const s = world.state(Market);
  s.brings[ware] = { who, does, since: world.time };
  s.sells[ware] = who;
};
/** Somebody for the next table: whoever should have it, or the next one if they have been busy for too long. */
const asks = (world: World, ware: Ware): string | undefined => {
  const s = world.state(Market);
  const waited = (s.waits[ware] ??= world.time);
  const { sellers } = GOODS[ware];
  for (const who of sellers.slice(0, 1 + Math.floor((world.time - waited) / PATIENCE))) {
    const p = findPerson(world, who);
    if (!p || p.aboard || Object.values(s.sells).includes(who)) continue;
    if ('place' in p.lives && p.lives.place !== TOWN && who !== SHE) continue;
    if (engage(world, who, BY)) return who;
  }
  return undefined;
};

/** One ware on its way from the pile to its table. */
const bring = (world: World, job: Job, ware: Ware, b: Bringing): void => {
  const s = world.state(Market);
  const p = engage(world, b.who, BY);
  const give = (): void => {
    delete s.brings[ware];
    delete s.sells[ware];
    delete s.waits[ware];
  };
  if (!p || p.aboard) {
    // They hold on to what they have in their arms. It is only a matter of who.
    if (b.does === 'goes') give();
    return;
  }
  const now = (does: Bringing['does']): void => {
    b.does = does;
    b.since = world.time;
  };
  const time = world.time - b.since;
  switch (b.does) {
    case 'goes': {
      const at = atPile(world, job, ware);
      if (!at) {
        letGo(world, b.who, BY);
        give();
        return;
      }
      // From the side that is nearer to the tables.
      const table = tableAt(world, ware);
      const turn = Math.atan2(table.x - at.x, table.z - at.z);
      const off = PALLET.long / 2 + 0.42;
      const by = { x: at.x + Math.sin(turn) * off, z: at.z + Math.cos(turn) * off };
      const heading = Math.atan2(at.x - by.x, by.z - at.z);
      if (!goTo(world, p, { ...by, heading }, WALK * 1.1) && time < 25) return;
      p.works = { does: 'lift', high: 0.55, until: world.time + LASTS.lifts };
      now('lifts');
      return;
    }
    case 'lifts': {
      if (time < LASTS.lifts) return;
      const id = dataOf(job)[ware];
      if (id !== undefined) removeCrates(world, [id]);
      p.works = null;
      p.holds = { kind: 'wares', mass: 12, fragile: 0, condition: 1 };
      now('carries');
      return;
    }
    case 'carries':
      if (!goTo(world, p, atTable(world, ware, 1), CAREFUL * 1.15)) return;
      p.works = { does: 'lift', high: 0.85, until: world.time + LASTS.sets };
      now('sets');
      return;
    default: {
      if (time < LASTS.sets) return;
      p.holds = null;
      p.works = null;
      delete s.brings[ware];
      s.stands[ware] = world.time;
      const { x, z } = tableAt(world, ware);
      const count = Object.keys(s.stands).length;
      world.emit('market:stands', { ware, x, y: world.use(Ground).height(x, z) + 0.8, z, count });
    }
  }
};

/** How near your helicopter is to a table, and how low, while it is in the air. */
const blows = (world: World, ware: Ware): boolean => {
  const you = playerCraft(world);
  if (!you || you.craft.wrecked || you.craft.read.landed) return false;
  const { p } = world.need(you.entity, Body);
  const { x, z } = tableAt(world, ware);
  return far(p, { x, z }) < WIND.near && you.craft.read.height < WIND.low;
};

/** Everything at the tables, ten times a second. `job` is the one that is under way, or nothing. */
export const stalls = (world: World, job: Job | null): void => {
  const s = world.state(Market);
  if (job && !s.over) {
    const { there = [] } = dataOf(job);
    for (const ware of WARES) {
      if (s.stands[ware] !== undefined) {
        // Nobody leaves a table on which there is still something.
        const who = s.sells[ware];
        const p = who === undefined ? undefined : engage(world, who, BY);
        if (p && !p.aboard && p.order === null) goTo(world, p, atTable(world, ware, 1));
        if (!s.blown.includes(ware) && pilesOn(world, ware) > 0 && blows(world, ware)) {
          s.blown.push(ware);
          const { x, z } = tableAt(world, ware);
          world.emit('market:blown', { ware, x, y: world.use(Ground).height(x, z) + 0.8, z });
        }
        continue;
      }
      const b = s.brings[ware];
      if (b) {
        bring(world, job, ware, b);
        continue;
      }
      const early = there.indexOf(ware);
      const comes = early >= 0 ? hourOf(world) > EARLY[early]! : atPile(world, job, ware) !== undefined;
      const who = comes ? asks(world, ware) : undefined;
      if (who === undefined) continue;
      if (early >= 0) {
        findPerson(world, who)!.holds = { kind: 'wares', mass: 12, fragile: 0, condition: 1 };
        begins(world, ware, who, 'carries');
      } else begins(world, ware, who, 'goes');
    }
  }
  sells(world);
};

/** Real seconds from one customer to the next, and for what one of them has to say. */
const STAYS = 15;
const TURN = 3.4;
const BUYERS = ['tilda', 'oleg', 'yara', 'ottilie', 'runa', 'hedda', 'casper'] as const;

/** At which table somebody looks now, and how far to the side they stand there. */
const looksAt = (world: World, who: string): { ware: Ware; along: number } | undefined => {
  const s = world.state(Market);
  const k = BUYERS.findIndex((b) => b === who);
  if (k < 0 || Object.values(s.sells).includes(who)) return undefined;
  const all = WARES.filter((w) => s.stands[w] !== undefined);
  // Each goes round on their own, and nobody stands where somebody stands already.
  const turn = Math.floor(world.time / STAYS + k * 0.37);
  const ware = all[(turn * (k % 2 === 0 ? 1 : 2) + k) % Math.max(1, all.length)];
  return ware && { ware, along: ((k % 3) - 1) * 0.62 };
};
/** Whoever has nothing to sell has something to look at. */
export const browsing = (world: World, p: PersonData): Errand | undefined => {
  if (!open(world) || !('place' in p.lives) || p.lives.place !== TOWN) return undefined;
  const at = looksAt(world, p.who);
  return at && { ...atTable(world, at.ware, -1, at.along), stays: true };
};

/** Somebody at a table talks with whoever sells there. And somebody pays. */
const sells = (world: World): void => {
  const s = world.state(Market);
  if (!open(world)) return;
  const turn = Math.floor(world.time / TURN);
  for (const [i, ware] of WARES.entries()) {
    const who = s.sells[ware];
    const seller = who === undefined ? undefined : findPerson(world, who);
    if (!seller || s.stands[ware] === undefined) continue;
    const before = BUYERS.flatMap((b) => {
      const at = looksAt(world, b);
      const p = at?.ware === ware ? findPerson(world, b) : undefined;
      return p?.busy === null && isAt(p, atTable(world, ware, -1, at!.along)) ? [p] : [];
    });
    const buyer = before[0];
    seller.looks = buyer?.who ?? null;
    if (!buyer || world.time - turn * TURN > 0.15) continue;
    const talks = hash2(turn, i, 413);
    if (talks < 0.45) buyer.chats = world.time + TURN * 0.7;
    else if (talks < 0.85) seller.chats = world.time + TURN * 0.7;
  }
};

/** Something has been sold, each time there is a pile less on a table. */
export const counts = (world: World): void => {
  const { left } = world.state(Market);
  for (const ware of WARES) {
    const now = pilesOn(world, ware);
    const was = left[ware] ?? 0;
    left[ware] = now;
    if (now >= was || world.state(Market).blown.includes(ware)) continue;
    const { x, z } = tableAt(world, ware);
    world.emit('market:sold', { ware, x, y: world.use(Ground).height(x, z) + 0.8, z, left: now });
  }
};

/** Everybody but Dagny goes home, or wherever they like. */
export const closes = (world: World): void => {
  const s = world.state(Market);
  for (const who of Object.values(s.sells)) {
    if (who === SHE) continue;
    const p = findPerson(world, who);
    if (p?.busy !== BY) continue;
    p.holds = null;
    letGo(world, who, BY);
  }
  s.sells = {};
  s.brings = {};
  s.waits = {};
};
/** The tables are gone by the time anybody comes back to look. */
export const tidies = (world: World, job: Job | null): void => {
  const s = world.state(Market);
  if (job || !s.out) return;
  const you = playerCraft(world);
  if (you && far(world.need(you.entity, Body).p, world.define(PLACES, TOWN)) < UNSEEN) return;
  Object.assign(s, { out: false, stands: {}, blown: [], left: {}, bell: null });
};

/** The bell: at ten, or as soon as there is nobody left to wait for. */
export const rings = (world: World, job: Job): void => {
  const s = world.state(Market);
  if (s.bell !== null || s.over) return;
  const { there = [], fetch = [] } = dataOf(job);
  const count = Object.keys(s.stands).length;
  const all = count >= there.length + fetch.length;
  const late = hourOf(world) >= BELL;
  if (count === 0 || (!late && !all)) return;
  s.bell = world.time;
  world.emit('sorrel:rings', { strokes: 10 });
  world.emit('market:opens', { count, early: !late });
};

/** How big a table is, metres, and a bean pole with a string of little flags: from one to the next, behind the sellers. */
export const TABLE = { wide: 1.9, deep: 0.72, high: 0.78 } as const;
export const POLE = { high: 3.1, thick: 0.06 } as const;
const POLES: readonly Spot[] = [
  { x: -6.9, z: 19.5, turn: 0 },
  { x: 2.4, z: 20.7, turn: 0 },
  { x: 11.5, z: 18.9, turn: 0 },
];
export const poles = (world: World): { x: number; z: number; heading: number }[] =>
  POLES.map((spot) => standAt(world.define(PLACES, TOWN), spot));

/** People walk round the tables and the poles. */
export const walls = (world: World): Wall[] =>
  world.state(Market).out
    ? [
        ...WARES.map((ware) => ({ ...tableAt(world, ware), wide: TABLE.wide, long: TABLE.deep })),
        ...poles(world).map((at) => ({ ...at, wide: POLE.thick, long: POLE.thick })),
      ]
    : [];
/** And a helicopter does not fly through them. */
export const standing = (world: World, x: number, z: number): Standing[] => {
  if (!world.state(Market).out || far(world.define(PLACES, TOWN), { x, z }) > NEAR) return [];
  const ground = world.use(Ground);
  const upright = (key: string, at: { x: number; z: number; heading: number }, size: Size): Standing => ({
    key: `market-${key}`,
    kind: 'prop',
    shapes: ({ ColliderDesc }) => [
      ColliderDesc.cuboid(size.wide / 2, size.high / 2, size.deep / 2)
        .setTranslation(at.x, ground.height(at.x, at.z) + size.high / 2, at.z)
        .setRotation(headingToQuat(at.heading)),
    ],
  });
  const pole: Size = { wide: POLE.thick, deep: POLE.thick, high: POLE.high };
  return [
    ...WARES.map((ware) => upright(ware, tableAt(world, ware), TABLE)),
    ...poles(world).map((at, i) => upright(`pole-${String(i)}`, at, pole)),
  ];
};
interface Size {
  readonly wide: number;
  readonly deep: number;
  readonly high: number;
}
/** They are solid while something moves as near to the pad as this, metres. */
const NEAR = 90;
