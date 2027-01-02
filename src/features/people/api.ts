import {
  approach,
  defineComponent,
  defineRegistry,
  hash2,
  hashString,
  lerp,
  quatToHeading,
  TICK,
  wrapAngle,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { fromSite } from '#world/site.ts';
import { hourOf } from '#features/clock/api.ts';
import {
  AIRFRAMES,
  carry,
  Craft,
  Pilot,
  playerCraft,
  type Cabin,
  type CraftData,
} from '#features/flight/api.ts';
import { Ground } from '#features/ground/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';
import { PLACES, standAt, underRoof, type Place, type Spot } from '#features/places/api.ts';
import type { Deck } from './deck.ts';
import { climbed, doorways, goesThrough, hides, holds, wayIn, wayOut, type Doorway } from './doors.ts';
import { gapTo, route, type Point, type Wall } from './route.ts';

export { climbOff, climbOn, paceTo, standsOn, type Deck, type DeckSpot } from './deck.ts';
export { gapTo, type Point, type Wall } from './route.ts';

/** Where somebody lives. The spots are the ones the place has in its layout.json. */
export interface Lodging {
  readonly place: string;
  /** Where they stand when nothing is going on, and where they come to when they hear a helicopter. */
  readonly home: string;
  readonly meet?: string;
  /** Where they wait under a roof until the rain is over. Without this it is the house they sleep in. */
  readonly dry?: string;
}

/** A spot on something that was built: a bridge, a tower, a roof. Whoever has one stays there. */
export interface Post extends Point {
  /** Height of what they stand on, above the sea. */
  readonly y: number;
  readonly heading: number;
}

/** Something in somebody's arms, or over their left shoulder, so that they have both hands free. */
export interface Held {
  /** Which model of assets/places/freight.py, and the message `cargo.<kind>`. */
  readonly kind: string;
  readonly mass: number;
  /** How easily it breaks. 0 is sand, 1 is glass. */
  readonly fragile: number;
  /** 1 is whole, 0 is ruined. */
  condition: number;
  readonly shouldered?: true;
  /** So wide that they hold it by its sides: how far each hand is from the middle, metres. */
  readonly wide?: number;
  /** It is theirs, and away as soon as somebody needs their hands. */
  readonly own?: true;
}

/** Somebody with a body. Whoever also speaks on the radio has the same id among the SPEAKERS. */
export interface Someone {
  /** Message id. */
  readonly name: string;
  /** What they are seen in, by its name in assets/people/cast, and how tall they are. 1 is 1.76 m. */
  readonly figure: string;
  readonly size?: number;
  /** Other colours for what somebody else wears too: from which one to which, as "#rrggbb". */
  readonly dyed?: Readonly<Record<string, string>>;
  readonly mass: number;
  /** How they stand about. */
  readonly manner?: 'hips' | 'folded';
  /** Where they are when the game begins, and what they are holding. */
  readonly lives: Lodging | Post;
  readonly holds?: Omit<Held, 'condition'>;
  /** What they have against rain. Whoever has nothing keeps under a roof until it is over. */
  readonly rain?: Rainwear;
  /** Which umbrella is theirs, a model of assets/places/freight.py. Left out, it is a black one. */
  readonly shade?: string;
  /** Whether they have something to speak into. Left out, they do, and what they say is said on the radio. */
  readonly handset?: (world: World) => boolean;
  /** How high they talk, hertz. One hears it whenever they `chat` with somebody near by, and never what they say. */
  readonly voice: number;
}
export interface Rainwear {
  /** Which model they are in a coat. They put it on indoors, or where nobody sees them do it. */
  readonly coat?: string;
  readonly umbrella?: boolean;
  /** They do not mind getting wet, and stay out. */
  readonly stays?: boolean;
}
export const PEOPLE = defineRegistry<Someone>('people');

/** What else people walk round on their way from one spot to another, besides what stands in the places. */
export const ROUND =
  defineRegistry<(world: World, from: Point, to: Point) => readonly Wall[]>('people.round');

/** Somewhere to be for a reason of their own: in a queue, at work in a shop, on a bench in the sun. */
export interface Errand extends Point {
  readonly heading: number;
  /** They do not leave it to meet a helicopter, but look at that from there. */
  readonly stays?: true;
  /** It gets them out of bed, however late it is. */
  readonly wakes?: true;
  /** They go on with it in the rain, even if they have nothing to wear in it. */
  readonly soaks?: true;
  /** They have something in their arms that no wind must get at, and turn their back on a helicopter in the air. */
  readonly shields?: true;
  /** Only when there is nothing else they would be out for. */
  readonly idle?: true;
}
/**
 * What takes people away from home when nobody has asked them for anything. The first answer counts that is not `idle`, and
 * without one the first that is. Rain they have
 * nothing against and a rotor over their heads come before it, and so does whoever engages them.
 */
export const ERRANDS = defineRegistry<(world: World, p: PersonData) => Errand | undefined>('people.errands');

/**
 * What somebody does with both hands on something that stands before them: pull a cloth down over it, haul a line in from
 * their left, twist the end of a wire round it with pliers, or hold it up. Or they eat with a spoon out of a bowl, or squat
 * down and fish with it in a pot on the ground. Or they shove something into an oven, on a board with a long handle. Or they
 * hold a pole up before them, whose tip is that `high`: which one is in their `tool`. Or they paint it, out of a small pot.
 * Or they bend over a drum that lies across their way, `ROLLS` ahead of their feet, and roll it along hand over hand.
 */
export interface Handiwork {
  readonly does:
    ('drape' | 'haul' | 'twist' | 'lift' | 'sup' | 'dip') | ('shove' | 'hoist' | 'brush' | 'roll' | 'bail');
  /**
   * How far above their feet it is, metres. Whoever holds something up may move it. A brush at 0 is in its pot: they are on
   * their way with both.
   */
  high: number;
  /** What they roll has turned so far, radians. */
  turned?: number;
  /** How far each hand is from the middle, if what they hold up is wide, and how far ahead of them both are. Metres. */
  readonly wide?: number;
  readonly ahead?: number;
  /** When they are done with it. */
  readonly until: number;
  /** What is on the brush. */
  readonly colour?: string;
  /** What they haul in comes from their right, and not from their left. */
  readonly right?: true;
}

/** Long poles among their tools, and how far the tip is from where a fist holds it. On the way they go over a shoulder. */
export const POLES: Readonly<Record<string, number>> = { pole: 1.35, lighter: 1.75 };
/** Where the tip of one is that is held up: so far ahead of their feet and to their right, for somebody 1.76 m tall. */
export const TIP = { x: 0.05, z: -0.42 } as const;

/** From their feet to the middle of a drum they roll, metres, for somebody 1.76 m tall. */
export const ROLLS = 0.72;

/** Seconds for one loaf into an oven or out of it. Now and then they only look how it is getting on. */
export const SHOVE = 4.2;
export const shoves = (time: number): boolean => hash2(Math.floor(time / SHOVE), 5, 0) > 0.22;

/** Seconds for one dip into the paint and what is painted with it, for the dip alone, and for a stroke to one side. */
export const BRUSH = { round: 8.4, dips: 1.8, stroke: 0.55 } as const;
/** Which stroke of the brush it is at that time. Undefined while the brush is in the pot. */
export const strokeAt = (time: number): number | undefined => {
  const t = (time % BRUSH.round) - BRUSH.dips;
  return t < 0 ? undefined : Math.floor(t / BRUSH.stroke);
};

export interface PersonData extends Omit<
  Someone,
  'figure' | 'dyed' | 'lives' | 'holds' | 'rain' | 'shade' | 'handset' | 'voice'
> {
  readonly who: string;
  /** Another model puts them in other clothes. */
  figure: string;
  lives: Lodging | Post;
  holds: Held | null;
  x: number;
  z: number;
  /** Height of what they stand on, above the sea. Null is the ground. */
  y: number | null;
  /** Compass radians. */
  heading: number;
  /** Where they were a tick ago, so the picture can blend between the two. */
  x0: number;
  z0: number;
  /** Corners still ahead on their way. The last is where they stop. */
  way: Point[];
  /** Which way they turn when they stand. */
  face: number | null;
  /** m/s. */
  pace: number;
  /** Who has asked them to do something. Nobody else gets them until they are let go. */
  busy: string | null;
  /** Whoever that is can spare them. Somebody else who wants them has asked, at this time, and gets them soon. */
  spare?: boolean;
  asked?: number;
  /** Hands on a bar in front of them. */
  push: boolean;
  /** They have something at their side that is wider than they are, so they turn slowly, and mind where it goes. */
  wide?: boolean;
  /** In their right hand. At work with it, `high` is how far above their feet, and `next` when the next blow falls. */
  hammer: 'carried' | { readonly high: number; readonly next: number } | null;
  /** What that is, if it is no hammer: a model of assets/places/freight.py. */
  tool: string | null;
  works: Handiwork | null;
  /** Where their right hand is, while it holds the end of something: in their own axes, for somebody 1.76 m tall. */
  hand: Vec3 | null;
  /** They are on a ladder, this many metres up along it. Its rungs are `RUNG` apart. */
  climbs: number | null;
  /** They sit on something as high as a chair, or lie under a blanket, and that is all one sees of them. */
  rests: 'sits' | 'lies' | null;
  /** How much they want to sleep where they sit, 0 to 1. With 1 they do. */
  drowsy?: number;
  /** They wave until then. */
  waves: number;
  /** They have both arms round whoever stands before them until then. */
  hugs: number;
  /** They talk to whoever is there until then, without a radio. */
  chats?: number;
  /** Where they have put their lantern down, if somebody told them where. */
  lamp: Point | null;
  /** They have it with them whatever the hour, to show a helicopter the way, and hold it up while that is in the air. */
  beacon: boolean;
  /** Dry as it is, they have their umbrella up, and hold it high while a helicopter is in the air, so that they are seen. */
  shows?: boolean;
  /** Something keeps them out of bed until then, however late it is. */
  up: number;
  /** They reckon with rain until then. */
  wet: number;
  /** They have their coat on. */
  coated: boolean;
  /** Who they look at. Without anybody it is the helicopter. */
  looks: string | null;
  /** They stand on something that floats. */
  deck?: Deck;
  /** What they were asked to do with a craft. */
  order:
    | { readonly to: 'board'; readonly craft: Entity; readonly watch?: true }
    | { readonly to: 'leave'; readonly toward?: Point }
    | null;
  /** The craft they are in. `inside` is 0 at the door and 1 in the seat, `side` the door they use: -1 left, 1 right. */
  aboard: {
    readonly craft: Entity;
    readonly seat: number;
    side: -1 | 1;
    inside: number;
    /** They look down for the pilot, and have a seat of their own for it. */
    watch?: Watch;
  } | null;
}
/** Somebody who keeps a lookout: whether they are to sit in the door, and how far out they have got, from 0 to 1. */
export interface Watch {
  out: boolean;
  at: number;
}
export const Person = defineComponent<PersonData>('people.person', {
  version: 5,
  migrate: (old) => {
    const since = {
      hammer: null,
      tool: null,
      works: null,
      hugs: 0,
      lamp: null,
      beacon: false,
      up: 0,
      looks: null,
      wet: 0,
      coated: false,
      hand: null,
      climbs: null,
      rests: null,
    };
    return { ...since, ...(old as object) } as PersonData;
  },
});

/** From one rung of a ladder to the next. Whoever stands still on one does so at a whole number of them. */
export { RUNG } from '#world/ladder.ts';

/** A stroll, and somebody who wants to get there. */
export const WALK = 1.4;
export const HURRY = 2.5;
/** And nobody hurries with something wide in their arms. */
export const CAREFUL = 1.05;

export const findPerson = (world: World, who: string): PersonData | undefined => {
  for (const [, p] of world.query(Person)) if (p.who === who) return p;
  return undefined;
};

/** Asks for somebody's time. Nobody else gets them until they are let go. Undefined if they are busy or not there. */
export const engage = (world: World, who: string, by: string): PersonData | undefined => {
  const p = findPerson(world, who);
  if (!p) return undefined;
  if (p.busy !== null && p.busy !== by) {
    if (p.spare) p.asked = world.time;
    return undefined;
  }
  if (p.busy === null) {
    p.busy = by;
    halt(p);
    // What they were about to do for themselves can wait, and so can whoever they were talking to.
    p.works = p.hand = p.looks = null;
    if (p.holds?.own) p.holds = null;
  }
  return p;
};

/** Nobody needs them for anything that cannot wait. */
export const spared = (p: PersonData): boolean => p.busy === null || p.spare === true;

/** They go back to their own business. Somebody in a craft gets out when it lands. */
export const letGo = (world: World, who: string, by: string): void => {
  const p = findPerson(world, who);
  if (p?.busy !== by) return;
  p.busy = null;
  p.spare = false;
  p.push = false;
  p.wide = false;
  p.order = null;
  Object.assign(p, nothingInHand());
};
const nothingInHand = (): Pick<
  PersonData,
  | ('hammer' | 'tool' | 'works' | 'hand' | 'climbs')
  | ('rests' | 'hugs' | 'lamp' | 'beacon' | 'shows' | 'looks')
> => ({
  hammer: null,
  tool: null,
  works: null,
  hand: null,
  climbs: null,
  rests: null,
  hugs: 0,
  lamp: null,
  beacon: false,
  shows: false,
  looks: null,
});

/** Where that hand is in the world, if they stand so high above the sea. */
export const handOf = (p: PersonData, y: number, hand: Vec3 = p.hand ?? HANGS): Vec3 => {
  const size = p.size ?? 1;
  const at = fromSite({ x: p.x, z: p.z, heading: p.heading }, hand.x * size, hand.z * size);
  return { x: at.x, y: y + hand.y * size, z: at.z };
};
/** Where somebody's hands are, more or less, for whoever listens. */
export const atHand = (world: World, { x, y, z }: PersonData): Vec3 => ({
  ...{ x, z },
  y: (y ?? world.use(Ground).height(x, z)) + 1.4,
});
/** A hand beside the hip. */
export const HANGS: Vec3 = { x: 0.26, y: 0.86, z: -0.24 };
/** Brings their right hand closer to a spot in their own axes. It does not jump: call it every tick. m/s. */
export const reachTo = (p: PersonData, to: Vec3, pace = 1.7): void => {
  const { x, y, z } = p.hand ?? HANGS;
  const step = pace * TICK;
  p.hand = { x: approach(x, to.x, step), y: approach(y, to.y, step), z: approach(z, to.z, step) };
};

export const halt = (p: PersonData, face: number | null = null): void => {
  p.way = [];
  p.face = face;
};

/** Their way to a spot, corner by corner: round whatever stands there, and in and out by the door. */
export const wayTo = (world: World, p: PersonData, to: Point): Point[] => {
  const [from, into] = [behindDoor(world, p, p), behindDoor(world, p, to)];
  const out = from ? wayOut(from, p) : [];
  const way = into ? wayIn(into, to) : [];
  const [start, end] = [out.at(-1) ?? p, way[0] ?? to];
  // From one room to another.
  if (from && into && Math.hypot(end.x - start.x, end.z - start.z) < 0.05)
    return [...out.slice(0, -1), ...way.slice(1)];
  const about = [...world.content(ROUND).values()].flatMap((find) => find(world, start, end));
  return [...out, ...route(start, end, [...walls(world, p), ...about]), ...way.slice(1)];
};

/** The way of anything else on legs that stays out of doors, corner by corner. */
export const pathOn = (world: World, from: Point, to: Point): Point[] => {
  const about = [...world.content(ROUND).values()].flatMap((find) => find(world, from, to));
  return route(from, to, [...walls(world, from), ...about]);
};

/** Sends somebody somewhere on foot. */
export const walkTo = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace = WALK,
): void => {
  p.way = wayTo(world, p, to);
  p.face = to.heading ?? null;
  p.pace = pace;
};

