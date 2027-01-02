import {
  add3,
  clamp,
  defineComponent,
  defineRegistry,
  defineState,
  rotate3,
  smoothstep,
  vec3,
  type Entity,
  type Vec3,
  type World,
} from '#kernel/index.ts';
import { Ground } from '#features/ground/api.ts';
import { Body, type BodyData } from '#features/physics/api.ts';

/** A spot on its skin that opens up, and where somebody stands on the ground to get at it. In the craft's own axes. */
export interface Panel {
  readonly at: Vec3;
  readonly from: { readonly x: number; readonly z: number };
}

/** Room inside, for whoever puts things and people into it. In the craft's own axes. */
export interface Cabin {
  readonly floor: number;
  /** Where a cart stops beside the right-hand door, and where somebody stands to climb in. The left is a mirror image. */
  readonly door: { readonly x: number; readonly z: number };
  readonly step: { readonly x: number; readonly z: number };
  /** Middle of the floor under each crate, in the order they are filled. */
  readonly slots: readonly Vec3[];
  /** Middle of each cushion, in the order they are taken. */
  readonly seats: readonly Vec3[];
  /**
   * A place for somebody who looks down for whoever flies it: the cushion of a seat that looks out of the left-hand door, and
   * the edge of the floor in that door, where they sit with their boots outside.
   */
  readonly watch?: { readonly seat: Vec3; readonly sill: Vec3 };
  /** The face of whoever flies it. That is what people look at who talk to them. */
  readonly pilot: Vec3;
}

/** The numbers that make one helicopter different from another. SI units; places are in the craft's own axes. */
export interface Airframe {
  /** Collision shape, a name in the physics SHAPES registry. */
  readonly shape: string;
  readonly emptyMass: number;
  readonly crewMass: number;
  readonly fuelMax: number;
  /** Most it may weigh in the air, kg. */
  readonly grossMax: number;
  readonly centre: Vec3;
  /** Resistance to pitching, turning and rolling when empty. */
  readonly inertia: Vec3;

  readonly rotor: {
    readonly hub: Vec3;
    readonly radius: number;
    readonly blades: number;
    /** Share of the disc that is blade. */
    readonly solidity: number;
    readonly liftSlope: number;
    readonly bladeDrag: number;
    /** Normal speed, rad/s. */
    readonly speed: number;
    /** Resistance to speeding up or slowing down, kg m2. */
    readonly inertia: number;
    /** Seconds the disc takes to follow the stick. */
    readonly lag: number;
    /** How strongly a tilted disc turns the body, N m per radian. */
    readonly stiffness: number;
    /** How far the mast leans forward, radians. */
    readonly mastTilt: number;
    /** Most the disc can be tilted, and the range of blade pitch, radians. */
    readonly tiltMax: number;
    readonly pitchMin: number;
    readonly pitchMax: number;
  };
  readonly tail: {
    readonly at: Vec3;
    /** Most it can push, N, at normal rotor speed. */
    readonly thrustMax: number;
    /** Push lost per m/s of its own sideways speed: this is what steadies the nose. */
    readonly damping: number;
    /** Tail rotor turns for each turn of the main rotor. */
    readonly gearing: number;
  };
  readonly engine: {
    /** Watts the gearbox may carry all day. The needle reads 100% here. */
    readonly power: number;
    readonly startSeconds: number;
    /** Kilograms of fuel a second at idle, and for each watt. */
    readonly idleBurn: number;
    readonly burn: number;
  };
  /** Drag area in m2 against air from the side, from below and from ahead. */
  readonly drag: Vec3;
  readonly fin: { readonly at: Vec3; readonly area: number };
  readonly stabiliser: { readonly at: Vec3; readonly area: number; readonly angle: number };
  readonly skids: {
    readonly points: readonly Vec3[];
    readonly spring: number;
    readonly damper: number;
    readonly grip: number;
  };
  /** How the helpful autopilot flies it. */
  readonly handling: {
    readonly pitchMax: number;
    readonly rollMax: number;
    readonly yawRate: number;
    readonly climb: number;
    readonly descend: number;
  };
  /** A craft without a cabin carries nothing. */
  readonly cabin?: Cabin;
  /** Boxes nobody walks through while it stands: the body, and a good stretch behind it for the tail rotor. */
  readonly keepOff: readonly { readonly z: number; readonly wide: number; readonly long: number }[];
  /** Where its landing light hangs. One without a landing light stays in the dark. */
  readonly lamp?: Vec3;
  /** The hook under its belly. One without a hook carries nothing on a line. */
  readonly hook?: Vec3;
  /** Where it is opened up to be mended, in the order somebody goes round it. */
  readonly panels?: readonly Panel[];
}

