import { Euler, Matrix4, Object3D, Quaternion, Vector3, Vector4 } from 'three';
import {
  clamp,
  damp,
  dampAngle,
  hashString,
  lerp,
  noise1,
  smoothstep,
  wrapAngle,
  type Quat,
  type Vec3,
} from '#kernel/index.ts';
import { RUNG } from '#world/ladder.ts';
import { Face, FACE, type Gaze } from './face.ts';

/** The joints of a person, as assets/people/body.py numbers them. After them come the parts of SKIRT, and FACE. */
const JOINTS = [
  'hips',
  'chest',
  'head',
  'arm-l',
  'fore-l',
  'arm-r',
  'fore-r',
  'leg-l',
  'shin-l',
  'leg-r',
  'shin-r',
] as const;
type Joint = (typeof JOINTS)[number];

const PARENT: Record<Joint, Joint | undefined> = {
  hips: undefined,
  chest: 'hips',
  head: 'chest',
  'arm-l': 'chest',
  'fore-l': 'arm-l',
  'arm-r': 'chest',
  'fore-r': 'arm-r',
  'leg-l': 'hips',
  'shin-l': 'leg-l',
  'leg-r': 'hips',
  'shin-r': 'leg-r',
};

/**
 * A skirt hangs from the hips. In front it goes with a leg that goes forward, and behind with one that goes back. From a
 * leg that goes away from it, it takes only a little.
 */
const SKIRT = [
  { leg: 'leg-l', front: true },
  { leg: 'leg-r', front: true },
  { leg: 'leg-l', front: false },
  { leg: 'leg-r', front: false },
] as const;
const FOLLOWS = 0.3;

/** How many bones move the corners of a person. Up to four move each. */
export const BONES = JOINTS.length + SKIRT.length + FACE.length;

/** How people stand, and so are stored: how far their arms are away from them, and how much their elbows are bent. */
const STANDS = { out: 0.13, elbow: 0.22 } as const;
/**
 * Nobody stands evenly on both feet for long. Their hips go over one of them by so many metres and drop on the other side,
 * where the knee gives way. Feet are a little apart and point outwards. All angles in radians.
 */
const RESTS = { over: 0.036, drops: 0.085, thigh: 0.17, knee: 0.33, apart: 0.034, toes: 0.13 } as const;

/** Lengths of a leg and an arm, metres. */
const THIGH = 0.415;
const SHIN = 0.5;
const LEG = THIGH + SHIN;
const UPPER = 0.27;
const LOWER = 0.3;

/** What somebody is doing. Each is how much of it, 0 to 1, and is eased into. */
export interface Doing {
  /** Hands on a bar in front, leaning into it. */
  push: number;
  /** Bent low with an arm before the face: the rotor is blowing. */
  brace: number;
  /** An arm up, waving. */
  wave: number;
  /** The left hand on the headset, or a small radio before the mouth in the right one. */
  listen: number;
  speak: number;
  /** Hands on hips, and arms folded. */
  hips: number;
  folded: number;
  /** In a seat, with their hands on their knees. */
  sit: number;
  /** While they sit in an open door: bent over their knees, to see what is under it. The left hand holds on to the sill. */
  peer: number;
  /** Their chin sinks, their eyes close, and they are heavy. */
  doze: number;
  /** Both arms round something: before the chest, or on their knees. What it is goes into `arms`. */
  hold: number;
  /** One hand flat on what is being mended, the other with a hammer. Where, and the blows, are in `job`. */
  mend: number;
  /** Something held up by its handle in the left hand, and struck with what is in the right. `job` has the blows. */
  bang: number;
  /** A light in the left hand: carried beside the leg, or held up to see by and be seen. It goes into `light`. */
  lantern: number;
  aloft: number;
  /** Held up, it swings to and fro, for somebody far away. */
  signal: number;
  /** An umbrella in the left hand, close to the chest. It goes into `light` too. */
  umbrella: number;
  /** Both arms round somebody close by, who stands with their right side to them. */
  hug: number;
  /** The left hand on what they carry over that shoulder. */
  steady: number;
  /** Both hands up over something as tall as they are, and then down along its sides, pulling. `job` says how far. */
  drape: number;
  /**
   * Both hands on a line at eye level, which comes from the left: one pulls while the other goes back for more. With
   * `job.right` it comes from the other side.
   */
  haul: number;
  /** A bucket between both hands: down into what they stand in, and thrown out ahead of them. `job.turned` counts them. */
  bail: number;
  /** The left hand holds something against what is before them, and the right one turns it round that with pliers. */
  twist: number;
  /** Both hands under something, holding it up before them. */
  lift: number;
  /** A board on a long handle: one hand far back pushes it, and it slides through the other. `job.blow` is how far in. */
  shove: number;
  /** A bowl in the left hand, and what is in it goes into the mouth with a spoon, bite by bite. `job.high` is the mouth. */
  sup: number;
  /** On their heels before a pot on the ground, one hand on its rim, and the other goes in and out with a spoon. */
  dip: number;
  /** Both hands on a pole that stands upright before them. `job.high` is where its tip is, and `job.long` how far from 0. */
  hoist: number;
  /** The same pole over their right shoulder, on the way somewhere. */
  bear: number;
  /** A pot of paint in the left hand, and a brush that goes from side to side. `job.blow` is how far to the right. */
  brush: number;
  /** Bent over a drum that lies before them. One hand pushes it on while the other goes back. `job.turned` is how far it is. */
  roll: number;
  /** On a ladder that leans away from them. `job.rung` says how far up. */
  climb: number;
  /** The right hand is at `job.at`, however low that is. */
  reach: number;
  /** Something to say: their jaw moves. */
  talk: number;
  /** To somebody who stands there, with their hands. */
  tell: number;
}
const nothing = (): Doing => ({
  push: 0,
  brace: 0,
  wave: 0,
  listen: 0,
  speak: 0,
  hips: 0,
  folded: 0,
  sit: 0,
  peer: 0,
  doze: 0,
  hold: 0,
  mend: 0,
  bang: 0,
  lantern: 0,
  aloft: 0,
  signal: 0,
  umbrella: 0,
  hug: 0,
  steady: 0,
  drape: 0,
  haul: 0,
  bail: 0,
  twist: 0,
  lift: 0,
  shove: 0,
  sup: 0,
  dip: 0,
  hoist: 0,
  bear: 0,
  brush: 0,
  roll: 0,
  climb: 0,
  reach: 0,
  talk: 0,
  tell: 0,
});
/** Height of a sitting person's hip joints above the floor their feet are on. */
const SEAT = 0.54;