/** Sends them there, unless they are on their way already. True once they stand there and look where they should. */
export const goTo = (
  world: World,
  p: PersonData,
  to: Point & { readonly heading?: number },
  pace = WALK,
): boolean => {
  if (p.way.length === 0 && Math.hypot(to.x - p.x, to.z - p.z) < 0.2) {
    halt(p, to.heading ?? null);
    return to.heading === undefined || Math.abs(wrapAngle(to.heading - p.heading)) < 0.15;
  }
  const end = p.way.at(-1) ?? p;
  if (Math.hypot(to.x - end.x, to.z - end.z) > 0.12) walkTo(world, p, to, pace);
  return false;
};

/** Tells somebody to get into a craft. They wait for it to stand still. */
export const board = (p: PersonData, craft: Entity): void => {
  p.order = { to: 'board', craft };
};
/** The same, to keep a lookout from its left-hand door. */
export const boardToWatch = (p: PersonData, craft: Entity): void => {
  p.order = { to: 'board', craft, watch: true };
};
/** Whoever keeps a lookout in a craft, or is about to climb in for it. */
export const lookout = (world: World, craft: Entity): PersonData | undefined => {
  for (const [, p] of world.query(Person)) {
    const { aboard, order } = p;
    const keeps = aboard
      ? aboard.watch !== undefined && aboard.craft === craft
      : order?.to === 'board' && order.watch === true && order.craft === craft;
    if (keeps) return p;
  }
  return undefined;
};
/**
 * Tells somebody to get out as soon as the craft stands still, by the door on the side `toward` which they want to go.
 * They stay there until they hear more.
 */