export const AIRFRAMES = defineRegistry<Airframe>('flight.airframes');

/** How much help the pilot gets. */
export type Assist = 'full' | 'light' | 'raw';
export type EngineState = 'off' | 'starting' | 'running' | 'stopping';

/** One helicopter. Body holds where it is; this holds everything else about flying it. */
export interface CraftData {
  airframe: string;
  engine: EngineState;
  /** Seconds since the engine last changed state. */
  since: number;
  fuel: number;
  /** What is carried besides fuel and crew, by the feature that put it there. Change it with `carry`. */
  readonly loads: Record<string, { readonly kg: number; readonly z: number }>;
  /** The weight of all that, and how far behind the mast it sits. */
  load: number;
  loadAt: number;
  /** Which cabin door each feature needs open: -1 left, 1 right, 0 neither. */
  readonly doors: Record<string, -1 | 0 | 1>;
  /** 1 is sound, 0 is a wreck. */
  condition: number;
  wrecked: boolean;

  /** What the hands and feet ask for, -1 to 1: nose down, right wing down, nose right, up. */
  stick: { pitch: number; roll: number; yaw: number; climb: number };
  assist: Assist;

  /** Where the levers are, radians. The assist or the pilot sets them. */
  lever: { collective: number; forward: number; right: number; pedal: number };
  rotor: {
    speed: number;
    /** Where the blades are in their turn, radians. For drawing. */
    angle: number;
    /** Air pushed down through the disc, m/s. */
    inflow: number;
    /** How far the disc leans forward and right of the mast. */
    forward: number;
    right: number;
    thrust: number;
    torque: number;
  };
  tail: { angle: number; thrust: number };
  /** Torque from the engine, N m at the main rotor. */
  drive: number;
  skids: { on: boolean; x: number; z: number; sink: number }[];
  /** Working memory of the assist. */
  hold: Hold;

  /** Instruments. */
  read: Readings;
}

export interface Hold {
  pitch: number;
  pitchRate: number;
  roll: number;
  rollRate: number;
  pitchSum: number;
  rollSum: number;
  yawSum: number;
  /** Slow corrections that cancel wind and trim, radians. */
  forwardSum: number;
  rightSum: number;
  climb: number;
  /** Height being held, or undefined while climbing or descending. */
  height: number | null;
  spot: { x: number; z: number } | null;
  heading: number | null;
  /** Share of the weight the rotor carries while on the ground. */
  light: number;
  /** How much of the forward stick is held back because the engine cannot give more, 0 to 1. */
  back: number;
  /**
   * What it believes about the air, always a moment late: how much of its own downwash the rotor flies in, 1 in the open
   * and less over the ground or at speed, and how hard the wind blows down through it, m/s.
   */
  wash: number;
  gust: number;
  /** Torque it believes the tail has to hold, N m. */
  drive: number;
}

export interface Readings {
  /** Metres of clear air under the skids. */
  height: number;
  /** m/s, up is positive. */
  climb: number;
  /** m/s over the ground, and through the air. */
  speed: number;
  airspeed: number;
  heading: number;
  /** Nose up and right wing down, radians. */
  pitch: number;
  roll: number;
  /** 1 is the limit. */
  torque: number;
  rotor: number;
  /** Weight now over the most allowed. */
  weight: number;
  /** 0 smooth, 1 rattling teeth. What is broken shakes along with the rotor. */
  shake: number;
  /** 0 to 1, how much it shudders on its way from the hover into flight, across the edge of its own downwash. */
  passing: number;
  /** How the air just kicked it, up and to its right, m/s2. Only what is sudden: a steady climb or turn is not in it. */
  bump: number;
  sway: number;
  /** 0 to 1, how deep it is in its own downwash. */
  vortex: number;
  /** Standing on its skids with the weight on them. */
  landed: boolean;
  /** Seconds it has been landed, or in the air. */
  landedFor: number;
  airborneFor: number;
  /** How hard the rotor blows down, about 1 when hovering, and how much of that reaches the ground. */
  blow: number;
  wash: number;
}

export const Craft = defineComponent<CraftData>('flight.craft', {
  version: 2,
  needs: (c) => [AIRFRAMES, c.airframe],
  // The first version's assistant knew everything about the air at once and had nothing to remember about it. Nor did
  // anybody feel a gust.
  migrate: (old) => {
    const c = old as CraftData;
    return { ...c, hold: { ...newHold(), ...c.hold }, read: { ...c.read, passing: 0, bump: 0, sway: 0 } };
  },
});

