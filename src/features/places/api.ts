import {
  clamp01,
  defineRegistry,
  lerp,
  wrapAngle,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { fromSite, toSite, type Site } from '#world/site.ts';
import { Craft, Hanging, playerCraft, type CraftData } from '#features/flight/api.ts';
import { Body, type SolidKind } from '#features/physics/api.ts';

/** Somewhere with a name where a helicopter can land and be loaded. */
export interface Place {
  /** Message id of its name. */
  readonly name: string;
  /** Whether you know that it is there. Until you do, nothing on the screen gives it away. Left out, you always have. */
  readonly known?: (world: World) => boolean;
  /** Who runs it. */
  readonly faction?: string;
  /** Middle of the landing pad. Heading is compass radians. `onSite` fills these in. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  /** Land within this many metres of the middle and people come to you. */
  readonly radius: number;
  /** What it does to the land around it. */
  readonly site: Site;
  /** Fuel can be bought here. */
  readonly fuel?: boolean;
  /** Who mends helicopters here. */
  readonly mends?: string;
  /** Where the hand cart stands, with crates in rows on its right, how high they lie, and the people who push it. */
  readonly freight?: Spot & { readonly raise: number; readonly hands: readonly string[] };
  /** Spots with a name, where people of the place stand: by the stove, at the edge of the pad. */
  readonly spots?: Readonly<Record<string, Spot>>;
  /** Which of these spots people sleep at, by who. Whoever has none stays up all night. */
  readonly beds?: Readonly<Record<string, string>>;
  /** Walls and other fixed things: to bump into, and to walk round. */
  readonly solids?: readonly Block[];
  /** Canvas on poles, open at the sides. It keeps the rain off, and what falls on it runs off at the front, which is -z. */
  readonly roofs?: readonly Omit<Block, 'kind'>[];
}

/** Somewhere to stand, in the pad's own axes: -z is ahead. `turn` is degrees clockwise from above. */
export interface Spot {
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  /**
   * For a spot indoors: where people come and go, a metre outside the door, straight in front of it. `up` is how high its
   * sill is above the ground, with steps up to it. Nobody sees who is in there.
   */
  readonly door?: {
    readonly x: number;
    readonly z: number;
    readonly up?: number;
    /** When the spot is not right behind the door: the way there, from the spot that is, corner by corner. */
    readonly via?: readonly { readonly x: number; readonly z: number }[];
    /**
     * There is a hatch or a window in the wall here, and whoever is in the same room as the spot is seen in it. `up` is how
     * high the floor of that room is above the ground.
     */
    readonly seen?: { readonly x: number; readonly z: number; readonly up: number };
  };
  /** A lamp burns here at night, so nobody has to bring one. */
  readonly lit?: boolean;
}

/** A box that stands on the ground, in the pad's own axes: -z is ahead. `turn` is degrees clockwise from above. */
export interface Block {
  readonly kind: SolidKind;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  readonly size: readonly [width: number, height: number, length: number];
}

export const PLACES = defineRegistry<Place>('places');

/**
 * Windows that keep their own hours, by the name of their part in the model of a place, which begins with "window-". 1
 * while a light burns behind it, 0 while it is dark. One that is not in here goes by the hour like all the others. And by
 * the name of a place: how many of its rooms have something to burn, as a share of those with a light on at this hour.
 */
export const WINDOWS = defineRegistry<(world: World) => number>('windows');

/**
 * Cloth that has been dyed since: which colours of it have become which others, as "#rrggbb". By a part of the model of a
 * place, as in "larkspur-sock", or by whoever wears it, as in "hedda". It keeps its own colours for as long as there is no
 * answer. An answer has to be the same object each time, and to change where nobody is looking.
 */
export const CLOTHS = defineRegistry<(world: World) => Colours | undefined>('cloths');
export type Colours = Readonly<Record<string, string>>;

/**
 * Somewhere to land that has no pad: a field, a road, a bank of gravel. There is no cart, and people come on foot. Where to
 * touch down, and which way that looks best, is given in the axes of a place nearby, like the spots there, or, for what
 * moves or belongs to no place, in the world.
 */
export type Landing = Open &
  (
    | { readonly by: string; readonly at: Pick<Spot, 'x' | 'z' | 'turn'> }
    | { readonly where: (world: World) => Omit<Goal, 'name' | 'radius'> }
  );
interface Open {
  /** Message id of its name. */
  readonly name: string;
  /** How many metres from there it still counts. */
  readonly radius: number;
  /** It is not the helicopter that has to come down here, but what hangs under it. */
  readonly load?: true;
  /**
   * It does not come down here at all, but stays right above, its skids between so many metres and so many over the ground,
   * because somebody stands there and reaches up to it.
   */
  readonly hover?: readonly [low: number, high: number];
  /**
   * It does not come down here either, but rests the skid on this side of it, -1 left and 1 right, on top of something: a
   * wall, with nothing under the other one. `where` says where its middle is then, and how high what it rests on.
   */
  readonly perch?: -1 | 1;
  /**
   * Show how far `radius` reaches: that is how long somebody's arms are, or a rope. Or another circle, so many metres wide
   * from its middle: in there the blades are clear of whatever stands around it.
   */
  readonly ring?: true | number;
  /** Where somebody stands with a light to show the way, in the world. */
  readonly light?: (world: World) => { readonly x: number; readonly z: number } | undefined;
  /** While this holds there is a reason to land there. */
  readonly when: (world: World) => boolean;
  /** What lies there to show the way: something flat, so many metres wide and long. */
  readonly mark?: { readonly wide: number; readonly long: number };
  /** What the wind of a rotor would harm there: where that is in the world, how tall it is, and the m/s it stands. */
  readonly spares?: {
    readonly all: (world: World) => readonly { readonly x: number; readonly z: number }[];
    readonly tall: number;
    readonly stands: number;
  };
}
export const LANDINGS = defineRegistry<Landing>('places.landings');

/** Somewhere a helicopter can be sent, in the world. `y` is how high that is, unless it is on the earth. */
export type Goal = Pick<Place, 'name' | 'x' | 'z' | 'heading' | 'radius'> & { readonly y?: number };
export const landingAt = (world: World, l: Landing): Goal => ({
  name: l.name,
  radius: l.radius,
  ...('by' in l ? standAt(world.define(PLACES, l.by), l.at) : l.where(world)),
});
/** A place, or a landing without a pad, by its id. */
export const goalOf = (world: World, id: string): Goal => {
  const l = world.content(LANDINGS).get(id);
  return l ? landingAt(world, l) : world.define(PLACES, id);
};

/** The place by that id, or the one to which that field, square or roof belongs. */
export const townOf = (world: World, id: string): string => {
  const l = world.content(LANDINGS).get(id);
  return l && 'by' in l ? l.by : id;
};

/** Something that is strung through the air from here to there, and hangs through a little on the way. */
export interface Strung {
  readonly from: Readonly<Vec3>;
  readonly to: Readonly<Vec3>;
}
/** What of it comes that close to a spot, seen from above. Whoever lands there has to know. */
export const OVERHEAD =
  defineRegistry<(world: World, x: number, z: number, reach: number) => Iterable<Strung>>('places.overhead');
/** Where one of them comes closest to a spot, seen from above: how far off that is, and how high it can be there. */
export const closest = ({ from, to }: Strung, x: number, z: number): Vec3 & { readonly away: number } => {
  const [dx, dz] = [to.x - from.x, to.z - from.z];
  const f = clamp01(((x - from.x) * dx + (z - from.z) * dz) / Math.max(1e-6, dx * dx + dz * dz));
  const at = { x: from.x + dx * f, y: lerp(from.y, to.y, f), z: from.z + dz * f };
  return { ...at, away: Math.hypot(at.x - x, at.z - z) };
};
/** All of it around a spot, the closest first. */
export const overhead = (world: World, x: number, z: number, reach: number): Strung[] =>
  [...world.content(OVERHEAD).values()]
    .flatMap((all) => [...all(world, x, z, reach)])
    .map((s) => ({ s, away: closest(s, x, z).away }))
    .filter(({ away }) => away < reach)
    .sort((a, b) => a.away - b.away)
    .map(({ s }) => s);

/** Where a place is, from its site.json. */
export const onSite = (site: Site): Pick<Place, 'x' | 'z' | 'heading' | 'radius' | 'site'> => ({
  x: site.x,
  z: site.z,
  heading: site.heading,
  radius: (site.pad ?? 9) + 5,
  site,
});

/** Somewhere to stand in a place, in the world. */
export const standAt = (
  p: Place,
  s: Pick<Spot, 'x' | 'z' | 'turn'>,
): { x: number; z: number; heading: number } => ({
  ...fromSite(p, s.x, s.z),
  heading: wrapAngle(p.heading + (s.turn * Math.PI) / 180),
});

/** Whether there is a roof over a spot that is not indoors. */
export const underRoof = (world: World, x: number, z: number): boolean => {
  for (const p of world.content(PLACES).values()) {
    if (!p.roofs || Math.hypot(p.x - x, p.z - z) > 200) continue;
    for (const r of p.roofs) {
      const own = toSite(standAt(p, r), x, z);
      if (Math.abs(own.x) < r.size[0] / 2 && Math.abs(own.z) < r.size[2] / 2) return true;
    }
  }
  return false;
};

/** The place whose pad this spot is on. */
export const placeAt = (world: World, x: number, z: number): string | undefined => {
  for (const [id, p] of world.content(PLACES)) if (Math.hypot(p.x - x, p.z - z) <= p.radius) return id;
  return undefined;
};

/** The helicopter the player flies, where it is, and the place whose pad it is over. Needs the flight feature. */
export const playerAt = (
  world: World,
):
  | {
      readonly entity: Entity;
      readonly craft: CraftData;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly place: string | undefined;
    }
  | undefined => {
  const p = playerCraft(world);
  if (!p) return undefined;
  const { x, y, z } = world.need(p.entity, Body).p;
  return { ...p, x, y, z, place: placeAt(world, x, z) };
};

/** This near a pad, metres, it is the one that is meant. */
const NEAR = 75;
/** Somebody waits for you at a landing without a pad, so it goes before a pad that is so many metres closer. */
const WANTED = 12;
/** Under a helicopter that is to stay in the air they have their arms up already, whatever pad is right below. */
const RAISED = 40;
/** From the skids up to the middle of the body, metres. */
export const SKIDS = 1.75;

/** Where a craft is about to come down, as far as anybody can tell from where it is. */
export interface Aim {
  /** What has to come down in the right spot: the craft, or what hangs under it. */
  readonly down: { readonly x: number; readonly z: number };
  /** The pad or the landing it is at, and how far off that still is. */
  readonly goal: Goal | undefined;
  readonly landing: Landing | undefined;
  readonly far: number;
  /** One skid goes on top of something there, and this high is that. */
  readonly rests: (Goal & { readonly y: number }) | undefined;
  /** Metres of air under what comes down. */
  readonly height: number;
}

export const aimOf = (world: World, entity: Entity): Aim => {
  const { p } = world.need(entity, Body);
  const hangs = world.get(entity, Hanging);
  const down = { x: p.x + (hangs?.off.x ?? 0), z: p.z + (hangs?.off.z ?? 0) };
  let goal: Goal | undefined;
  let landing: Landing | undefined;
  let far = NEAR;
  let least = NEAR;
  const nearer = (q: Goal, l?: Landing): void => {
    const d = Math.hypot(q.x - down.x, q.z - down.z);
    const cost = d - (l?.hover ? RAISED : l ? WANTED : 0);
    if (d < NEAR && cost < least && p.y > (q.y ?? -Infinity)) [goal, landing, far, least] = [q, l, d, cost];
  };
  const wanted = [...world.content(LANDINGS).values()].filter(
    (l) => (l.load === true) === (hangs !== undefined) && l.when(world),
  );
  for (const l of wanted) nearer(landingAt(world, l), l);
  // With something on the line, and somewhere to put it, nobody looks for a pad.
  if (!hangs || wanted.length === 0) for (const [, q] of world.content(PLACES)) nearer(q);
  // What is under its middle does not matter when only one skid is to come down.
  const rests = restsOn(goal, landing);
  const height =
    hangs?.low ?? (rests ? Math.max(0, p.y - SKIDS - rests.y) : world.need(entity, Craft).read.height);
  return { down, goal, landing, far, rests, height };
};
const restsOn = (goal: Goal | undefined, landing: Landing | undefined): Aim['rests'] =>
  landing?.perch && goal?.y !== undefined ? { ...goal, y: goal.y } : undefined;

/** One thing in a layout.json file. See the "about" line in src/features/larkspur/layout.json. */
export interface Thing {
  readonly what: string;
  readonly x: number;
  readonly z: number;
  readonly turn: number;
  /** Width, height and length. */
  readonly size: readonly number[];
  readonly solid?: boolean;
  /** Which of its kind it is, where no two are the same. */
  readonly seed?: number;
}

const box = ({ x, z, turn, size: [w = 1, h = 1, l = 1] }: Omit<Thing, 'what'>): Omit<Block, 'kind'> => ({
  x,
  z,
  turn,
  size: [w, h, l],
});
/** A box around every solid thing in a layout, for landing beside and not in. */
export const boxes = (things: readonly Thing[], kind: (what: string) => SolidKind = () => 'prop'): Block[] =>
  things.filter((t) => t.solid !== false).map((t) => ({ kind: kind(t.what), ...box(t) }));
/** The same for what is under canvas. */
export const awnings = (all: readonly Omit<Thing, 'what'>[]): Omit<Block, 'kind'>[] => all.map(box);