export const leave = (p: PersonData, toward?: Point): void => {
  if (p.aboard) p.order = { to: 'leave', ...(toward && { toward: { x: toward.x, z: toward.z } }) };
};
/** They have got there, and look where they should. */
export const isAt = (p: PersonData, at: Point & { readonly heading: number }): boolean =>
  p.way.length === 0 &&
  Math.hypot(p.x - at.x, p.z - at.z) < 0.2 &&
  Math.abs(wrapAngle(p.heading - at.heading)) < 0.2;
/** In the seat, not halfway through the door. */
export const seated = (p: PersonData, craft: Entity): boolean =>
  p.aboard?.craft === craft && p.aboard.inside >= 1;

/** Condition: they sit in the helicopter the player flies. */
export const beside =
  (who: string) =>
  (world: World): boolean => {
    const craft = world.state(Pilot).craft;
    const p = findPerson(world, who);
    return craft !== null && p !== undefined && seated(p, craft);
  };

/** Where they are when they are at home, where they come to meet a helicopter, where they sleep, and where it is dry. */
export const homeOf = (
  world: World,
  { who, lives }: Pick<PersonData, 'who' | 'lives'>,
  spot: 'home' | 'meet' | 'bed' | 'dry' = 'home',
): { x: number; y: number | null; z: number; heading: number } | undefined => {
  if ('y' in lives) return lives;
  const place = world.content(PLACES).get(lives.place);
  const bed = place?.beds?.[who];
  const at =
    place?.spots?.[(spot === 'bed' ? bed : spot === 'dry' ? (lives.dry ?? bed) : lives[spot]) ?? lives.home];
  return place && at ? { ...standAt(place, at), y: null } : undefined;
};
/** What somebody has against rain. */
export const rainwear = (world: World, who: string): Rainwear => world.content(PEOPLE).get(who)?.rain ?? {};
/** Which model of an umbrella is theirs. */
export const shadeOf = (world: World, who: string): string =>
  world.content(PEOPLE).get(who)?.shade ?? 'umbrella';
