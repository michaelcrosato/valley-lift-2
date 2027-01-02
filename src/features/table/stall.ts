import { quatToHeading, vec3, type World } from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { hoursAt } from '#features/clock/api.ts';
import { reached } from '#features/casper/api.ts';
import { AIRFRAMES } from '#features/flight/api.ts';
import { addLoad, Slung } from '#features/hook/api.ts';
import { finished } from '#features/jobs/api.ts';
import { engage, findPerson, freeAt, homeOf, letGo, WALK, walkTo, type Point } from '#features/people/api.ts';
import { Body } from '#features/physics/api.ts';
import { PLACES, playerAt, standAt } from '#features/places/api.ts';
import { rigging, rigOff, rigOn } from '#features/rig/api.ts';
import { said } from '#features/talk/api.ts';
import { WIRE } from '#features/wire/api.ts';
import { ROUND_TABLE, Table, type His, type Post, type TableData } from './api.ts';
import { brings, BY, far, goes, letsDown, lies, noTable, put, toward } from './porter.ts';

export const HE = 'casper';
export const TOWN = 'sorrel';
/** Beside the stall, where everybody has to walk round it. In the axes of the town. */
const STANDS = { x: -14.8, z: 4.6, turn: 25 } as const;
/** Metres from which nobody sees who puts a table somewhere. */
const UNSEEN = 420;
/** Hours after one is gone before Hedda has found the next. */
const FINDS = 30;
/** A helicopter has to stand so long before anybody comes near it. */
const RESTS = 0.8;
/** How far from the middle of a helicopter it is hooked on, and no nearer. The line gets there with something to spare. */
const [BESIDE, CLEAR, REACH] = [3.5, 2.9, 4.9] as const;
/** Seconds for two ropes and four knots. */
export const TIES = 5;

const now = (world: World, s: TableData, does: His): void => {
  s.his = { does, since: world.time };
};
/** As far as Casper goes for a table. */
export const inTown = (world: World, at: Point): boolean => far(at, world.define(PLACES, TOWN)) < 60;
/** You see what goes on there. */
export const inSight = (world: World): boolean => {
  const you = playerAt(world);
  return you !== undefined && far(you, world.define(PLACES, TOWN)) < UNSEEN;
};

/** Hedda has heard what Dagny eats off, and she has a table that nobody has wanted since the spring. */
export const stocks = (world: World): void => {
  const s = world.state(Table);
  if (s.at !== 'none' || s.crates !== 'laid' || s.hers.does !== 'waits' || inSight(world)) return;
  if (!finished(WIRE)(world) || !said('wire.table')(world) || !reached('home')(world)) return;
  if (hoursAt(world) < s.next) return;
  Object.assign(s, { owner: 'hedda', leg: true, loose: 0, fell: null, told: false, rolled: 0 });
  now(world, s, 'waits');
  put(world, standAt(world.define(PLACES, TOWN), STANDS));
};

/** It is where nobody wants it, or in pieces. There will be another. */
export const loses = (world: World, how: { readonly broken: boolean }): void => {
  const s = world.state(Table);
  if (s.load !== null) {
    rigOff(world, s.load);
    if (world.has(s.load, Slung)) s.litter.push({ load: s.load, leg: s.leg });
  }
  letGo(world, HE, BY);
  noTable(world);
  s.lost++;
  s.next = hoursAt(world) + FINDS;
  s.owner = 'hedda';
  world.emit('table:lost', how);
};

/** Your helicopter, if it stands in the town, and whether anybody would go near it yet. */
const landed = (world: World): { readonly at: Post; readonly rests: boolean } | undefined => {
  const you = playerAt(world);
  if (!you || !inTown(world, you) || you.craft.wrecked || !you.craft.read.landed) return undefined;
  const { x, z, entity } = you;
  const heading = quatToHeading(world.need(entity, Body).q);
  return { at: { x, z, heading }, rests: you.craft.read.landedFor > RESTS };
};