const v1 = new Vector3();
const v2 = new Vector3();
const v3 = new Vector3();
const v4 = new Vector3();
const q1 = new Quaternion();
const q2 = new Quaternion();
const m1 = new Matrix4();
/** How a hammer is held, from where its handle points and where it would strike. */
const held = (handle: Vector3, strikes: Vector3): Quaternion => {
  const z = handle.normalize().negate();
  const y = strikes.addScaledVector(z, -strikes.dot(z)).normalize().negate();
  return new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z),
  );
};
/** Laid back over the shoulder, and at the moment it hits: its handle up and a little inwards, its face ahead. */
const RAISED = held(new Vector3(0.3, 0.72, 0.62), new Vector3(0, 0.6, -0.8));
const HITS = held(new Vector3(-0.34, 0.94, 0), new Vector3(0, 0, -1));
/** The same down on one's heels, with something that lies on the earth: lifted over it, and flat on it. */
const LIFTED = held(new Vector3(0.15, 0.85, -0.35), new Vector3(0, -0.35, -0.85));
const NAILS = held(new Vector3(-0.2, -0.4, -0.9), new Vector3(0, -1, 0));
/** The same for a ladle on a pan that is held up on the left: it comes from the right and a little from the front. */
const SWUNG = held(new Vector3(0.12, 0.86, -0.42), new Vector3(-0.9, -0.3, 0.1));
const CLANGS = held(new Vector3(-0.84, 0.44, -0.3), new Vector3(-0.8, -0.2, 0.55));
/** Pliers at the neck of an insulator. They go round about the way they point. */
const BITES = held(new Vector3(-0.42, 0.2, -0.88), new Vector3(0, -1, 0));
/** A spoon: down in the bowl, at the lips, deep in a pot, and out of it again to be looked at. */
const SCOOPS = held(new Vector3(-0.55, -0.76, -0.3), new Vector3(0.4, -0.5, -0.4));
const LEVEL = new Vector3(-0.92, 0.14, 0.32).normalize();
const SIPS = held(LEVEL.clone(), new Vector3(0, -1, 0));
/** Metres from the fist to where one sips from a spoon. */
const SPOON = 0.142;
/** Where the lips are, seen from the joint of the neck. */
const LIPS = [0, 0.0765, -0.121] as const;
const DUNKED = held(new Vector3(-0.28, -0.92, -0.26), new Vector3(0.1, -0.3, -0.9));
const DRAWN = held(new Vector3(-0.72, -0.1, -0.68), new Vector3(0, -1, 0));
/** A flat brush: across what is before them, with its broad side upright, drawn to the left and to the right, and in the pot. */
const DRAWS = {
  l: held(new Vector3(0.3, 0.36, -0.88), new Vector3(1, 0, 0)),
  r: held(new Vector3(-0.3, 0.36, -0.88), new Vector3(1, 0, 0)),
  dips: held(new Vector3(-0.4, -0.9, -0.12), new Vector3(0, 0, -1)),
} as const;
/** Where the left hand holds the pot by its handle, and the right one dips into it. */
const POT = { l: [-0.17, 1.08, -0.31], r: [-0.082, 1.0, -0.312] } as const;
/** A pole held up leans away from them a little. On the shoulder its tip is behind them. */
const UPWARDS = new Vector3(0.03, 1, -0.1).normalize();
const UPRIGHT = held(UPWARDS.clone(), new Vector3(0, 0, -1));
const BORNE = held(new Vector3(0.03, 0.68, 0.73), new Vector3(0, -1, 0));
const AHEAD = new Vector3(0, 0, 1);
const UP = new Vector3(0, 1, 0);
const ACROSS = new Vector3(1, 0, 0);
/** How much of what an arm is turned about its own length is done by the elbow. */
const WRINGS = 0.5;
/** A radio before the mouth, seen from the head: its top leans away from it, and it is turned to the lips. */
const SPEAKS = new Quaternion().setFromEuler(new Euler(-0.3, -0.16, -0.2));
/** Radians they get round with one turn of the wrist, turns in a second, and pulls on a line in a second. */
const WRIST = 1.15;
const TWISTS = 1.25;
const HAULS = 0.85;
/** Spoonfuls in a second: eaten, and counted. */
const SUPS = 1 / 3.6;
const DIPS = 1.7;
/** How often a light goes to and fro over somebody's head, radians a second. */
const SWINGS = 2.6;
/**
 * A pole along their left side: how far out it is, where the front hand lets it slide, where its middle is before and after,
 * and how far behind that the other hand holds it.
 */
const POLE = { x: -0.13, front: -0.4, out: 0.1, in: -0.26, back: 0.22 } as const;
/**
 * And a pole that is held up: where its tip is, seen from their feet, how far below that the upper hand holds it, how high
 * that hand gets, and how far below it the other one is.
 */
const STAFF = { x: 0.05, z: -0.42, below: 0.95, most: 1.8, apart: 0.36 } as const;
/**
 * A drum on its side: how thick it is, how far ahead of their feet its middle, and between which angles from its top a hand
 * is on it: towards them it takes hold, and just past the top it lets go. How far off it the hand goes back.
 */
const BARREL = { radius: 0.298, ahead: 0.72, from: 1.05, to: -0.2, off: 0.07 } as const;
/**
 * A bucket held by its rim: where the middle between both hands is while it fills, while it comes up, and at the end of the
 * throw, how far it is tipped ahead at each, and how far apart the hands are.
 */
const BUCKET = {
  fills: [0.36, -0.64, 0.95],
  rises: [0.84, -0.49, 0.1],
  flies: [1, -0.68, 1.75],
  apart: 0.152,
} as const;
/** How far the pan is turned, so that its bottom looks half to the right and half ahead. */
const PAN = 0.62;