/** Whether what they say goes into a radio. */
export const onAir = (world: World, who: string): boolean =>
  world.content(PEOPLE).get(who)?.handset?.(world) !== false;

/** People go to bed between these hours and get up between those, some sooner than others. */
const BED = [20.3, 21] as const;
const UP = [5.6, 6.3] as const;
/** Between 0 and 1, always the same for the same person. */
export const habit = (who: string): number => (hashString(who) % 97) / 96;

/** It is late, and they have gone to bed. */
export const asleep = (world: World, who: string): boolean => {
  const h = hourOf(world);
  const k = habit(who);
  return h > lerp(...BED, k) || h < lerp(...UP, k);
};

/** Gets somebody out of bed, or keeps them out of it, for so many seconds. */
export const rouse = (world: World, who: string, seconds: number): void => {
  const p = findPerson(world, who);
  if (p) p.up = Math.max(p.up, world.time + seconds);
};
/** Everybody who lives somewhere, wherever they are now. */
export const locals = (world: World, place: string): PersonData[] =>
  [...world.query(Person)].flatMap(([, p]) => ('place' in p.lives && p.lives.place === place ? [p] : []));
/** Condition: that is where they live at the moment. */
export const livesAt =
  (who: string, place: string) =>
  (world: World): boolean => {
    const lives = findPerson(world, who)?.lives;
    return lives !== undefined && 'place' in lives && lives.place === place;
  };