/** Where he takes it: beside the helicopter, on the side that is nearer, unless something stands there. */
const beside = (world: World, craft: Post, from: Post): Post => {
  const hook = world.define(AIRFRAMES, 'heron').hook?.z ?? 0;
  const spots = [1, -1].flatMap((side) =>
    [0, -1.3, 1.3].map((z) => ({
      ...fromSite(craft, side * BESIDE, hook + z),
      // He comes from outside, and has it between himself and the skid.
      heading: craft.heading + (side > 0 ? Math.PI : 0),
    })),
  );
  spots.sort((a, b) => far(a, from) - far(b, from));
  return spots.find((at) => freeAt(world, at, 1, [HE])) ?? spots[0]!;
};

/** He brings it, ropes it up, hooks it on, and goes back to his mother. Again, if you leave without it. */
export const his = (world: World): void => {
  const s = world.state(Table);
  const p = engage(world, HE, BY);
  if (!p) return;
  const craft = landed(world);
  const time = world.time - s.his.since;
  switch (s.his.does) {
    case 'waits':
      if (s.at === 'slung') now(world, s, 'hooks');
      else if (s.at !== 'stands') letsDown(world, s, p);
      else if (craft?.rests) {
        const from = { ...s.stood! };
        const near = far(from, craft.at);
        s.to = near > CLEAR && near < REACH ? from : beside(world, craft.at, from);
        now(world, s, 'brings');
      } else {
        // On the side that is not towards you, and he has the way there before him.
        const heading = toward(s.stood!, world.define(PLACES, TOWN));
        goes(world, p, { ...fromSite({ ...s.stood!, heading }, -1.25, 0), heading }, WALK);
      }
      return;
    case 'brings':
      if (!craft || !s.to) now(world, s, 'waits');
      else if (brings(world, s, p, s.to)) now(world, s, 'ties');
      return;
    case 'ties': {
      if (!craft || !s.stood) {
        p.works = null;
        now(world, s, 'waits');
        return;
      }
      // Between two legs, on the side where he set it down.
      const heading = toward(p, s.stood);
      const at = { ...fromSite({ ...s.stood, heading }, 0, 0.97), heading };
      if (p.works === null && !goes(world, p, at, WALK * 0.8)) {
        s.his.since = world.time;
        return;
      }
      p.works ??= { does: 'twist', high: 0.7, until: Infinity };
      if (time < TIES) return;
      p.works = null;
      const { x, y, z, heading: turn } = s.stood;
      noTable(world);
      s.at = 'slung';
      s.load = addLoad(world, ROUND_TABLE, vec3(x, y, z), turn);
      now(world, s, 'hooks');
      return;
    }
    case 'hooks': {
      const slung = s.load === null ? undefined : world.get(s.load, Slung);
      if (s.load === null || !slung) {
        now(world, s, 'waits');
        return;
      }
      if (rigging(world, s.load)) return;
      if (slung.craft !== null) now(world, s, 'returns');
      else if (!slung.up) rigOn(world, { who: HE, by: BY, load: s.load });
      return;
    }
    case 'returns': {
      const post = homeOf(world, p);
      if (post && far(p, post) > 0.4 && far(p, post) < 200) {
        if (far(p.way.at(-1) ?? p, post) > 0.3) walkTo(world, p, post, WALK);
        return;
      }
      letGo(world, HE, BY);
      now(world, s, 'waits');
    }
  }
};
/** You have paid for it, it is still in the town, and it is not yet yours to carry. Or he is on his way home. */
export const hasWork = (world: World, on: boolean): boolean => {
  const s = world.state(Table);
  if (s.his.does === 'returns') return true;
  if (!on || s.owner !== 'you' || s.at === 'none' || s.hers.does !== 'waits') return false;
  if (s.load === null) return true;
  const slung = world.get(s.load, Slung);
  const at = lies(world);
  if (!slung || !at || slung.up || !inTown(world, at)) return false;
  return slung.craft === null || s.his.does === 'hooks';
};
/** Nobody asks him for anything any more. What he has in his hands he puts down first. */
export const lets = (world: World): void => {
  const s = world.state(Table);
  const p = findPerson(world, HE);
  if (p?.busy !== BY) return;
  if (s.load !== null) rigOff(world, s.load);
  if (s.by === HE && !letsDown(world, s, p)) return;
  letGo(world, HE, BY);
  now(world, s, 'waits');
};