/**
 * Something that hangs from a craft on a line, as its pilot feels it and its flying help reckons with it. Whoever hangs it
 * there pushes the craft and says so here, anew in every tick.
 */
export interface HangingData {
  /** What it pulls with, N, where it is, m, and how fast it moves, m/s, both seen from the hook. World axes. */
  readonly pull: Vec3;
  readonly off: Vec3;
  readonly swing: Vec3;
  /** Metres of clear air under it, and of line that is still slack. */
  low: number;
  slack: number;
}
export const Hanging = defineComponent<HangingData>('flight.hanging', { transient: true });

/**
 * Somebody stands beside where a craft is wanted and talks it in, to the hand: near enough and with the stick let go, its
 * flying help takes it to that spot. Whoever talks says so here for as long as they do.
 */
export interface GuideData {
  /** Who does, so that nobody takes back what somebody else has said. */
  readonly by: string;
  x: number;
  /** How high the middle of the craft is when it stands on that. */
  y: number;
  z: number;
  heading: number;
}
export const Guide = defineComponent<GuideData>('flight.guide', { transient: true });

/** Which craft the player flies. */
export const Pilot = defineState<{ craft: Entity | null; assist: Assist }>('flight.pilot', () => ({
  craft: null,
  assist: 'full',
}));

/** The wind under a rotor: m/s in the middle of it, and how it gets less to the side and further down. */
const WASH = { speed: 11, wide: 520, deep: 330 } as const;
/**
 * How hard a rotor blows on something, m/s, by `blow` of its craft, how far that is from under the hub, squared, and how
 * far below the hub. The same as washAt() in src/view/glsl/common.ts.
 */
export const washOn = (blow: number, away2: number, below: number): number =>
  WASH.speed * blow * Math.exp(-away2 / WASH.wide - (below * below) / WASH.deep);
/** Metres from under the hub within which it blows harder than that on something so far below it. 0 is nowhere. */
export const washReaches = (blow: number, below: number, least: number): number =>
  Math.sqrt(WASH.wide * Math.max(0, Math.log((WASH.speed * blow) / least) - (below * below) / WASH.deep));

/** How loud helicopters are at a spot, 0 to 1. For whatever holds its breath while one is near. */
export const dinAt = (world: World, x: number, z: number): number => {
  let loud = 0;
  for (const [, c, b] of world.query(Craft, Body))
    loud = Math.max(loud, c.read.rotor * smoothstep(500, 120, Math.hypot(b.p.x - x, b.p.z - z)));
  return loud;
};

export const playerCraft = (world: World): { entity: Entity; craft: CraftData } | undefined => {
  const e = world.state(Pilot).craft;
  const craft = e === null ? undefined : world.get(e, Craft);
  return craft && e !== null ? { entity: e, craft } : undefined;
};

/** Condition: it happened to the helicopter the player flies. */
export const mine = (world: World, e: { readonly craft: Entity }): boolean =>
  world.state(Pilot).craft === e.craft;

export const totalMass = (a: Airframe, c: CraftData): number => a.emptyMass + a.crewMass + c.fuel + c.load;

/** Says how much weight a feature has put aboard, and how far behind the mast. No feature needs to know the others. */
export const carry = (c: CraftData, what: string, kg: number, z = 0): void => {
  c.loads[what] = { kg, z };
  c.load = 0;
  let turn = 0;
  for (const l of Object.values(c.loads)) {
    c.load += l.kg;
    turn += l.kg * l.z;
  }
  c.loadAt = c.load > 0 ? turn / c.load : 0;
};

export const doorOpen = (c: Readonly<CraftData>, side: -1 | 1): boolean =>
  Object.values(c.doors).includes(side);

export const newCraft = (airframe: string, a: Airframe, fuel: number): CraftData => ({
  airframe,
  engine: 'off',
  since: 0,
  fuel,
  loads: {},
  load: 0,
  loadAt: 0,
  doors: {},
  condition: 1,
  wrecked: false,
  stick: { pitch: 0, roll: 0, yaw: 0, climb: 0 },
  assist: 'full',
  lever: { collective: a.rotor.pitchMin, forward: 0, right: 0, pedal: 0 },
  rotor: { speed: 0, angle: 0.4, inflow: 0, forward: 0, right: 0, thrust: 0, torque: 0 },
  tail: { angle: 0, thrust: 0 },
  drive: 0,
  skids: a.skids.points.map(() => ({ on: false, x: 0, z: 0, sink: 0 })),
  hold: newHold(),
  read: {
    height: 0,
    climb: 0,
    speed: 0,
    airspeed: 0,
    heading: 0,
    pitch: 0,
    roll: 0,
    torque: 0,
    rotor: 0,
    weight: 0,
    shake: 0,
    passing: 0,
    bump: 0,
    sway: 0,
    vortex: 0,
    landed: true,
    landedFor: 0,
    airborneFor: 0,
    blow: 0,
    wash: 0,
  },
});