/** Something keeps people there out of bed. */
export const astir = (world: World, place: string): boolean =>
  locals(world, place).some((p) => p.up > world.time);

/** The doors of the place where somebody lives, as long as they are about there. */
const doors = (world: World, { lives }: Pick<PersonData, 'lives'>, at: Point): readonly Doorway[] => {
  const place = 'y' in lives ? undefined : world.content(PLACES).get(lives.place);
  return place && Math.hypot(place.x - at.x, place.z - at.z) < 200 ? doorways(place) : [];
};
const behindDoor = (world: World, p: Pick<PersonData, 'lives'>, at: Point): Doorway | undefined =>
  doors(world, p, at).find((d) => holds(d, at));
/** The step outside the door, when somewhere is indoors in the place where they live. */
export const doorOf = (world: World, p: Pick<PersonData, 'lives'>, at: Point): Point | undefined =>
  behindDoor(world, p, at)?.step;
/** They are in a house, even if one sees them in a hatch or a window. */
export const housed = (world: World, p: PersonData): boolean =>
  p.aboard === null && p.y === null && doorOf(world, p, p) !== undefined;
/** They are inside, and nobody can see them. */
export const indoors = (world: World, p: PersonData): boolean =>
  p.aboard === null && p.y === null && doors(world, p, p).some((d) => hides(d, p));