/** Where something lies that hangs over the left shoulder. */
export const SHOULDER = [-0.132, 1.51, 0.012] as const;

/** On a ladder: how far below the hip joint the lower foot stands, how far ahead, and how much the ladder leans. */
const RUNGS = { below: 0.86, ahead: 0.16, leans: 0.23 } as const;
/**
 * How far something that climbs hand over hand is above its lowest point. It keeps hold for half of the way, while they
 * move up past it, and then goes up two rungs at once. `at` counts in rungs.
 */
const hold = (at: number): number => {
  const c = ((((at / 2) % 1) + 1) % 1) * 2;
  return RUNG * (c < 1 ? 1 - c : smoothstep(0, 1, c - 1));
};

/** How far on in its half of a stride a foot comes down. */
const FALLS = 0.6;

/** What a figure has to know about its model. */
export interface Physique {
  /** Where each of the bones turns in somebody whose arms hang straight down. */
  readonly joints: readonly (readonly [number, number, number])[];
  readonly headset?: boolean;
}

/** One person. Tell them where to be and what to do; they work out their own steps. */
export class Figure {
  readonly root = new Object3D();
  /** Follows the arms of somebody who holds something. Put it in here, standing on 0 and half its depth back. */
  readonly arms = new Object3D();
  /** In the right hand. Its handle lies along -z, and it strikes towards -y. */
  readonly tool = new Object3D();
  /** Hangs from the left hand, or stands up in it, always upright. */
  readonly light = new Object3D();
  /** Over the left shoulder, whose top is at its middle. */
  readonly shoulder = new Object3D();
  readonly doing: Doing = nothing();
  /**
   * For `mend` and `bang`: how high above their feet, and how near the hammer is to it, from 0 raised to 1 down. For
   * `drape` how high the top of it is, and how far down their hands have come, and for `shove` how far in. For `reach` where the hand is, in their own
   * axes, as if they were 1.76 m tall. For `climb` how many metres up the ladder they are. For `hoist` how high the tip of
   * the pole is, how far that is from the 0 of its model, and whether it stood upright before their hands were on it. For
   * `brush` how far to the right it is, and how far in the pot. For `roll` how far the drum has turned, and for `bail` how
   * many buckets there have been. For `haul` whether the line comes from the right. `wide` is how far each hand is from the
   * middle of what they hold, if that is so wide that they have to take it by its sides, and `ahead` how far before them it
   * is when they lift it.
   */
  readonly job = {
    ...{ high: 1.3, blow: 0, dips: 0, rung: 0, long: 1, stood: false, turned: 0, right: false },
    ...{ wide: 0, ahead: 0.34 },
    at: { x: 0.26, y: 0.86, z: -0.24 },
  };
  /** What they look at, in the world. */
  look: { readonly x: number; readonly y: number; readonly z: number } | null = null;
  /** Without one they need a hand to speak on the radio. */
  readonly headset: boolean;
  readonly #size: number;
  readonly #seed: number;
  readonly #now: Doing = nothing();
  readonly #reach = new Vector3(0.26, 0.86, -0.24);
  /** What to do to a corner that hangs on each of the bones, from where the model has it. */
  readonly bones: readonly Matrix4[];
  /** In a room: which way its window is, and how much of the sky one sees in it. Outside that is 1. */
  readonly room = new Vector4(0, 0, 0, 1);
  readonly #joints: Record<Joint, Object3D>;
  /** In the order of SKIRT. */
  readonly #skirt: readonly Object3D[];
  readonly #face: Face;
  /** All that moves, in the order of the bones, and the way back from where each of them is in the model. */
  readonly #parts: readonly Object3D[];
  readonly #back: readonly Matrix4[];
  /** The shoulder, from the middle of the chest. */
  readonly #over: Vector3;
  #step = 0;
  #wide = 0;
  #ahead = 0.34;
  #speed = 0;
  #forward = 1;
  #turn = 0;
  #nod = 0;
  #placed = false;
  readonly #at = new Vector3();
  #heading = 0;