export const newHold = (): Hold => ({
  pitch: 0,
  pitchRate: 0,
  roll: 0,
  rollRate: 0,
  pitchSum: 0,
  rollSum: 0,
  yawSum: 0,
  forwardSum: 0,
  rightSum: 0,
  climb: 0,
  height: null,
  spot: null,
  heading: null,
  light: 0,
  back: 0,
  wash: 1,
  gust: 0,
  drive: 0,
});

/** So far below a skid there is nothing that it could come to stand on, metres. */
const NOTHING_UNDER = 0.8;
const foot = vec3();
/**
 * On which side of it a craft has a skid on something while there is nothing under the other: a wall, or the edge of a
 * bridge. -1 is left, 1 is right, and 0 is neither. It is still flying then, or it would fall off.
 */
export const perchedOn = (world: World, c: CraftData, b: Readonly<BodyData>): -1 | 0 | 1 => {
  const { points } = world.define(AIRFRAMES, c.airframe).skids;
  const on = (side: -1 | 1): boolean =>
    points.some((p, i) => Math.sign(p.x) === side && c.skids[i]?.on === true);
  const side = on(-1) ? -1 : 1;
  if (c.wrecked || !on(side) || on(side === 1 ? -1 : 1)) return 0;
  const ground = world.use(Ground);
  const nothing = points.every((p) => {
    if (Math.sign(p.x) === side) return true;
    add3(foot, rotate3(foot, b.q, p), b.p);
    return foot.y - ground.top(foot.x, foot.z, foot.y) > NOTHING_UNDER;
  });
  return nothing ? side : 0;
};

/** How high a craft's origin sits above the ground when it is parked. */
export const parkedHeight = (a: Airframe): number =>
  -Math.min(...a.skids.points.map((p) => p.y)) -
  (a.emptyMass * 9.81) / (a.skids.points.length * a.skids.spring);

export type CrashCause = 'ground' | 'water' | 'tree' | 'building' | 'rotor' | 'wire';

export const setEngine = (world: World, e: Entity, c: CraftData, state: EngineState): void => {
  if (c.engine === state) return;
  c.engine = state;
  c.since = 0;
  world.emit('flight:engine', { craft: e, state });
};

/** The end of a flight. */
export const crash = (world: World, e: Entity, c: CraftData, cause: CrashCause): void => {
  if (c.wrecked) return;
  c.wrecked = true;
  c.condition = 0;
  setEngine(world, e, c, 'off');
  c.since = 0;
  world.emit('flight:crash', { craft: e, cause });
};

/** Something on it broke: `amount` out of 1. When nothing is left it comes down. */
export const hurt = (world: World, e: Entity, amount: number, from: CrashCause): void => {
  const c = world.get(e, Craft);
  if (!c || c.wrecked || amount <= 0) return;
  c.condition = clamp(c.condition - amount, 0, 1);
  world.emit('flight:damage', { craft: e, amount, from });
  if (c.condition <= 0) crash(world, e, c, from);
};

declare module '#kernel/events.ts' {
  interface GameEvents {
    'flight:engine': { craft: Entity; state: EngineState };
    'flight:liftoff': { craft: Entity };
    /** The skids met the ground. `speed` is straight down, `drift` along it, m/s. */
    'flight:touchdown': {
      craft: Entity;
      speed: number;
      drift: number;
      grade: 'soft' | 'firm' | 'hard';
      /** Seconds it had been in the air. A hop is no landing. */
      aloft: number;
    };
    /** It has settled and stays put. */
    'flight:landed': { craft: Entity };
    'flight:damage': { craft: Entity; amount: number; from: CrashCause };
    'flight:crash': { craft: Entity; cause: CrashCause };
    /** What is left of it meets the ground, at so many m/s. It can do so more than once: a tail that touches, then all of it. */
    'flight:impact': { craft: Entity; speed: number };
  }
  interface GameCommands {
    /** Hands and feet of the player. Each is -1 to 1. */
    'flight:stick': { pitch: number; roll: number; yaw: number; climb: number };
    'flight:engine': { on: boolean };
    'flight:assist': { assist: Assist };
  }
}