/** Daylight that comes to them through a hatch: where that is, seen from them, and how much of the sky is in it, 0 to 1. */
export const throughHatch = (
  world: World,
  p: PersonData,
): { readonly x: number; readonly z: number; readonly open: number } | undefined => {
  const hatch = housed(world, p) ? doors(world, p, p).find((d) => d.hatch && !hides(d, p))?.hatch : undefined;
  if (!hatch) return undefined;
  const [x, z] = [hatch.x - p.x, hatch.z - p.z];
  const far = Math.max(0.2, Math.hypot(x, z));
  // Two and a half square metres of it.
  return { x: x / far, z: z / far, open: 2.5 / (Math.PI * far * far + 2.5) };
};
/** The rain would not keep them from a spot, or from staying there. */
export const braves = (world: World, p: PersonData, at: Point): boolean => {
  const { coat, umbrella, stays } = rainwear(world, p.who);
  return (
    p.wet <= world.time ||
    stays === true ||
    umbrella === true ||
    (coat !== undefined && p.coated) ||
    doorOf(world, p, at) !== undefined ||
    underRoof(world, at.x, at.z)
  );
};
/** Somebody is on their way in or out by the door of this spot. */
export const passing = (world: World, place: Place, spot: Spot): boolean => {
  const d = doorways(place).find((w) => w.spot === spot);
  if (d) for (const [, p] of world.query(Person)) if (!p.aboard && goesThrough(d, p)) return true;
  return false;
};
/** How far the steps before a door have brought them up from the ground. */
export const upSteps = (world: World, p: PersonData, at: Point = p): number =>
  doors(world, p, at).reduce((most, d) => Math.max(most, climbed(d, at)), 0);

/** Whether the streets of a place are lit, by its name. As long as they are, nobody there takes a lantern along. */
export const STREETS = defineRegistry<(world: World) => boolean>('people.streets');

/** They stand under a lamp, or have their own where they keep watch. */
export const litUp = (world: World, p: PersonData): boolean => {
  if ('y' in p.lives || world.content(STREETS).get(p.lives.place)?.(world) === true) return true;
  const place = world.content(PLACES).get(p.lives.place);
  return Object.values(place?.spots ?? {}).some((s) => {
    if (!s.lit || !place) return false;
    const q = standAt(place, s);
    return Math.hypot(q.x - p.x, q.z - p.z) < 1;
  });
};

/** They wave for so many seconds, if they have a hand free. */
export const wave = (world: World, who: string, seconds: number): void => {
  const p = findPerson(world, who);
  if (p) p.waves = world.time + seconds;
};

/** Puts somebody back home at once, or to bed, as if they had walked there while nobody was looking. */
export const sendHome = (
  world: World,
  p: PersonData,
  spot: 'home' | 'bed' = asleep(world, p.who) ? 'bed' : 'home',
): void => {
  const at = homeOf(world, p, spot);
  if (!at) return;
  const { x, y, z, heading } = at;
  Object.assign(p, { x, y, z, heading, x0: x, z0: z, face: heading, way: [] });
  Object.assign(p, { busy: null, spare: false, push: false, wide: false, order: null, aboard: null });
  Object.assign(p, nothingInHand());
  delete p.deck;
};

/** Tells a craft how much the people in it weigh, and where they sit. */
export const weigh = (world: World, craft: Entity): void => {
  const c = world.get(craft, Craft);
  const cabin = c && world.define(AIRFRAMES, c.airframe).cabin;
  if (!c || !cabin) return;
  let kg = 0;
  let turn = 0;
  for (const [, p] of world.query(Person)) {
    if (p.aboard?.craft !== craft) continue;
    const mass = p.mass + (p.holds?.mass ?? 0);
    kg += mass;
    turn += mass * (p.aboard.watch && cabin.watch ? cabin.watch.seat : cabin.seats[p.aboard.seat]!).z;
  }
  carry(c, 'people', kg, kg > 0 ? turn / kg : 0);
};