  constructor(name: string, size: number, { joints: at, headset = false }: Physique) {
    this.headset = headset;
    this.#size = size;
    this.#seed = (hashString(name) % 1000) / 7;
    this.root.scale.setScalar(size);
    // A child does not carry a smaller radio.
    this.arms.scale.setScalar(1 / size);
    this.light.scale.setScalar(1 / size);
    this.root.add(this.arms, this.tool, this.light, this.shoulder);
    this.#joints = Object.fromEntries(JOINTS.map((j) => [j, new Object3D()])) as Record<Joint, Object3D>;
    this.#skirt = SKIRT.map(() => new Object3D());
    this.#face = new Face(hashString(name) % 1000);
    const { hips, chest, head } = this.#joints;
    this.#parts = [...JOINTS.map((j) => this.#joints[j]), ...this.#skirt, ...this.#face.parts];
    const spot = (o: Object3D | undefined): Vector3 => {
      const [x, y, z] = o ? at[this.#parts.indexOf(o)]! : [0, 0, 0];
      return new Vector3(x, y, z);
    };
    const hang = (o: Object3D, on: Object3D | undefined): void => {
      o.position.copy(spot(o)).sub(spot(on));
      on?.add(o);
    };
    for (const j of JOINTS) hang(this.#joints[j], PARENT[j] && this.#joints[PARENT[j]]);
    for (const o of this.#skirt) hang(o, hips);
    for (const o of this.#face.parts) hang(o, head);
    this.#over = new Vector3(...SHOULDER).sub(spot(chest));
    for (const [side, s] of [
      ['l', -1],
      ['r', 1],
    ] as const) {
      this.#joints[`arm-${side}`].rotation.z = s * STANDS.out;
      this.#joints[`fore-${side}`].rotation.x = STANDS.elbow;
    }
    hips.updateMatrixWorld(true);
    this.#back = this.#parts.map((o) => o.matrixWorld.clone().invert());
    this.bones = this.#parts.map(() => new Matrix4());
  }

  get heading(): number {
    return this.#heading;
  }
  /** Goes up by one whenever a foot comes down, or down by one if they walk backwards. */
  get footfalls(): number {
    return Math.floor(2 * this.#step - FALLS);
  }

  /**
   * Puts them somewhere. How far that is from the last place decides how they walk, or `own`, which is how far their own feet
   * have brought them where the floor moves too.
   */
  to(
    x: number,
    y: number,
    z: number,
    heading: number,
    dt: number,
    own?: { readonly x: number; readonly z: number },
  ): void {
    const dx = own ? own.x : x - this.#at.x;
    const dz = own ? own.z : z - this.#at.z;
    const far = Math.hypot(dx, dz);
    if (!this.#placed || far > 3) {
      this.#placed = true;
      this.#speed = 0;
      this.#heading = heading;
    } else if (dt > 0) {
      this.#speed = damp(this.#speed, far / dt, 12, dt);
      if (far > 1e-4) {
        const along = (dx * Math.sin(heading) - dz * Math.cos(heading)) / far;
        this.#forward = damp(this.#forward, along < -0.3 ? -1 : 1, 10, dt);
      }
      this.#heading = heading;
      this.#step += (far / this.#stride()) * this.#forward;
    }
    this.#at.set(x, y, z);
    this.root.position.set(x, y, z);
    this.root.rotation.set(0, -heading, 0);
  }

  /** Takes them along in something that moves and leans. `at` is the floor under them. */
  carry(at: Readonly<Vec3>, turn: Readonly<Quat>, heading: number): void {
    this.#placed = true;
    this.#speed = 0;
    this.#heading = heading;
    this.#at.copy(at);
    this.root.position.copy(at);
    this.root.quaternion.copy(turn);
  }

  /** Metres covered by a left and a right step together. */
  #stride(): number {
    return clamp(0.75 + 0.52 * this.#speed, 0.8, 2.5) * this.#size;
  }

  frame(dt: number, time: number): void {
    const now = this.#now;
    for (const k of Object.keys(now) as (keyof Doing)[]) now[k] = damp(now[k], this.doing[k], 5, dt);
    this.#wide = damp(this.#wide, this.job.wide, 5, dt);
    this.#ahead = damp(this.#ahead, this.job.ahead, 4, dt);
    const j = this.#joints;
    const t = time + this.#seed;
    const walk = smoothstep(0.08, 0.7, this.#speed);
    const run = smoothstep(1.9, 3.4, this.#speed);
    const still = 1 - walk;

    // Legs: each swings like a pendulum and bends at the knee on its way forward.
    const swing = Math.asin(clamp(this.#stride() / this.#size / (4 * LEG), 0, 0.75)) * walk;
    const high = this.job.high / this.#size;
    const { blow } = this.job;
    // Down to something that lies on the ground, and up again with it.
    const reached = this.#reach;
    reached.lerp(v1.copy(this.job.at), 1 - Math.exp(-9 * dt));
    const low = now.reach * smoothstep(0.8, 0.35, reached.y);
    const under = now.lift * clamp((1 - high) / 0.8, 0, 1);
    const knelt = now.mend * clamp((0.75 - high) / 0.3, 0, 1);
    // A bucketful: under water, up before them, out over the side in the same swing, and back down.
    const pail = ((this.job.turned % 1) + 1) % 1;
    const fills = 1 - smoothstep(0.16, 0.42, pail) + smoothstep(0.76, 0.98, pail);
    const flies = smoothstep(0.46, 0.64, pail) * (1 - smoothstep(0.7, 0.86, pail));
    const stoop = Math.max(
      now.drape * clamp((1.1 - high) / 0.8, 0, 1) * (1 - blow),
      ...[low, under, knelt, 0.62 * now.dip, 0.92 * now.bail * fills],
    );
    const bend = Math.max(
      ...[0.6 * now.brace, 0.1 * now.push, 0.62 * stoop, 1.25 * Math.max(low, knelt), 1.22 * now.dip],
      now.bail * (0.16 + 0.66 * fills),
      0.3 * now.roll,
    );
    // A spoonful: into it, out of it, up, and back again. Then they look about for a moment before the next.
    const bite = (t * SUPS) % 1;
    const scoops = smoothstep(0, 0.1, bite) * (1 - smoothstep(0.2, 0.3, bite));
    const mouth = smoothstep(0.24, 0.42, bite) * (1 - smoothstep(0.54, 0.72, bite));
    const phase = this.#step * Math.PI * 2;
    const rung = this.job.rung / RUNG;
    // They change from one foot to the other now and then, and stay there in between.
    const rests = still * (1 - now.brace) * (1 - now.sit) * (1 - now.climb) * (1 - stoop);
    const shift = rests * (2 * smoothstep(-0.3, 0.3, noise1(t * 0.13, 3)) - 1);
    let reach = 0;
    for (const [side, a, odd, free] of [
      ['l', phase, 0, smoothstep(0.1, 1, shift)],
      ['r', phase + Math.PI, 1, smoothstep(0.1, 1, -shift)],
    ] as const) {
      const lifted = Math.max(0, Math.cos(a - 0.4)) ** 1.4;
      // On a ladder the foot is where its rung is.
      const down = RUNGS.below - hold(rung + odd) / this.#size;
      const far = Math.min(Math.hypot(down, RUNGS.ahead), LEG - 0.005);
      const up = Math.acos((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far));
      const thigh = lerp(
        lerp(
          Math.sin(a) * swing + 0.04 * walk + bend * 0.9 + lifted * 0.16 * walk + RESTS.thigh * free,
          1.46,
          now.sit,
        ),
        Math.atan2(RUNGS.ahead, down) + up,
        now.climb,
      );
      const knee = lerp(
        lerp(
          -(lifted * (0.85 + 0.75 * run) * walk + 0.1 * walk + 0.02 + bend * 1.65 + RESTS.knee * free),
          side === 'l' ? -1.3 : -1.42,
          now.sit,
        ),
        Math.acos((THIGH ** 2 + SHIN ** 2 - far ** 2) / (2 * THIGH * SHIN)) - Math.PI,
        now.climb,
      );
      j[`leg-${side}`].rotation.set(thigh, 0, 0);
      j[`shin-${side}`].rotation.set(knee, 0, 0);
      reach = Math.max(reach, THIGH * Math.cos(thigh) + SHIN * Math.cos(thigh + knee));
    }

    // Standing people are never quite still: they breathe and move their weight from foot to foot.
    const breath = Math.sin(t * 1.7) * 0.5;
    const twist = Math.sin(phase) * 0.1 * walk;
    const stand = 0.95 - (LEG - lerp(reach, RUNGS.below, now.climb)) - 0.004 * Math.abs(shift);
    j.hips.position.set(shift * RESTS.over, lerp(stand, SEAT / this.#size, now.sit), 0);
    // Whoever holds somebody rocks them a little.
    const tilt = shift * RESTS.drops;
    j.hips.rotation.set(0, twist * 0.5, tilt + 0.03 * now.hug * Math.sin(t * 1.6));
    for (const [side, s] of [
      ['l', -1],
      ['r', 1],
    ] as const) {
      const leg = j[`leg-${side}`].rotation;
      // The feet stay where they are.
      leg.z = -tilt - (shift * RESTS.over) / LEG + s * (RESTS.apart * rests + 0.1 * now.sit);
      leg.y = -s * RESTS.toes * rests;
    }
    for (const [i, { leg, front }] of SKIRT.entries()) {
      const { x, z } = j[leg].rotation;
      this.#skirt[i]!.rotation.set(x > 0 === front ? x : x * FOLLOWS, 0, z);
    }

    const lean =
      0.03 * walk +
      0.1 * run +
      0.62 * now.brace +
      0.24 * now.push +
      0.012 * breath * still -
      0.13 * now.sit +
      0.5 * now.peer +
      0.1 * now.hug +
      0.1 * now.climb +
      // Somebody asleep breathes slowly, and one sees it.
      now.doze * (0.17 + 0.03 * Math.sin(t * 1.35)) +
      0.95 * stoop +
      // Over the bowl, so that nothing goes on the coat.
      now.sup * (0.2 + 0.07 * mouth) +
      now.shove * (0.06 + 0.13 * blow) +
      1.08 * now.roll +
      // Down to something low, and into every blow.
      now.mend * ((1 - knelt) * clamp(1.45 - high, 0, 0.5) * 0.9 + 0.05 * blow);
    const to = this.#aim(dt, t, walk);
    // Over a hip that drops, the shoulder goes up.
    const askew = 0.32 * now.shove;
    // Nobody looks straight up with their neck alone.
    const bends = 0.36 * Math.max(0, this.#nod - 0.2);
    // Whoever has something on their left shoulder leans away from it, and keeps their head out of its way.
    j.chest.rotation.set(bends - lean, -twist + this.#turn * 0.3 + askew, -1.5 * tilt - 0.05 * now.steady);
    j.head.rotation.set(
      lean * 0.72 * (1 - now.peer) +
        this.#nod -
        bends -
        0.3 * now.brace -
        0.5 * now.doze -
        now.sup * (0.4 * smoothstep(0.86, 0.72, bite) - 0.16 * mouth) +
        // Nobody keeps their head still while they talk.
        0.06 * now.talk * noise1(t * 1.9, 38),
      this.#turn * 0.7 - askew + 0.05 * now.talk * noise1(t * 1.3, 39),
      0.4 * tilt - 0.36 * now.hug - 0.15 * now.steady + 0.2 * now.doze,
      'YXZ',
    );

    // Up on their toes, and back down into the knees.
    if (now.drape > 0.01) j.hips.position.y += now.drape * lerp(0.03, -0.05, blow) - 0.04 * stoop;

    // Arms swing against the legs unless they have something to do.
    for (const [side, s, a] of [
      ['l', -1, phase],
      ['r', 1, phase + Math.PI],
    ] as const) {
      const arm = j[`arm-${side}`];
      const fore = j[`fore-${side}`];
      arm.rotation.set(
        -Math.sin(a) * (0.28 + 0.42 * run) * walk + lean * 0.8 + 0.02 * breath,
        0,
        // They hang straight down, however the chest is.
        s * (STANDS.out + 0.02 * breath) + 0.5 * tilt,
      );
      fore.rotation.set(
        STANDS.elbow + 0.14 * walk + 1.05 * run + Math.max(0, -Math.sin(a)) * 0.25 * walk,
        0,
        0,
      );
    }
    const sway = Math.sin(t * 6.3) * 0.15;
    const bar = 1.05 / this.#size;
    const knee = (SEAT + 0.13) / this.#size;
    this.#hand('l', now.sit, -0.13, knee, -0.3, 0.5);
    this.#hand('r', now.sit, 0.14, knee, -0.27, 0.5);
    this.#hand('l', now.peer, -0.29, (SEAT + 0.02) / this.#size, -0.03, 0.9);
    const down = lerp(Math.min(high + 0.05, 2.06), 1.02, blow);
    // A box is pulled in over an edge, and what one hands to somebody lies on both hands.
    if (now.lift > now.drape) this.#hold(now.hold, now.sit, lean, now.lift, high + 0.03, this.#ahead - 0.07);
    else this.#hold(now.hold, now.sit, lean, now.drape, down - 0.05, 0.39);
    this.#hand('l', now.push, -0.14, bar, -0.4, 0.35);
    this.#hand('r', now.push, 0.14, bar, -0.4, 0.35);
    for (const [side, s, odd] of [
      ['l', -1, 1],
      ['r', 1, 0],
    ] as const) {
      const y = (1.36 + hold(rung + odd)) / this.#size;
      this.#hand(side, now.climb, (s * 0.2) / this.#size, y, -0.14 - RUNGS.leans * y, 0.6, y > 1.5);
      const apart = Math.max(0.1, this.#wide) / this.#size;
      this.#hand(side, now.lift, s * apart, high, -this.#ahead, 0.85, high > 1.45);
    }
    this.#hand('l', now.hips, -0.17, 1.0, -0.03, 1);
    this.#hand('r', now.hips, 0.17, 1.0, -0.03, 1);
    this.#hand('l', now.folded, 0.085, 1.165, -0.2, 0.32, false, -0.3);
    this.#hand('r', now.folded, -0.085, 1.21, -0.235, 0.32, false, -0.3);
    // Now with one hand and now with the other, and sometimes with neither.
    for (const [side, s, seed] of [
      ['l', -1, 41],
      ['r', 1, 45],
    ] as const)
      this.#hand(
        side,
        now.tell * smoothstep(0.02, 0.34, noise1(t * 0.5, seed)),
        s * (0.18 + 0.07 * noise1(t * 1.7, seed + 1)),
        1.07 + 0.1 * noise1(t * 1.5, seed + 2),
        -0.31 - 0.06 * noise1(t * 1.2, seed + 3),
        0.4,
      );
    this.#hand('l', now.lantern, -0.34, 0.98, -0.13 + 0.05 * Math.sin(phase) * walk, 0.3);
    const swings = now.signal * Math.sin(t * SWINGS);
    this.#hand(
      'l',
      now.aloft,
      lerp(-0.36, -0.2, now.signal) + 0.31 * swings,
      lerp(1.62, 1.86, now.signal) - 0.1 * swings * swings,
      ...([-0.36, 0.7, true] as const),
    );
    this.#hand('l', now.umbrella, -0.13, 1.16, -0.25, 0.25);
    this.#hand('l', now.steady, -0.135, 1.24, -0.235, 0.5);
    if (now.listen > 0.01) {
      const { x, y, z } = this.#beside(-0.115, 0.125, -0.047);
      this.#hand('l', now.listen, x, y, z, 0.9, true);
    }
    this.#hand('r', now.brace, 0.03, 1.56 - 0.36 * now.brace, -0.52 * now.brace - 0.02, 0.5, true);
    this.#hand('l', now.brace * 0.8 * (1 - now.aloft), -0.16, 0.86 - 0.18 * now.brace, -0.4, 0.3);
    if (now.speak > 0.01) {
      const { x, y, z } = this.#beside(0.026, 0.02, -0.176);
      this.#hand('r', now.speak, x, y, z, 0.5, true);
    }
    this.#hand('r', now.wave, 0.42 + sway, 1.88, -0.06, 0.7, true);
    this.#hand('l', now.hug, -0.15, 1.24, -0.5, 0.85);
    this.#hand('r', now.hug, 0.13, 1.37, -0.52, 0.95);
    this.#hand('l', now.mend, -0.2, high - 0.08, -0.48, 0.6, high > 1.5);
    this.#hand(
      'r',
      now.mend,
      lerp(0.27, 0.12, blow),
      high - lerp(0.02, 0.25, blow),
      lerp(-0.2, -0.46, blow),
      0.7,
    );
    this.#hand('l', knelt, -0.15, 0.56, -0.36, 0.6);
    this.#hand(
      'r',
      knelt,
      lerp(0.26, 0.06, blow),
      lerp(0.62, high + 0.11, blow),
      lerp(-0.46, -0.36, blow),
      0.5,
    );
    // They go round slowly with the wire between them, and back quickly without it.
    const round = (t * TWISTS) % 1;
    const wrist =
      round < 0.68 ? 1 - 2 * smoothstep(0, 1, round / 0.68) : 2 * smoothstep(0, 1, (round - 0.68) / 0.32) - 1;
    const wide = lerp(0.17, 0.36, blow);
    for (const side of ['l', 'r'] as const)
      this.#hand(
        side,
        now.drape,
        side === 'l' ? -wide : wide,
        down,
        lerp(-0.42, -0.5, blow),
        0.8,
        down > 1.45,
      );
    // Hand over hand. Each takes hold far out on the side it comes from, brings it in, and goes back a little lower.
    if (now.haul > 0.01)
      for (const [side, s, late] of [
        ['l', -1, 0],
        ['r', 1, 0.5],
      ] as const) {
        const at = (t * HAULS + late) % 1;
        const pulls = at < 0.62;
        const way = pulls ? smoothstep(0, 1, at / 0.62) : 1 - smoothstep(0, 1, (at - 0.62) / 0.38);
        const off = pulls ? 0 : Math.sin(((at - 0.62) / 0.38) * Math.PI);
        this.#hand(
          side,
          now.haul,
          lerp(-0.46, -0.04, way) * (this.job.right ? -1 : 1) + s * 0.07,
          high - 0.01 - 0.05 * (1 - way) - 0.09 * off,
          -0.4 + 0.07 * off,
          0.8,
          high > 1.45,
        );
      }
    const pailAt = (i: 0 | 1 | 2): number =>
      lerp(lerp(BUCKET.rises[i], BUCKET.fills[i], fills), BUCKET.flies[i], flies);
    const [brim, off, tips] = [pailAt(0), pailAt(1), pailAt(2)];
    this.#hand('l', now.bail, -BUCKET.apart, brim, off, 0.6);
    this.#hand('r', now.bail, BUCKET.apart, brim, off, 0.6);
    const pole = lerp(POLE.out, POLE.in, blow);
    this.#hand('l', now.shove, POLE.x - 0.02, high - 0.01, pole + POLE.back, 0.55);
    this.#hand('r', now.shove, POLE.x + 0.02, high - 0.01, POLE.front, 0.5);
    if (now.hoist > 0.01) {
      const upper = Math.min(high - STAFF.below, STAFF.most);
      for (const [side, y] of [
        ['r', upper],
        ['l', upper - STAFF.apart],
      ] as const) {
        const down = (high - y) / UPWARDS.y;
        const { x, z } = v2.set(STAFF.x, 0, STAFF.z).addScaledVector(UPWARDS, -down);
        this.#hand(side, now.hoist, x, y, z, 0.7, y > 1.45);
      }
    }
    this.#hand('r', now.bear, 0.16, 1.19, -0.27, 0.35);
    if (now.roll > 0.01)
      for (const [side, s, odd] of [
        ['l', -1, 0],
        ['r', 1, 0.5],
      ] as const) {
        const { radius, ahead, from, to, off } = BARREL;
        const c = (((this.job.turned / (2 * (from - to)) + odd) % 1) + 1) % 1;
        const back = c > 0.5;
        const at = back ? lerp(to, from, smoothstep(0.5, 1, c)) : lerp(from, to, 2 * c);
        const out = radius + (back ? off * Math.sin(2 * Math.PI * (c - 0.5)) : 0.015);
        const y = radius + out * Math.cos(at);
        this.#hand(side, now.roll, s * 0.19, y / this.#size, -ahead + out * Math.sin(at), 0.7);
      }
    this.#hand('l', now.twist, -0.11, high - 0.02, -0.4, 0.75, high > 1.45);
    this.#hand('r', now.twist, 0.1 + 0.012 * wrist, high - 0.055, -0.27, 0.75, high > 1.45);
    this.#hand('r', now.reach, reached.x, reached.y, reached.z, 0.4);
    // Whoever bends that low holds on to their knee.
    this.#hand('l', low, -0.15, 0.56, -0.36, 0.6);
    this.#hand('l', now.sup, -0.075, high - 0.3, -0.255, 0.4);
    if (now.sup > 0.01) {
      // Out of the bowl, and to wherever the mouth is.
      const { x, y, z } = this.#beside(...LIPS).addScaledVector(LEVEL, -SPOON);
      this.#hand(
        'r',
        now.sup,
        lerp(0.055, x, mouth),
        lerp(high - 0.135 - 0.045 * scoops, y, mouth),
        lerp(-0.33, z, mouth),
        0.75,
      );
    }
    const dips = (t * DIPS) % 1;
    const dunk = smoothstep(0, 0.32, dips) * (1 - smoothstep(0.45, 0.78, dips));
    this.#hand('l', now.dip, -0.15, 0.385, -0.49, 0.7);
    this.#hand('r', now.dip, lerp(0.13, 0.05, dunk), lerp(0.55, 0.415, dunk), lerp(-0.44, -0.52, dunk), 0.75);
    if (now.brush > 0.01) {
      const { dips: wet } = this.job;
      const [x, y, z] = POT.r;
      this.#hand('l', now.brush, ...POT.l, 0.45);
      this.#hand(
        'r',
        now.brush,
        lerp(lerp(-0.07, 0.29, blow), x, wet),
        // On the way to the pot it stays clear of its rim.
        lerp(high - 0.07, y, wet) + 0.1 * Math.sin(Math.PI * wet),
        lerp(-0.36, z, wet),
        0.7,
        lerp(high, y, wet) > 1.5,
      );
    }
    // The pan gives way a little under every blow.
    this.#hand('l', now.bang, -0.15 - 0.02 * blow, high - 0.27, -0.37, 0.75);
    this.#hand(
      'r',
      now.bang,
      lerp(0.31, 0.16, blow),
      high - lerp(0.03, 0.12, blow),
      lerp(-0.24, -0.34, blow),
      0.8,
    );

    this.#unwind('l');
    this.#unwind('r');

    // A mouth opens for a spoon, and chews for a while.
    const chews = now.sup * smoothstep(0.62, 0.72, bite) * 0.3 * Math.max(0, Math.sin(t * 8.5));
    const opens = Math.max(now.sup * smoothstep(0.32, 0.4, bite) * (1 - smoothstep(0.46, 0.54, bite)), chews);
    const head = { turn: this.#turn, nod: this.#nod };
    this.#face.frame(dt, t, to, head, now.talk, now.brace, opens, now.doze);

    j.hips.updateMatrixWorld(true);
    this.#parts.forEach((o, i) => this.bones[i]!.multiplyMatrices(o.matrixWorld, this.#back[i]!));
    this.shoulder.position.copy(this.#over).applyMatrix4(j.chest.matrixWorld);
    this.shoulder.quaternion.setFromRotationMatrix(m1.extractRotation(j.chest.matrixWorld));
    // It swings a little with every step, and turns round when somebody lifts it.
    this.light.position.set(0, -LOWER - 0.03, 0).applyMatrix4(j['fore-l'].matrixWorld);
    this.light.rotation.set(
      0.13 * Math.sin(phase - 0.9) * walk,
      0.5 * now.aloft + PAN * now.bang,
      lerp(0.03 * Math.sin(t * 1.3) * (1 - now.sup), 0.1 + 0.09 * blow, now.bang) + 0.22 * swings,
    );
    // Carried, a tool points where the fist points. At work the wrist lays it back and brings it down.
    const fore = j['fore-r'].matrixWorld;
    this.tool.position.set(0, -LOWER, 0).applyMatrix4(fore);
    this.tool.position.lerp(v1.set(POLE.x, high, pole), smoothstep(0, 1, now.shove));
    v1.set(STAFF.x, high, STAFF.z).addScaledVector(UPWARDS, -this.job.long);
    const stands = this.job.stood && this.doing.hoist === 1 ? 1 : now.hoist;
    this.tool.position.lerp(v1, smoothstep(0, 1, stands));
    if (now.bail > 0.01) {
      // Between both fists, wherever those have come to.
      v1.set(0, -LOWER, 0).applyMatrix4(j['fore-l'].matrixWorld);
      v1.add(v2.set(0, -LOWER, 0).applyMatrix4(fore)).multiplyScalar(0.5);
      this.tool.position.lerp(v1, smoothstep(0, 1, now.bail));
    }
    if (now.shove > 0.01) q2.identity();
    else if (now.bail > 0.01) q2.setFromAxisAngle(ACROSS, -tips);
    else if (stands + now.bear > 0.01) q2.copy(BORNE).slerp(UPRIGHT, stands / (stands + now.bear));
    else if (now.brush > 0.01) q2.copy(DRAWS.r).slerp(DRAWS.l, blow).slerp(DRAWS.dips, this.job.dips);
    else if (now.dip > 0.01) q2.copy(DRAWN).slerp(DUNKED, dunk);
    else if (now.sup > 0.01) q2.copy(SCOOPS).slerp(SIPS, mouth);
    else if (now.twist > 0.01) q2.setFromAxisAngle(AHEAD, WRIST * wrist).premultiply(BITES);
    else if (now.bang > now.mend) q2.copy(SWUNG).slerp(CLANGS, blow);
    else if (knelt > 0.5) q2.copy(LIFTED).slerp(NAILS, blow);
    else if (now.mend > 0.01) q2.copy(RAISED).slerp(HITS, blow);
    else q2.setFromRotationMatrix(m1.extractRotation(j.head.matrixWorld)).multiply(SPEAKS);
    const long = Math.max(now.shove, stands, now.bear, now.bail);
    const turned = Math.max(now.mend, now.bang, now.twist, now.sup, now.dip, now.brush, now.speak, long);
    this.tool.quaternion.setFromRotationMatrix(m1.extractRotation(fore)).slerp(q2, smoothstep(0, 1, turned));
  }

  /**
   * A box in both arms: against the belly when standing, on the thighs when sitting. `out` is how much their hands are
   * holding it away from them, that high and so many metres off, because they are picking it up or putting it down.
   */
  #hold(much: number, sit: number, lean: number, out: number, high: number, off: number): void {
    const { hips } = this.#joints;
    const size = this.#size;
    // Under the box when standing, at its sides when it rests on the knees.
    const y = lerp(hips.position.y + 0.06, (SEAT + 0.085) / size, sit);
    // What is wide hangs clear of their knees.
    const wide = smoothstep(0.2, 0.35, this.#wide);
    const z = -lerp(0.135 + 0.13 * lean, 0.21, sit) - 0.1 * wide;
    this.arms.position.set(hips.position.x, lerp(y, high, out), lerp(z, -off, out));
    this.arms.rotation.set(-lean * 0.4 * (1 - sit) * (1 - out), hips.rotation.y, 0);
    if (much < 0.01) return;
    for (const [side, s] of [
      ['l', -1],
      ['r', 1],
    ] as const)
      this.#hand(
        side,
        much,
        hips.position.x + (s * lerp(lerp(0.19, 0.245, sit), this.#wide, wide)) / size,
        y + lerp(lerp(0.025, 0.17, sit), 0.16, wide) / size,
        z - lerp(lerp(0.17, 0.1, sit), 0.02, wide) / size,
        0.55,
      );
  }

  /** The shoulder and the elbow share the turn of an arm, or a sleeve is wrung like a cloth. The hand does not move. */
  #unwind(side: 'l' | 'r'): void {
    const arm = this.#joints[`arm-${side}`].quaternion;
    // Straight up it could be any turn.
    const sure = smoothstep(0.1, 0.4, Math.hypot(arm.y, arm.w));
    q1.setFromAxisAngle(UP, 2 * WRINGS * sure * Math.atan2(arm.y * Math.sign(arm.w), Math.abs(arm.w)));
    this.#joints[`fore-${side}`].quaternion.premultiply(q1);
    arm.multiply(q1.invert());
  }

  /** Where in the person's own axes something is that stays beside their head, seen from the joint of their neck. */
  #beside(x: number, y: number, z: number): Vector3 {
    const { hips, chest, head } = this.#joints;
    for (const o of [hips, chest, head]) o.updateMatrix();
    m1.multiplyMatrices(hips.matrix, chest.matrix).multiply(head.matrix);
    return v1.set(x, y, z).applyMatrix4(m1);
  }

  /** Turns the head, and a little of the back, towards what they look at. The eyes are there first. */
  #aim(dt: number, t: number, walk: number): Gaze {
    let { turn, nod } = this.#face.idle(t);
    // Whoever walks looks where they go, and whoever glances at something hardly moves their head.
    turn *= 1 - 0.8 * walk;
    let much = 0.45;
    if (this.look) {
      much = 1;
      const dx = this.look.x - this.#at.x;
      const dz = this.look.z - this.#at.z;
      const dy = this.look.y - this.#at.y - 1.62 * this.#size;
      turn = -wrapAngle(Math.atan2(dx, -dz) - this.#heading);
      nod = Math.atan2(dy, Math.hypot(dx, dz));
    }
    much *= 1 - 0.9 * this.#now.doze;
    this.#turn = dampAngle(this.#turn, clamp(much * turn, -1.25, 1.25), 3.5, dt);
    this.#nod = damp(this.#nod, clamp(much * nod, -0.5, 0.8), 3.5, dt);
    return { turn, nod };
  }

  /**
   * Reaches a hand to a place in the person's own axes. `out` says how far the elbow sticks out sideways rather than
   * back, `up` that the hand is above the shoulder, and `back` how far back the elbow goes if it is not as usual.
   */
  #hand(
    side: 'l' | 'r',
    much: number,
    x: number,
    y: number,
    z: number,
    out: number,
    up = false,
    back = up ? 0.1 : 0.8 * (1 - Math.abs(out) * 0.6),
  ): void {
    if (much < 0.01) return;
    const s = side === 'l' ? -1 : 1;
    const j = this.#joints;
    j.hips.updateMatrix();
    j.chest.updateMatrix();
    m1.multiplyMatrices(j.hips.matrix, j.chest.matrix).invert();
    const to = v1.set(x, y, z).applyMatrix4(m1).sub(j[`arm-${side}`].position);
    const far = clamp(to.length(), 0.08, UPPER + LOWER - 0.004);
    const along = v2.copy(to).normalize();
    const cos = clamp((UPPER * UPPER + far * far - LOWER * LOWER) / (2 * UPPER * far), -1, 1);
    // Which way the elbow points.
    const elbow = v3.set(s * out, up ? -0.5 : -0.55, back);
    elbow.addScaledVector(along, -elbow.dot(along)).normalize();
    const first = v4
      .copy(along)
      .multiplyScalar(cos)
      .addScaledVector(elbow, Math.sqrt(1 - cos * cos))
      .normalize();
    const second = v1.copy(along).multiplyScalar(far).addScaledVector(first, -UPPER).normalize();
    const hinge = v2.crossVectors(first, second);
    if (hinge.lengthSq() < 1e-6) hinge.set(1, 0, 0);
    hinge.normalize();
    const top = first.clone().negate();
    m1.makeBasis(hinge, top, v3.crossVectors(hinge, top));
    q1.setFromRotationMatrix(m1);
    const bent = Math.acos(clamp(-second.dot(top), -1, 1));
    q2.setFromAxisAngle(v3.set(1, 0, 0), bent);
    const w = smoothstep(0, 1, much);
    j[`arm-${side}`].quaternion.slerp(q1, w);
    j[`fore-${side}`].quaternion.slerp(q2, w);
  }
}