/** Which door of a standing craft is nearer to a spot. */
export const nearSide = (body: Readonly<BodyData>, to: Point): -1 | 1 => {
  const h = quatToHeading(body.q);
  return (to.x - body.p.x) * Math.cos(h) + (to.z - body.p.z) * Math.sin(h) < 0 ? -1 : 1;
};

/** Where somebody stands to climb in, looking at the door. */
export const stepOf = (
  body: Readonly<BodyData>,
  cabin: Cabin,
  side: -1 | 1,
): { x: number; z: number; heading: number } => {
  const heading = quatToHeading(body.q);
  return {
    ...fromSite({ x: body.p.x, z: body.p.z, heading }, cabin.step.x * side, cabin.step.z),
    heading: wrapAngle(heading - (side * Math.PI) / 2),
  };
};

/** The door of a craft that stands somewhere, on the side `side`, and where one stands to reach in. */
export interface Door {
  readonly entity: Entity;
  readonly craft: CraftData;
  readonly side: -1 | 1;
  readonly step: ReturnType<typeof stepOf>;
}
/**
 * The door of your helicopter on the side of a spot, or the one that nobody sits in, if it stands within a circle and is not
 * about to leave.
 */
export const doorIn = (
  world: World,
  circle: Point & { readonly radius: number },
  toward: Point,
): Door | undefined => {
  const p = playerCraft(world);
  if (!p || p.craft.wrecked || !p.craft.read.landed || p.craft.read.landedFor < 1) return undefined;
  const body = world.need(p.entity, Body);
  if (Math.hypot(body.p.x - circle.x, body.p.z - circle.z) > circle.radius) return undefined;
  const { cabin } = world.define(AIRFRAMES, p.craft.airframe);
  const side = lookout(world, p.entity) ? 1 : nearSide(body, toward);
  return cabin && { ...p, side, step: stepOf(body, cabin, side) };
};

const fixed = new WeakMap<Place, readonly Wall[]>();

/** Everything somebody has to walk round: what stands in the places about, and the craft that stand or hover there. */
const walls = (world: World, p: Point): Wall[] => {
  const out: Wall[] = [];
  for (const place of world.content(PLACES).values()) {
    if (Math.hypot(place.x - p.x, place.z - p.z) > 200) continue;
    let own = fixed.get(place);
    if (!own) {
      own = (place.solids ?? []).map((b) => ({ ...standAt(place, b), wide: b.size[0], long: b.size[2] }));
      fixed.set(place, own);
    }
    out.push(...own);
  }
  for (const [, craft, body] of world.query(Craft, Body))
    if (Math.hypot(body.p.x - p.x, body.p.z - p.z) < 200) out.push(...hullOf(world, craft, body));
  return out;
};
/** What a craft takes up on the ground. Nothing, while it is so high that one can walk under it. */
export const hullOf = (world: World, craft: CraftData, body: Readonly<BodyData>): Wall[] => {
  if (craft.read.height > 12) return [];
  const at = { x: body.p.x, z: body.p.z, heading: quatToHeading(body.q) };
  return world.define(AIRFRAMES, craft.airframe).keepOff.map((k) => ({
    ...fromSite(at, 0, k.z),
    ...{ heading: at.heading, wide: k.wide, long: k.long },
  }));
};

/** Nothing stands within so many metres of a spot, and nobody does or is about to, except perhaps these. */
export const freeAt = (world: World, at: Point, room: number, but: readonly string[] = []): boolean => {
  const about = [...world.content(ROUND).values()].flatMap((find) => find(world, at, at));
  if ([...walls(world, at), ...about].some((w) => gapTo(w, at) < room)) return false;
  for (const [, p] of world.query(Person)) {
    if (p.aboard || but.includes(p.who)) continue;
    for (const q of [p, p.way.at(-1) ?? p]) if (Math.hypot(q.x - at.x, q.z - at.z) < room) return false;
  }
  return true;
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    /** Somebody has got where they were going. */
    'people:arrived': { who: string };
    /** Somebody has sat down in a craft, or stands beside it again. */
    'people:boarded': { who: string; craft: Entity };
    'people:left': { who: string; craft: Entity; place: string | undefined };
  }
}
